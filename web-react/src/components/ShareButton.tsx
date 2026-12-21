import { useEffect, useRef, useState } from 'react';
import {
  copyText,
  shareOnTelegramUrl,
  shareOnWhatsAppUrl,
  shareOnXUrl,
} from '../lib/share';

type ShareButtonProps = {
  url: string;
  title?: string;
  text?: string;
  label?: string;
  compact?: boolean;
  className?: string;
};

function ShareIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" />
    </svg>
  );
}

function LinkIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M10 13a5 5 0 0 0 7.07 0l2.12-2.12a5 5 0 0 0-7.07-7.07L11 4.93" />
      <path d="M14 11a5 5 0 0 0-7.07 0L4.81 13.12a5 5 0 0 0 7.07 7.07L13 19.07" />
    </svg>
  );
}

export function ShareButton({
  url,
  title,
  text,
  label = 'Share',
  compact = false,
  className = '',
}: ShareButtonProps) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const shareText = text || title || 'Check this out on PROOF';
  const resolvedTitle = title || shareText;

  const copyLink = async () => {
    const ok = await copyText(url);
    setCopied(ok);
    if (!ok) window.prompt('Copy this link:', url);
  };

  return (
    <div ref={containerRef} className={`relative inline-block ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${label}${resolvedTitle ? `: ${resolvedTitle}` : ''}`}
        className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-line bg-surface font-semibold text-ink transition-colors hover:border-brand hover:bg-elevated focus:outline-none focus:ring-2 focus:ring-brand/40 ${
          compact ? 'px-2.5 py-1.5 text-xs' : 'px-3.5 py-2.5 text-sm'
        }`}
      >
        <ShareIcon className={compact ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
        {label}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Share options"
          className="absolute right-0 z-50 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-line bg-surface p-3 shadow-xl"
        >
          <p className="truncate text-xs font-bold text-ink">{resolvedTitle}</p>
          <div className="mt-2 flex items-center gap-2 rounded-lg border border-line bg-elevated px-2.5 py-2">
            <LinkIcon className="h-3.5 w-3.5 shrink-0 text-muted" />
            <input
              readOnly
              value={url}
              onFocus={(event) => event.currentTarget.select()}
              aria-label="Share link"
              className="min-w-0 flex-1 bg-transparent text-xs text-muted outline-none"
            />
            <button
              type="button"
              onClick={copyLink}
              className="shrink-0 rounded-md bg-brand px-2.5 py-1 text-xs font-bold text-white transition-colors hover:bg-brand-deep"
            >
              {copied ? 'Copied!' : 'Copy'}
            </button>
          </div>
          <div className="mt-2 grid grid-cols-3 gap-2">
            <a
              href={shareOnXUrl(shareText, url)}
              target="_blank"
              rel="noreferrer"
              className="rounded-lg border border-line bg-surface px-2 py-2 text-center text-xs font-semibold text-ink transition-colors hover:border-brand hover:bg-elevated"
            >
              X
            </a>
            <a
              href={shareOnWhatsAppUrl(shareText, url)}
              target="_blank"
              rel="noreferrer"
              className="rounded-lg border border-line bg-surface px-2 py-2 text-center text-xs font-semibold text-ink transition-colors hover:border-brand hover:bg-elevated"
            >
              WhatsApp
            </a>
            <a
              href={shareOnTelegramUrl(shareText, url)}
              target="_blank"
              rel="noreferrer"
              className="rounded-lg border border-line bg-surface px-2 py-2 text-center text-xs font-semibold text-ink transition-colors hover:border-brand hover:bg-elevated"
            >
              Telegram
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
