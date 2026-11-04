// Attachment limits (tasks, docs, meeting notes), shared by the browser (attachments.ts) and server/index.ts. No DOM.
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
export const MAX_ATTACHMENTS_PER_ITEM = 20; // per task, doc or meeting note
export const ATTACHMENT_ID_RE =
    /^att-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
