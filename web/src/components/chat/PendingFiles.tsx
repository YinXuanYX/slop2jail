import { useEffect, useState } from 'react';
import { FileText, X } from 'lucide-react';
import { formatBytes } from '../../lib/chatFiles';

function PendingFile({ file, onRemove }: { file: File; onRemove: () => void }) {
  const [preview, setPreview] = useState<string | null>(null);

  useEffect(() => {
    if (!file.type.startsWith('image/')) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  return (
    <li className="relative flex h-16 max-w-56 items-center gap-2.5 rounded-lg border border-[var(--app-edge)] bg-[var(--facet-surface)] pr-9">
      {preview ? (
        <img src={preview} alt="" className="h-full w-16 rounded-l-lg object-cover" />
      ) : (
        <FileText aria-hidden="true" className="ml-3 size-5 shrink-0 text-[var(--app-secondary-fg)]" />
      )}
      <span className="min-w-0 text-sm">
        <span className="block truncate font-semibold">{file.name}</span>
        <span className="text-[var(--facet-text-muted)]">{formatBytes(file.size)}</span>
      </span>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${file.name}`}
        className="app-btn-ghost absolute top-1 right-1 grid size-7 place-items-center"
      >
        <X aria-hidden="true" className="size-3.5" />
      </button>
    </li>
  );
}

export function PendingFiles({ files, onRemove }: { files: File[]; onRemove: (file: File) => void }) {
  if (files.length === 0) return null;
  return (
    <ul aria-label="Files to send" className="mb-3 flex max-h-36 flex-wrap gap-2 overflow-y-auto">
      {files.map((file, index) => (
        <PendingFile key={`${file.name}-${file.lastModified}-${index}`} file={file} onRemove={() => onRemove(file)} />
      ))}
    </ul>
  );
}
