import { useCallback, useEffect, useRef, useState } from 'react';
import type { Board, Op } from '../utils/ops';
import {
    createRoom,
    deleteRoom,
    fetchRoom,
    forgetOwnerKey,
    getDisplayName,
    getOwnerKey,
    openRoomSocket,
    NetworkError,
    rotateLink,
    saveOwnerKey,
    setDisplayName,
    type Credential,
    type Peer,
    type RoomData,
    type RoomSocket,
} from '../utils/roomClient';
import { setBoardUrl } from '../utils/route';

export interface RoomSession {
    roomId: string;
    name: string;
    role: 'editor' | 'viewer';
    cred: Credential;
    editCode?: string;
    viewToken?: string;
    ownerKey?: string; // only on the device that created the room
    isOwner: boolean; // ownerKey on this device, or the signed-in account created the room
}

export interface RoomAccount {
    /** The session check finished (signed in or not). */
    ready: boolean;
    /** Signed-in username, used instead of the display-name prompt. */
    name: string | null;
}

export interface RoomCallbacks {
    /** Full board list from REST or a (re)connect snapshot. */
    onBoards: (boards: Board[]) => void;
    /** An op from another client. */
    onOp: (op: Op) => void;
    /** Back to the local workspace. */
    onLeave: () => void;
    onMessage: (msg: string) => void;
}

const credKey = (c: Credential) =>
    'code' in c ? `c:${c.code}` : `v:${c.view}`;

function routeCred(): Credential | null {
    const r = location.pathname.match(/^\/r\/([^/]+)/);
    if (r) return { code: decodeURIComponent(r[1]) };
    const s = location.pathname.match(/^\/s\/([^/]+)/);
    if (s) return { view: decodeURIComponent(s[1]) };
    return null;
}

function toSession(room: RoomData, cred: Credential): RoomSession {
    const ownerKey = room.role === 'editor' ? getOwnerKey(room.id) : undefined;
    return {
        roomId: room.id,
        name: room.name,
        role: room.role,
        cred,
        editCode: room.editCode,
        viewToken: room.viewToken,
        ownerKey,
        isOwner: !!ownerKey || !!room.owner,
    };
}

export function useRoom(callbacks: RoomCallbacks, account: RoomAccount) {
    const cb = useRef(callbacks);
    useEffect(() => {
        cb.current = callbacks;
    });
    const accountName = useRef(account.name);
    useEffect(() => {
        accountName.current = account.name;
    });

    const [session, setSession] = useState<RoomSession | null>(null);
    const [status, setStatus] = useState<'connecting' | 'online' | 'offline'>(
        'offline',
    );
    const [peers, setPeers] = useState<Peer[]>([]);
    const [you, setYou] = useState('');
    const [pendingCred, setPendingCred] = useState<Credential | null>(null); // waiting for a display name
    const socketRef = useRef<RoomSocket | null>(null);
    const rotatingRef = useRef(false); // this tab triggered the rotation in flight

    const enter = useCallback(async (cred: Credential) => {
        try {
            const { room } = await fetchRoom(cred);
            setSession(
                toSession(
                    room,
                    'code' in cred ? { code: room.editCode! } : cred,
                ),
            );
            cb.current.onBoards(room.boards);
            setBoardUrl(
                'code' in cred ? `/r/${room.editCode}` : `/s/${cred.view}`,
            );
        } catch (err) {
            if (err instanceof NetworkError) {
                cb.current.onMessage('Cannot reach the server');
            } else {
                cb.current.onMessage('Room not found');
                if (routeCred()) setBoardUrl('/', true);
            }
        }
    }, []);

    const join = useCallback(
        (cred: Credential) => {
            if (!accountName.current && !getDisplayName()) setPendingCred(cred);
            else void enter(cred);
        },
        [enter],
    );

    const submitName = useCallback(
        (name: string) => {
            setDisplayName(name.trim().slice(0, 40) || 'Guest');
            const cred = pendingCred;
            setPendingCred(null);
            if (cred) void enter(cred);
        },
        [pendingCred, enter],
    );

    const cancelJoin = useCallback(() => {
        setPendingCred(null);
        if (routeCred()) setBoardUrl('/', true);
    }, []);

    const leave = useCallback(() => {
        setSession(null);
        setPeers([]);
        if (routeCred()) setBoardUrl('/');
        cb.current.onLeave();
    }, []);

    // Open the room in the URL on load. Back / forward remounts the board page, which lands here again.
    useEffect(() => {
        if (!account.ready) return;
        const cred = routeCred();
        if (cred) join(cred);
    }, [join, account.ready]);

    // Signing in/out mid-room can change account ownership: re-read it
    const editCred = session?.role === 'editor' ? session.cred : null;
    useEffect(() => {
        if (!editCred) return;
        fetchRoom(editCred)
            .then(({ room }) =>
                setSession((s) =>
                    s && s.roomId === room.id
                        ? { ...s, isOwner: !!s.ownerKey || !!room.owner }
                        : s,
                ),
            )
            .catch(() => {
                /* the socket reports a gone room */
            });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [account.name]);

    // One socket per credential
    const activeKey = session ? credKey(session.cred) : null;
    useEffect(() => {
        if (!session) return;
        const sock = openRoomSocket(session.roomId, {
            onSnapshot: (room, id) => {
                setYou(id);
                cb.current.onBoards(room.boards);
            },
            onOp: (op) => cb.current.onOp(op),
            onPeers: setPeers,
            onError: (reason) => {
                cb.current.onMessage(`Change not saved: ${reason}`);
                socketRef.current?.resync();
            },
            onStatus: setStatus,
            onGone: (reason) => {
                if (reason === 'link rotated' && rotatingRef.current) return; // our own rotation re-opens with the new code
                cb.current.onMessage(
                    reason === 'room deleted'
                        ? 'Room was deleted'
                        : 'This link was changed',
                );
                leave();
            },
        });
        socketRef.current = sock;
        return () => {
            sock.close();
            socketRef.current = null;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activeKey]);

    const send = useCallback(
        (op: Op) => socketRef.current?.send(op) ?? false,
        [],
    );

    const create = useCallback(async (name: string, boards: Board[]) => {
        const { room, ownerKey } = await createRoom(name, boards);
        saveOwnerKey(room.id, ownerKey);
        const cred = { code: room.editCode! };
        setSession(toSession(room, cred));
        setBoardUrl(`/r/${room.editCode}`);
    }, []);

    const rotate = useCallback(
        async (what: 'edit' | 'view') => {
            if (!session?.isOwner) return;
            rotatingRef.current = true;
            try {
                const { room } = await rotateLink(
                    session.roomId,
                    session.ownerKey,
                    what,
                );
                const cred = { code: room.editCode! };
                setSession({
                    ...session,
                    cred,
                    editCode: room.editCode,
                    viewToken: room.viewToken,
                });
                setBoardUrl(`/r/${room.editCode}`, true);
            } finally {
                // the old socket's close event arrives right after the response; let it pass first
                setTimeout(() => {
                    rotatingRef.current = false;
                }, 1000);
            }
        },
        [session],
    );

    const remove = useCallback(async () => {
        if (!session?.isOwner) return;
        await deleteRoom(session.roomId, session.ownerKey);
        forgetOwnerKey(session.roomId);
        leave();
    }, [session, leave]);

    return {
        session,
        status,
        peers,
        you,
        needName: !!pendingCred,
        submitName,
        cancelJoin,
        join,
        leave,
        create,
        rotate,
        remove,
        send,
    };
}
