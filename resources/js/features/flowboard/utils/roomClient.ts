import Echo from 'laravel-echo';
import Pusher from 'pusher-js';
import { apiFetch } from './http';
import type { Board, Op } from './ops';

export interface RoomData {
    id: string;
    name: string;
    version: number;
    updatedAt: number;
    boards: Board[];
    role: 'editor' | 'viewer';
    editCode?: string; // editors only
    viewToken?: string; // editors only
    owner?: boolean; // editors only: the signed-in account created this room
}

export interface Peer {
    id: string;
    name: string;
    role: 'editor' | 'viewer';
}

export type Credential = { code: string } | { view: string };

const OWNER_KEYS = 'flowboard_owner_keys_v1';
const NAME_KEY = 'flowboard_display_name_v1';

export const getDisplayName = (): string =>
    localStorage.getItem(NAME_KEY) ?? '';
export const setDisplayName = (name: string) =>
    localStorage.setItem(NAME_KEY, name);

export const readOwnerKeys = (): Record<string, string> => {
    try {
        return JSON.parse(localStorage.getItem(OWNER_KEYS) ?? '{}');
    } catch {
        return {};
    }
};
export const writeOwnerKeys = (keys: Record<string, string>) =>
    localStorage.setItem(OWNER_KEYS, JSON.stringify(keys));
export const getOwnerKey = (roomId: string): string | undefined =>
    readOwnerKeys()[roomId];
export const saveOwnerKey = (roomId: string, key: string) =>
    writeOwnerKeys({ ...readOwnerKeys(), [roomId]: key });
export const forgetOwnerKey = (roomId: string) => {
    const keys = readOwnerKeys();
    delete keys[roomId];
    writeOwnerKeys(keys);
};

/** fetch failed before any HTTP response (offline, server down) */
export class NetworkError extends Error {}

/** The server answered with an error status; `message` is its `error` text */
export class ApiError extends Error {
    constructor(
        message: string,
        readonly status: number,
    ) {
        super(message);
    }
}

export async function call<T>(path: string, init?: RequestInit): Promise<T> {
    let res: Response;
    try {
        res = await apiFetch(path, init);
    } catch {
        throw new NetworkError('network error');
    }
    const body = await res.json().catch(() => ({}));
    if (!res.ok)
        throw new ApiError(body.error ?? `HTTP ${res.status}`, res.status);
    return body as T;
}

const jsonInit = (
    method: string,
    body: unknown,
    headers: Record<string, string> = {},
): RequestInit => ({
    method,
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
});

// Guests are shown in rooms under their display name; signed-in members under their account name (server side).
export const createRoom = (name: string, boards: Board[]) =>
    call<{ room: RoomData; ownerKey: string }>(
        '/api/rooms',
        jsonInit('POST', { name, boards, displayName: getDisplayName() }),
    );

export const fetchRoom = (cred: Credential) => {
    const qs = new URLSearchParams({ name: getDisplayName() });
    return call<{ room: RoomData }>(
        'code' in cred
            ? `/api/rooms/by-code/${encodeURIComponent(cred.code)}?${qs}`
            : `/api/rooms/by-view/${encodeURIComponent(cred.view)}?${qs}`,
    );
};

// Without an ownerKey the server falls back to the signed-in account (session cookie).
const ownerHeader = (ownerKey?: string): Record<string, string> =>
    ownerKey ? { 'x-owner-key': ownerKey } : {};

export const rotateLink = (
    roomId: string,
    ownerKey: string | undefined,
    what: 'edit' | 'view',
) =>
    call<{ room: RoomData }>(
        `/api/rooms/${roomId}/rotate`,
        jsonInit('POST', { what }, ownerHeader(ownerKey)),
    );

export const deleteRoom = (roomId: string, ownerKey: string | undefined) =>
    call<{ ok: true }>(`/api/rooms/${roomId}`, {
        method: 'DELETE',
        headers: ownerHeader(ownerKey),
    });

export interface SocketHandlers {
    onSnapshot: (room: RoomData, you: string) => void;
    onOp: (op: Op) => void;
    onPeers: (peers: Peer[]) => void;
    /** The server rejected or dropped one of our ops. */
    onError: (reason: string) => void;
    onStatus: (status: 'connecting' | 'online' | 'offline') => void;
    /** Link rotated or room deleted: the credential is no longer valid. */
    onGone: (reason: string) => void;
}

export interface RoomSocket {
    send: (op: Op) => boolean;
    /** Fetch a fresh snapshot and start over from it. */
    resync: () => void;
    close: () => void;
}

interface OpsEvent {
    version: number;
    from: string;
    ops?: Op[];
    ref?: true;
}

interface ClosedEvent {
    role: 'editor' | 'viewer' | 'all';
    reason: string;
}

/**
 * Live room connection over Laravel Reverb (presence channel `room.{id}`).
 * Every (re)subscribe starts from a REST snapshot; ops from others arrive as broadcasts, in order.
 * Our own ops are POSTed in batches, one request in flight at a time, and come back to nobody but the others.
 */
