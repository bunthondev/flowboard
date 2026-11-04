import { Head } from '@inertiajs/react';
import BoardApp from '@/features/flowboard/BoardApp';
import '@/features/flowboard/styles/flowboard.css';

/** The whiteboard: the local board at "/", or a shared room at /r/{code} (edit) and /s/{token} (view) */
export default function Board() {
    return (
        <>
            <Head title="Whiteboard" />
            <BoardApp />
        </>
    );
}
