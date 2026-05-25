/** Forum topic id for notification messages (`message_thread_id`). */
export function getNotifThreadId(): number | undefined {
  const raw =
    process.env.TELEGRAM_NOTIF_THREAD_ID?.trim() ??
    process.env.TELEGRAM_TOPIC_ID?.trim(); // legacy alias
  if (!raw) return undefined;
  const id = parseInt(raw, 10);
  if (!Number.isFinite(id) || id <= 0) {
    console.warn("[telegram] TELEGRAM_NOTIF_THREAD_ID must be a positive integer.");
    return undefined;
  }
  return id;
}

/** Forum topic id where task file attachments are posted. */
export function getAttachedThreadId(): number | undefined {
  const raw = process.env.TELEGRAM_ATTACHED_THREAD_ID?.trim();
  if (!raw) return undefined;
  const id = parseInt(raw, 10);
  if (!Number.isFinite(id) || id <= 0) {
    console.warn("[telegram] TELEGRAM_ATTACHED_THREAD_ID must be a positive integer.");
    return undefined;
  }
  return id;
}

export function getTelegramGroupId(): string | undefined {
  return process.env.TELEGRAM_GROUP_ID?.trim() || undefined;
}
