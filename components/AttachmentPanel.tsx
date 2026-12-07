"use client";

import { useEffect, useRef, useState } from "react";
import { Trash2, Download, Loader2, Upload } from "lucide-react";
import { FeatureBanner } from "@/components/FeatureBanner";
import { useApi } from "@/providers/ProjectProvider";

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

interface AppConfigResponse {
  features: {
    attachments: { enabled: boolean; message: string };
    fileDownload: { enabled: boolean; message: string };
  };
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
  const [attachEnabled, setAttachEnabled] = useState(true);
  const [attachMessage, setAttachMessage] = useState("");
  const [fileDlEnabled, setFileDlEnabled] = useState(true);
  const [fileDlHint, setFileDlHint] = useState("");
  const [banner, setBanner] = useState<{
    variant: "warning" | "destructive" | "info";
    message: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const successTimerRef = useRef<number | null>(null);

  const api = useApi();
  const headers = { "x-telegram-init-data": initData };

  async function fetchAttachments() {
    const res = await api(`/api/tasks/${taskId}/attachments`, { headers });
    if (res.ok) setAttachments(await res.json());
    setLoading(false);
  }

  useEffect(() => {
    fetchAttachments();
    api("/api/app-config", { headers })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: AppConfigResponse | null) => {
        if (!data?.features) return;
        const a = data.features.attachments;
        setAttachEnabled(a.enabled);
        setAttachMessage(a.message);
        const f = data.features.fileDownload;
        setFileDlEnabled(f.enabled);
        setFileDlHint(f.message);
      })
      .catch(() => {});
  }, [taskId, initData]);

  useEffect(() => {
    return () => {
      if (successTimerRef.current != null) {
        window.clearTimeout(successTimerRef.current);
      }
    };
  }, []);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!attachEnabled) return;

    setUploading(true);
    setBanner(null);

    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await api(`/api/tasks/${taskId}/attachments`, {
        method: "POST",
        headers,
        body: formData,
      });

      if (res.ok) {
        await fetchAttachments();
        if (successTimerRef.current != null)
          window.clearTimeout(successTimerRef.current);
        setBanner({
          variant: "info",
          message: "File uploaded successfully.",
        });
        successTimerRef.current = window.setTimeout(() => {
          setBanner((b) =>
            b?.message === "File uploaded successfully." ? null : b
          );
          successTimerRef.current = null;
        }, 4500);
      } else {
        let msg = `Upload failed (${res.status}).`;
        try {
          const j = (await res.json()) as { error?: string };
          if (j.error) msg = j.error;
        } catch {
          msg = await res.text().catch(() => msg);
        }
        setBanner({ variant: res.status >= 500 ? "destructive" : "warning", message: msg });
      }
    } catch {
      setBanner({
        variant: "destructive",
        message: "Network error while uploading. Check your connection and try again.",
      });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleDelete(attachmentId: string) {
    await api(`/api/tasks/${taskId}/attachments?attachmentId=${attachmentId}`, {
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

  const uploadDisabled = uploading || !attachEnabled;
  const successBanner =
    banner?.variant === "info" &&
    banner.message === "File uploaded successfully."
      ? banner
      : null;
  const errorBanner =
    banner &&
    !(
      banner.variant === "info" &&
      banner.message === "File uploaded successfully."
    )
      ? banner
      : null;

  return (
    <div className="flex flex-col gap-3">
      {!attachEnabled && (
        <FeatureBanner variant="warning" title="Attachments unavailable">
          {attachMessage}
        </FeatureBanner>
      )}

      {!fileDlEnabled && attachEnabled && (
        <FeatureBanner variant="warning" title="Download links may not work">
          {fileDlHint}
        </FeatureBanner>
      )}

      {successBanner && (
        <FeatureBanner variant="info">
          {successBanner.message}
        </FeatureBanner>
      )}

      {errorBanner && (
        <FeatureBanner variant={errorBanner.variant}>
          {errorBanner.message}
        </FeatureBanner>
      )}

      <label
        className={`flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[var(--tg-hint)]/30 p-4 text-sm text-[var(--tg-hint)] transition-colors ${
          uploadDisabled
            ? "cursor-not-allowed opacity-50"
            : "cursor-pointer hover:border-[var(--tg-button)] hover:text-[var(--tg-button)]"
        }`}
      >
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
          disabled={uploadDisabled}
        />
      </label>

      {attachments.length === 0 && !uploading && (
        <p className="py-4 text-center text-sm text-[var(--tg-hint)]">No attachments yet.</p>
      )}

      <div className="flex flex-col gap-2">
        {attachments.map((att) => (
          <div
            key={att.id}
            className="flex items-center gap-3 rounded-xl bg-[var(--tg-secondary-bg)] p-3"
          >
            <span className="text-xl">{getFileIcon(att.mimeType)}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-[var(--tg-text)]">{att.fileName}</p>
              <p className="text-xs text-[var(--tg-hint)]">
                {formatBytes(att.fileSize)} · {att.uploadedBy.firstName}
              </p>
            </div>
            <div className="flex items-center gap-1">
              {att.url && fileDlEnabled ? (
                <a
                  href={att.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center rounded-lg p-1.5 text-[var(--tg-link)] transition-colors hover:bg-[var(--tg-bg)]"
                >
                  <Download size={14} />
                </a>
              ) : att.url && !fileDlEnabled ? (
                <span className="text-[10px] text-[var(--tg-hint)]">—</span>
              ) : null}
              <button
                type="button"
                onClick={() => handleDelete(att.id)}
                className="flex items-center justify-center rounded-lg p-1.5 text-[var(--tg-destructive)] transition-colors hover:bg-[var(--tg-bg)]"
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
