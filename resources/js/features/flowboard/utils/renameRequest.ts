// One rename dialog at a time, opened from anywhere (canvas double-click, selection bars) without threading
// state through props. RenameDialogHost (mounted in App) renders whatever request is open.

export interface RenameRequest {
    title: string;
    label: string;
    value: string;
    resolve: (name: string | null) => void;
}

let current: RenameRequest | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Opens the rename dialog; resolves to the trimmed new name, or null when cancelled or unchanged. */
export function requestRename(opts: {
    title: string;
    label: string;
    value: string;
}): Promise<string | null> {
    current?.resolve(null);
    return new Promise((resolve) => {
        current = { ...opts, resolve };
        emit();
    });
}

export function closeRename(name: string | null) {
    const req = current;
    current = null;
    emit();
    req?.resolve(name);
}

export const subscribeRename = (cb: () => void) => {
    listeners.add(cb);
    return () => {
        listeners.delete(cb);
    };
};
export const getRenameRequest = () => current;
