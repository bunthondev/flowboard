<?php

namespace App\Support\Flowboard;

/**
 * Size limits shared by account sync, rooms and attachments.
 * Keep in sync with resources/js/features/flowboard/utils/ops.ts and attachmentLimits.ts.
 */
final class Limits
{
    public const MAX_ID_LEN = 100;

    public const MAX_BOARDS = 50;

    /** Elements per board */
    public const MAX_ELEMENTS = 5000;

    /** Embedded image data URL cap (the client compresses to about 1 MB) */
    public const MAX_IMAGE_SRC = 1_500_000;

    /** Serialized boards of one room */
    public const MAX_ROOM_BYTES = 5 * 1024 * 1024;

    /** A user's synced workspace (request body of PUT /api/account/data) */
    public const MAX_ACCOUNT_BYTES = 10 * 1024 * 1024;

    public const MAX_TEMPLATES = 200;

    public const MAX_PROJECTS = 200;

    /** Docs, tasks and meeting notes per account, each */
    public const MAX_NOTES = 500;

    public const MAX_NOTE_BODY = 200_000;

    public const MAX_CRITERIA = 100;

    public const MAX_TOMBSTONES = 500;

    public const MAX_OWNER_KEYS = 1000;

    public const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

    public const MAX_ATTACHMENTS_PER_ITEM = 20;

    public const MAX_FILES_BYTES_PER_USER = 500 * 1024 * 1024;

    /** An upload may reach the server before the item that lists it: keep unreferenced files this long (seconds) */
    public const FILE_GRACE_SECONDS = 3600;

    /** Room ops batches broadcast inline up to this size; bigger ones are fetched by version */
    public const MAX_INLINE_BROADCAST_BYTES = 6000;

    public const ATTACHMENT_ID_RE = '/^att-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/';

    public const UUID_RE = '/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i';
}
