import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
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

function CopyIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="9" y="9" width="12" height="12" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

function CheckIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="m5 13 4 4L19 7" />
    </svg>
  );
}

function CloseIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className={className} aria-hidden="true">
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  );
}

function XBrandIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.745l7.726-8.835L2.303 2.25h6.09l4.26 5.633L18.244 2.25Zm-1.161 17.52h1.833L7.084 4.126H5.117L17.083 19.77Z" />
    </svg>
  );
}

function WhatsAppIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.71.306 1.263.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z" />
    </svg>
  );
}

function TelegramIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" />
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
  const [copyError, setCopyError] = useState(false);
  const urlInputRef = useRef<HTMLInputElement>(null);

  const close = useCallback(() => {
    setOpen(false);
    setCopied(false);
    setCopyError(false);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    document.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => {
      urlInputRef.current?.focus();
      urlInputRef.current?.select();
    }, 50);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
      window.clearTimeout(focusTimer);
    };
  }, [open, close]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2200);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const shareText = text || title || 'Check this out on PROOF';
  const resolvedTitle = title || shareText;

  const copyLink = async () => {
    setCopyError(false);
    let ok = await copyText(url);
    if (!ok && urlInputRef.current) {
      // Fallback: select the visible input so the user can press Ctrl/Cmd+C.
      urlInputRef.current.focus();
      urlInputRef.current.select();
      try { ok = document.execCommand('copy'); } catch { ok = false; }
    }
    if (ok) {
      setCopied(true);
    } else {
      setCopyError(true);
      urlInputRef.current?.focus();
      urlInputRef.current?.select();
    }
  };

  const openWindow = (target: string) => {
    window.open(target, '_blank', 'noopener,noreferrer,width=640,height=560');
  };

  const modal = typeof document !== 'undefined' ? createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="share-modal"
          className="fixed inset-0 z-[100] flex items-end justify-center p-0 sm:items-center sm:p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
        >
          <div
            className="absolute inset-0 bg-black/55 backdrop-blur-sm"
            onClick={close}
            aria-hidden="true"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Share options"
            initial={{ opacity: 0, y: 36, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32, mass: 0.8 }}
            className="relative z-10 w-full max-w-md rounded-t-2xl border border-line bg-surface p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-left shadow-2xl sm:rounded-2xl sm:pb-5"
          >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-ink">Share on PROOF</h2>
            <p className="mt-1 truncate text-sm text-muted">{resolvedTitle}</p>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="Close share dialog"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-elevated hover:text-ink"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>

        <label className="mt-4 block text-xs font-semibold uppercase tracking-wide text-muted" htmlFor="share-link-input">
          Share link
        </label>
        <div className="mt-1.5 flex items-stretch gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-line bg-elevated px-3">
            <LinkIcon className="h-4 w-4 shrink-0 text-muted" />
            <input
              ref={urlInputRef}
              id="share-link-input"
              readOnly
              value={url}
              onFocus={(event) => event.currentTarget.select()}
              onClick={(event) => event.currentTarget.select()}
              className="h-11 min-w-0 flex-1 bg-transparent text-sm text-ink outline-none selection:bg-brand/25"
            />
          </div>
          <button
            type="button"
            onClick={copyLink}
            className={`inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-bold text-white transition-colors ${
              copied ? 'bg-ok' : 'bg-brand hover:bg-brand-deep'
            }`}
          >
            {copied ? <CheckIcon className="h-4 w-4" /> : <CopyIcon className="h-4 w-4" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
        <p className="mt-1.5 break-all rounded-lg bg-elevated px-3 py-2 text-xs text-muted" aria-live="polite">
          {copied
            ? 'Link copied to clipboard.'
            : copyError
            ? 'Clipboard blocked — the link is selected above. Press Ctrl/Cmd+C to copy.'
            : url}
        </p>

        <div className="mt-5 grid grid-cols-3 gap-2.5">
          <a
            href={shareOnXUrl(shareText, url)}
            target="_blank"
            rel="noreferrer"
            onClick={(event) => { event.preventDefault(); openWindow(shareOnXUrl(shareText, url)); }}
            aria-label="Share on X"
            className="flex flex-col items-center gap-1.5 rounded-xl border border-line bg-surface px-2 py-3 text-xs font-semibold text-ink transition-colors hover:border-ink/30 hover:bg-elevated"
          >
            <span className="grid h-9 w-9 place-items-center rounded-full bg-black text-white">
              <XBrandIcon />
            </span>
            X
          </a>
          <a
            href={shareOnWhatsAppUrl(shareText, url)}
            target="_blank"
            rel="noreferrer"
            onClick={(event) => { event.preventDefault(); openWindow(shareOnWhatsAppUrl(shareText, url)); }}
            aria-label="Share on WhatsApp"
            className="flex flex-col items-center gap-1.5 rounded-xl border border-line bg-surface px-2 py-3 text-xs font-semibold text-ink transition-colors hover:border-[#25D366]/60 hover:bg-elevated"
          >
            <span className="grid h-9 w-9 place-items-center rounded-full bg-[#25D366] text-white">
              <WhatsAppIcon />
            </span>
            WhatsApp
          </a>
          <a
            href={shareOnTelegramUrl(shareText, url)}
            target="_blank"
            rel="noreferrer"
            onClick={(event) => { event.preventDefault(); openWindow(shareOnTelegramUrl(shareText, url)); }}
            aria-label="Share on Telegram"
            className="flex flex-col items-center gap-1.5 rounded-xl border border-line bg-surface px-2 py-3 text-xs font-semibold text-ink transition-colors hover:border-[#229ED9]/60 hover:bg-elevated"
          >
            <span className="grid h-9 w-9 place-items-center rounded-full bg-[#229ED9] text-white">
              <TelegramIcon />
            </span>
            Telegram
          </a>
        </div>
      </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  ) : null;

  return (
    <div className={`inline-block ${className}`}>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${label}${resolvedTitle ? `: ${resolvedTitle}` : ''}`}
        className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-line bg-surface font-semibold text-ink transition-all duration-200 hover:border-brand hover:bg-elevated active:scale-[0.97] focus:outline-none focus:ring-2 focus:ring-brand/40 ${
          compact ? 'px-2.5 py-1.5 text-xs' : 'px-3.5 py-2.5 text-sm'
        }`}
      >
        <ShareIcon className={compact ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
        {label}
      </button>
      {modal}
    </div>
  );
}
