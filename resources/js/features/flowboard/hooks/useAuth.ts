import { router, usePage } from '@inertiajs/react';
import { useCallback, useMemo } from 'react';
import type { User } from '../utils/authClient';

interface SharedAuth {
    auth?: { user?: { id: number | string; name: string } | null };
}

/**
 * Optional account, from the Laravel session (Inertia shared props). Signing in and creating an account
 * happen on the account pages (/login, /register), which come back to the board with a full page load.
 */
export function useAuth() {
    const shared = usePage().props as SharedAuth;
    const account = shared.auth?.user ?? null;

    const user = useMemo<User | null>(
        () =>
            account ? { id: String(account.id), username: account.name } : null,
        [account],
    );

    const login = useCallback(() => {
        window.location.assign('/login');
    }, []);

    const register = useCallback(() => {
        window.location.assign('/register');
    }, []);

    const logout = useCallback(() => {
        router.post('/logout');
    }, []);

    return { user, ready: true, login, register, logout };
}