export function openRoomSocket(roomId: string, h: SocketHandlers): RoomSocket {
    const echo = createEcho();
    let closed = false;
    let online = false;
    let role: RoomData['role'] | null = null;
    let snapshotVersion = 0;
    let peers: Peer[] = [];
    let incoming: Promise<void> = Promise.resolve(); // broadcasts are applied strictly in arrival order
    let outbox: Op[] = [];
    let sending = false;

    const setPeers = (next: Peer[]) => {
        peers = next;
        h.onPeers(peers);
    };

    const resync = () => {
        incoming = incoming.then(async () => {
            try {
                const { room, you } = await call<{
                    room: RoomData;
                    you: string;
                }>(`/api/rooms/${roomId}/snapshot`);
                if (closed) return;
                role = room.role;
                snapshotVersion = room.version;
                online = true;
                h.onStatus('online');
                h.onSnapshot(room, you);
                flush();
            } catch (err) {
                if (closed) return;
                if (
                    err instanceof ApiError &&
                    (err.status === 403 || err.status === 404)
                )
                    gone(err.status === 404 ? 'room deleted' : 'link rotated');
                else h.onStatus('offline');
            }
        });
    };

    const applyOps = (event: OpsEvent) => {
        incoming = incoming.then(async () => {
            if (closed || event.version <= snapshotVersion) return; // already part of the snapshot
            let ops = event.ops;
            if (!ops) {
                try {
                    ops = (
                        await call<{ ops: Op[] }>(
                            `/api/rooms/${roomId}/ops/${event.version}`,
                        )
                    ).ops;
                } catch {
                    resync(); // expired or unreachable: start over from a snapshot
                    return;
                }
            }
            if (!closed) ops.forEach(h.onOp);
        });
    };

    const gone = (reason: string) => {
        if (closed) return;
        close();
        h.onGone(reason);
    };

    const flush = () => {
        if (sending || closed || !online || outbox.length === 0) return;
        const batch = outbox;
        outbox = [];
        sending = true;
        call<{ version: number }>(
            `/api/rooms/${roomId}/ops`,
            jsonInit(
                'POST',
                { ops: batch },
                { 'x-socket-id': echo.socketId() ?? '' },
            ),
        )
            .catch((err) => {
                if (err instanceof NetworkError) {
                    outbox = [...batch, ...outbox]; // retried after the next snapshot
                    online = false;
                    h.onStatus('offline');
                } else if (
                    err instanceof ApiError &&
                    err.status === 403 &&
                    err.message === 'forbidden'
                ) {
                    gone('link rotated');
                } else {
                    h.onError(
                        err instanceof Error ? err.message : 'server error',
                    );
                }
            })
            .finally(() => {
                sending = false;
                flush();
            });
    };

    const pusher = echo.connector.pusher;
    h.onStatus('connecting');
    pusher.connection.bind(
        'state_change',
        ({ current }: { current: string }) => {
            if (closed) return;
            if (current === 'connecting') h.onStatus('connecting');
            else if (current !== 'connected') {
                online = false;
                h.onStatus('offline');
            }
        },
    );

    echo.join(`room.${roomId}`)
        .here((members: Peer[]) => {
            setPeers(members);
            resync();
        }) // also fires again after a reconnect
        .joining((m: Peer) =>
            setPeers([...peers.filter((p) => p.id !== m.id), m]),
        )
        .leaving((m: Peer) => setPeers(peers.filter((p) => p.id !== m.id)))
        .listen('.ops', applyOps)
        .listen('.closed', (e: ClosedEvent) => {
            if (e.role === 'all' || e.role === role) gone(e.reason);
        })
        .error(() => {
            if (!closed) h.onStatus('offline');
        });

    function close() {
        closed = true;
        echo.leave(`room.${roomId}`);
        echo.disconnect();
    }

    return {
        send: (op) => {
            if (!online || closed) return false;
            outbox.push(op);
            flush();
            return true;
        },
        resync,
        close,
    };
}

function createEcho(): Echo<'reverb'> {
    const env = import.meta.env;
    const configuredHost = env.VITE_REVERB_HOST as string | undefined;
    // a LAN device opening a share link reaches Reverb on the same host it reached the app on
    const host =
        !configuredHost ||
        configuredHost === 'localhost' ||
        configuredHost === '127.0.0.1'
            ? location.hostname
            : configuredHost;
    const scheme = (env.VITE_REVERB_SCHEME as string | undefined) ?? 'https';
    const port = Number(
        env.VITE_REVERB_PORT ?? (scheme === 'https' ? 443 : 80),
    );

    return new Echo({
        broadcaster: 'reverb',
        Pusher,
        key: env.VITE_REVERB_APP_KEY as string,
        wsHost: host,
        wsPort: port,
        wssPort: port,
        forceTLS: scheme === 'https',
        enabledTransports: ['ws', 'wss'],
        authorizer: (channel: { name: string }) => ({
            authorize: (
                socketId: string,
                done: (
                    error: Error | null,
                    data: { auth: string; channel_data?: string } | null,
                ) => void,
            ) => {
                apiFetch(
                    '/broadcasting/auth',
                    jsonInit('POST', {
                        socket_id: socketId,
                        channel_name: channel.name,
                    }),
                )
                    .then(async (res) =>
                        res.ok
                            ? done(null, await res.json())
                            : done(new Error(`HTTP ${res.status}`), null),
                    )
                    .catch((err) =>
                        done(
                            err instanceof Error
                                ? err
                                : new Error('network error'),
                            null,
                        ),
                    );
            },
        }),
    });
}
