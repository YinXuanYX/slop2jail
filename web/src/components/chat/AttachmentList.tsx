import { useState } from 'react';
import { Download, FileText } from 'lucide-react';
import { formatBytes } from '../../lib/chatFiles';
import type { ChatAttachment } from '../../types/facet';
import { Dialog } from '../ui/Dialog';

const MAX_WIDTH = 340;
const MAX_HEIGHT = 300;

/** The height is fixed up front, so a video finding out its shape never shifts the conversation. */
function VideoAttachment({ file }: { file: ChatAttachment }) {
  const [unplayable, setUnplayable] = useState(false);
  if (unplayable) return <FileLink file={file} note="This browser cannot play it" />;
  return (
    <video
      controls
      playsInline
      preload="metadata"
      aria-label={file.name}
      // The time offset makes iPhones show the first frame instead of an empty box.
      src={`${file.url}#t=0.001`}
      onError={() => setUnplayable(true)}
      className="h-72 max-w-full rounded-lg bg-black object-contain sm:h-80"
    />
  );
}

function FileLink({ file, note }: { file: ChatAttachment; note?: string }) {
  return (
    <a
      href={file.url}
      download={file.name}
      className="paper sheet flex items-center gap-3 px-3.5 py-2.5 text-[15px] hover:underline"
    >
      <FileText aria-hidden="true" className="size-5 shrink-0" />
      <span className="min-w-0">
        <span className="block truncate font-semibold">{file.name}</span>
        <span className="text-sm text-[var(--facet-text-muted)]">
          {note && `${note}, `}
          {formatBytes(file.size)}
        </span>
      </span>
      <Download aria-hidden="true" className="size-4 shrink-0" />
    </a>
  );
}

export function AttachmentList({ attachments, alignEnd }: { attachments: ChatAttachment[]; alignEnd: boolean }) {
  const [open, setOpen] = useState<ChatAttachment | null>(null);
  if (attachments.length === 0) return null;

  return (
    <>
      <ul className={`mt-1 flex w-full flex-wrap gap-1.5 ${alignEnd ? 'justify-end' : ''}`}>
        {attachments.map((file) => {
          if (!file.width || !file.height) {
            return (
              <li key={file.id} className="max-w-full">
                {file.mime.startsWith('video/') ? <VideoAttachment file={file} /> : <FileLink file={file} />}
              </li>
            );
          }
          // The box has its final size before the image arrives, so loading never shifts the conversation.
          const scale = Math.min(1, MAX_WIDTH / file.width, MAX_HEIGHT / file.height);
          return (
            <li key={file.id} className="max-w-full">
              <button
                type="button"
                onClick={() => setOpen(file)}
                aria-label={`Open ${file.name}`}
                style={{ width: Math.max(48, file.width * scale), aspectRatio: `${file.width} / ${file.height}` }}
                className="block max-w-full cursor-zoom-in overflow-hidden rounded-lg bg-[var(--facet-surface-elevated)]"
              >
                <img src={file.url} alt={file.name} loading="lazy" className="size-full object-cover" />
              </button>
            </li>
          );
        })}
      </ul>

      <Dialog
        open={open !== null}
        onClose={() => setOpen(null)}
        size="lg"
        title={open?.name ?? ''}
        footer={
          open && (
            <a href={open.url} download={open.name} className="app-btn-secondary flex min-h-11 items-center justify-center gap-2 px-4 text-sm">
              <Download aria-hidden="true" className="size-4" />
              Download ({formatBytes(open.size)})
            </a>
          )
        }
      >
        {open && <img src={open.url} alt={open.name} className="mx-auto max-h-[65dvh] max-w-full object-contain" />}
      </Dialog>
    </>
  );
}
