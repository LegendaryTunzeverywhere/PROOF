/**
 * Calendar helpers for the daily streak study reminder.
 * Builds a recurring Google Calendar event and an .ics fallback (Apple /
 * Outlook) entirely client-side — no OAuth or server setup required.
 */

export interface StudyReminderOptions {
  time: string; // HH:MM (24h, local time)
  durationMin: number;
  title?: string;
  details?: string;
  url?: string;
}

function parseTime(time: string): { hours: number; minutes: number } {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(time || '').trim());
  if (!match) return { hours: 19, minutes: 0 };
  return { hours: Number(match[1]), minutes: Number(match[2]) };
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** First occurrence: today at the chosen time, or tomorrow if that time already passed. */
export function nextStudyStart(time: string, now = new Date()): Date {
  const { hours, minutes } = parseTime(time);
  const start = new Date(now);
  start.setHours(hours, minutes, 0, 0);
  if (start.getTime() <= now.getTime()) start.setDate(start.getDate() + 1);
  return start;
}

/** Format a Date as a floating local timestamp used by Google Calendar templates. */
function formatLocalStamp(date: Date): string {
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}T${pad(date.getHours())}${pad(date.getMinutes())}00`;
}

function formatUtcStamp(date: Date): string {
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;
}

export function localTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function buildGoogleCalendarUrl(options: StudyReminderOptions, now = new Date()): string {
  const duration = Math.min(180, Math.max(10, Number(options.durationMin) || 30));
  const start = nextStudyStart(options.time, now);
  const end = new Date(start.getTime() + duration * 60_000);
  const title = options.title || 'PROOF — daily study streak';
  const details = [
    options.details || 'Keep your learning streak alive. Complete one lesson or proof today.',
    options.url ? `Open PROOF: ${options.url}` : '',
  ].filter(Boolean).join('\n\n');

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    details,
    dates: `${formatLocalStamp(start)}/${formatLocalStamp(end)}`,
    ctz: localTimeZone(),
    recur: 'RRULE:FREQ=DAILY',
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function buildStudyReminderIcs(options: StudyReminderOptions, now = new Date()): string {
  const duration = Math.min(180, Math.max(10, Number(options.durationMin) || 30));
  const start = nextStudyStart(options.time, now);
  const end = new Date(start.getTime() + duration * 60_000);
  const title = options.title || 'PROOF — daily study streak';
  const description = [
    options.details || 'Keep your learning streak alive. Complete one lesson or proof today.',
    options.url ? `Open PROOF: ${options.url}` : '',
  ].filter(Boolean).join('\\n\\n');
  const uid = `proof-streak-${start.getTime()}@proof.app`;
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//PROOF//Streak Reminder//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${formatUtcStamp(now)}`,
    `DTSTART:${formatLocalStamp(start)}`,
    `DTEND:${formatLocalStamp(end)}`,
    'RRULE:FREQ=DAILY',
    `SUMMARY:${title}`,
    `DESCRIPTION:${description}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}

export function downloadIcs(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function formatTimeLabel(time: string): string {
  const { hours, minutes } = parseTime(time);
  const date = new Date();
  date.setHours(hours, minutes, 0, 0);
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(date);
}
