// fetch for the Laravel API: same-origin session cookie plus the CSRF token Laravel expects on writes
// (the XSRF-TOKEN cookie echoed back as X-XSRF-TOKEN).

const xsrfToken = (): string | null => {
    const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]*)/);
    return match ? decodeURIComponent(match[1]) : null;
};

export function apiFetch(
    path: string,
    init: RequestInit = {},
): Promise<Response> {
    const headers = new Headers(init.headers);
    headers.set('accept', 'application/json');
    headers.set('x-requested-with', 'XMLHttpRequest');
    const token = xsrfToken();
    if (token) headers.set('x-xsrf-token', token);
    return fetch(path, { credentials: 'same-origin', ...init, headers });
}
