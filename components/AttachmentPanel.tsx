"use client";

import { useEffect, useRef, useState } from "react";
import { Paperclip, Trash2, Download, Loader2, Upload } from "lucide-react";

interface Attachment {
  id: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  url: string | null;
  createdAt: string;
  uploadedBy: { id: number; firstName: string };
}

interface AttachmentPanelProps {
  taskId: string;
  initData: string;
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function AttachmentPanel({ taskId, initData }: AttachmentPanelProps) {
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const headers = { "x-telegram-init-data": initData };

  async function fetchAttachments() {
    const res = await fetch(`/api/tasks/${taskId}/attachments`, { headers });
    if (res.ok) setAttachments(await res.json());
    setLoading(false);
  }

  useEffect(() => {
    fetchAttachments();
  }, [taskId]);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);

    const formData = new FormData();
    formData.append("file", file);

    const res = await fetch(`/api/tasks/${taskId}/attachments`, {
      method: "POST",
      headers,
      body: formData,
    });

    if (res.ok) {
      await fetchAttachments();
    }
    setUploading(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function handleDelete(attachmentId: string) {
    await fetch(`/api/tasks/${taskId}/attachments?attachmentId=${attachmentId}`, {
      method: "DELETE",
      headers,
    });
    setAttachments((prev) => prev.filter((a) => a.id !== attachmentId));
  }

  function getFileIcon(mimeType: string) {
    if (mimeType.startsWith("image/")) return "🖼️";
    if (mimeType.startsWith("video/")) return "🎬";
    if (mimeType.includes("pdf")) return "📄";
    if (mimeType.includes("zip") || mimeType.includes("archive")) return "🗜️";
    if (mimeType.includes("sheet") || mimeType.includes("excel")) return "📊";
    if (mimeType.includes("word") || mimeType.includes("document")) return "📝";
    return "📎";
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="animate-spin text-[var(--tg-hint)]" size={20} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Upload button */}
      <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[var(--tg-hint)]/30 p-4 text-sm text-[var(--tg-hint)] transition-colors hover:border-[var(--tg-button)] hover:text-[var(--tg-button)]">
        {uploading ? (
          <>
            <Loader2 size={16} className="animate-spin" />
            Uploading to Telegram…
          </>
        ) : (
          <>
            <Upload size={16} />
            Upload file (stored in Telegram)
          </>
        )}
        <input
          ref={fileInputRef}
          type="file"
          className="hidden"
          onChange={handleUpload}
          disabled={uploading}
        />
      </label>

      {attachments.length === 0 && !uploading && (
        <p className="py-4 text-center text-sm text-[var(--tg-hint)]">No attachments yet.</p>
      )}

      {/* Attachment list */}
      <div className="flex flex-col gap-2">
        {attachments.map((att) => (
          <div
            key={att.id}
            className="flex items-center gap-3 rounded-xl bg-[var(--tg-secondary-bg)] p-3"
          >
            <span className="text-xl">{getFileIcon(att.mimeType)}</span>
            <div className="flex-1 min-w-0">
              <p className="truncate text-sm font-medium text-[var(--tg-text)]">{att.fileName}</p>
              <p className="text-xs text-[var(--tg-hint)]">
                {formatBytes(att.fileSize)} · {att.uploadedBy.firstName}
              </p>
            </div>
            <div className="flex items-center gap-1">
              {att.url && (
                <a
                  href={att.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center rounded-lg p-1.5 text-[var(--tg-link)] hover:bg-[var(--tg-bg)] transition-colors"
                >
                  <Download size={14} />
                </a>
              )}
              <button
                onClick={() => handleDelete(att.id)}
                className="flex items-center justify-center rounded-lg p-1.5 text-[var(--tg-destructive)] hover:bg-[var(--tg-bg)] transition-colors"
              >
                <Trash2 size={14} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
