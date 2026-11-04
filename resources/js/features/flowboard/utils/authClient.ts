import type { AccountData } from './accountData';
import { apiFetch } from './http';
import { call, NetworkError } from './roomClient';

/** The signed-in account, as the board uses it (Laravel user id and name) */
export interface User {
    id: string;
    username: string;
}

export interface StoredAccountData {
    data: AccountData | null;
    version: number;
}

export const fetchAccountData = () =>
    call<StoredAccountData>('/api/account/data');

/** Saves if the account is still at `baseVersion`; on conflict returns the newer stored copy instead. */
export async function putAccountData(
    data: AccountData,
    baseVersion: number,
    keepalive = false,
): Promise<
    { ok: true; version: number } | { ok: false; current: StoredAccountData }
> {
    let res: Response;
    try {
        res = await apiFetch('/api/account/data', {
            method: 'PUT',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ data, baseVersion }),
            keepalive,
        });
    } catch {
        throw new NetworkError('network error');
    }
    const body = await res.json().catch(() => ({}));
    if (res.status === 409)
        return {
            ok: false,
            current: { data: body.data ?? null, version: body.version ?? 0 },
        };
    if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
    return { ok: true, version: body.version };
}
