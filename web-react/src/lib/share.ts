/** Client-side helpers for shareable links (skills, posted work, proofs). */

export function absoluteAppUrl(path: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  if (/^https?:\/\//i.test(path)) return path;
  return `${origin}${path.startsWith('/') ? path : `/${path}`}`;
}

export function skillShareUrl(skillSlug: string, username?: string): string {
  const base = absoluteAppUrl(`/skill/${encodeURIComponent(skillSlug)}`);
  return username ? `${base}?u=${encodeURIComponent(username)}` : base;
}

export function taskShareUrl(taskId: string): string {
  return absoluteAppUrl(`/task/${encodeURIComponent(taskId)}`);
}

export function proofShareUrl(publicId?: string): string {
  if (!publicId) return typeof window !== 'undefined' ? window.location.href : '';
  return absoluteAppUrl(`/p/${encodeURIComponent(publicId)}`);
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the legacy path below.
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function shareOnXUrl(text: string, url: string): string {
  const intent = new URL('https://twitter.com/intent/tweet');
  intent.searchParams.set('text', text);
  if (url) intent.searchParams.set('url', url);
  return intent.toString();
}

export function shareOnWhatsAppUrl(text: string, url: string): string {
  return `https://wa.me/?text=${encodeURIComponent(`${text}${url ? ` ${url}` : ''}`)}`;
}

export function shareOnTelegramUrl(text: string, url: string): string {
  const intent = new URL('https://t.me/share/url');
  if (url) intent.searchParams.set('url', url);
  if (text) intent.searchParams.set('text', text);
  return intent.toString();
}
