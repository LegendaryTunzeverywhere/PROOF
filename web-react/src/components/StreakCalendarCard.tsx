import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { userService } from '../services/user.service';
import {
  buildGoogleCalendarUrl,
  buildStudyReminderIcs,
  downloadIcs,
  formatTimeLabel,
  localTimeZone,
} from '../lib/calendar';

type StreakCalendarCardProps = {
  compact?: boolean;
  className?: string;
};

const DURATION_OPTIONS = [15, 30, 45, 60, 90];

export function StreakCalendarCard({ compact = false, className = '' }: StreakCalendarCardProps) {
  const { user, updateUser } = useAuth();
  const [time, setTime] = useState(user?.prefs?.studyTime || '19:00');
  const [duration, setDuration] = useState<number>(
    Number(user?.prefs?.studyDuration) || Number(user?.prefs?.minutesPerDay) || 30
  );
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user?.prefs?.studyTime) setTime(user.prefs.studyTime);
    if (user?.prefs?.studyDuration) setDuration(Number(user.prefs.studyDuration));
  }, [user?.prefs?.studyTime, user?.prefs?.studyDuration]);

  const persist = async (nextTime: string, nextDuration: number) => {
    if (!user) return;
    try {
      setSaving(true);
      setError(null);
      const { user: updated } = await userService.updateProfile({
        prefs: {
          ...user.prefs,
          studyTime: nextTime,
          studyDuration: nextDuration,
        },
      });
      updateUser(updated);
      setSavedAt(Date.now());
    } catch (err: any) {
      console.error('Failed to save study reminder time:', err);
      setError(err?.message || 'Could not save your study time.');
    } finally {
      setSaving(false);
    }
  };

  const changeTime = (nextTime: string) => {
    setTime(nextTime);
    if (/^([01]\d|2[0-3]):[0-5]\d$/.test(nextTime)) void persist(nextTime, duration);
  };

  const changeDuration = (nextDuration: number) => {
    setDuration(nextDuration);
    void persist(time, nextDuration);
  };

  const appUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const reminderOptions = {
    time,
    durationMin: duration,
    title: 'PROOF — daily study streak',
    details: `Keep your streak alive: ${duration} minutes of learning on PROOF. Complete a lesson or proof today.`,
    url: appUrl,
  };
  const googleUrl = buildGoogleCalendarUrl(reminderOptions);
  const streakLine = user?.streak?.current
    ? `${user.streak.current}-day streak on the line.`
    : 'Start a streak today.';

  const downloadCalendarFile = () => {
    downloadIcs('proof-streak-reminder.ics', buildStudyReminderIcs(reminderOptions));
  };

  return (
    <section
      className={`rounded-2xl border border-brand/25 bg-surface p-4 shadow-sm ${compact ? '' : 'p-5'} ${className}`}
      aria-labelledby="streak-calendar-title"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-xl" aria-hidden="true">
            🗓️
          </span>
          <div>
            <h2 id="streak-calendar-title" className="text-base font-bold text-ink">
              Schedule your daily study time
            </h2>
            <p className="mt-0.5 text-sm text-muted">
              {streakLine} Pick a time and add a recurring reminder to Google Calendar so you never miss a day.
            </p>
          </div>
        </div>
        {savedAt && !saving && (
          <span className="rounded-full bg-ok-soft px-2.5 py-1 text-xs font-bold text-ok">Time saved</span>
        )}
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-[auto_1fr_auto] sm:items-end">
        <label className="grid gap-1 text-xs font-semibold uppercase tracking-wide text-muted">
          Study time
          <input
            type="time"
            value={time}
            onChange={(event) => changeTime(event.target.value)}
            className="h-11 rounded-xl border border-line bg-surface-2 px-3 text-sm font-semibold text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
          />
        </label>
        <label className="grid gap-1 text-xs font-semibold uppercase tracking-wide text-muted">
          Session length
          <select
            value={duration}
            onChange={(event) => changeDuration(Number(event.target.value))}
            className="h-11 rounded-xl border border-line bg-surface-2 px-3 text-sm font-semibold text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
          >
            {Array.from(new Set([...DURATION_OPTIONS, duration])).sort((a, b) => a - b).map((minutes) => (
              <option key={minutes} value={minutes}>{minutes} minutes</option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap gap-2">
          <a
            href={googleUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-bold text-white transition-colors hover:bg-brand-deep"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
              <path fill="#fff" d="M21 12.2c0-.7-.1-1.4-.2-2H12v3.8h5c-.2 1.2-.9 2.2-1.9 2.9v2.4h3.1c1.8-1.7 2.8-4.1 2.8-7.1z" />
              <path fill="#fff" d="M12 21c2.6 0 4.8-.9 6.4-2.4l-3.1-2.4c-.9.6-2 .9-3.3.9-2.5 0-4.7-1.7-5.4-4H3.4v2.5C5 18.9 8.2 21 12 21z" opacity=".85" />
              <path fill="#fff" d="M6.6 13.1c-.2-.6-.3-1.2-.3-1.9s.1-1.3.3-1.9V6.8H3.4C2.8 8.1 2.4 9.5 2.4 11s.4 2.9 1 4.2l3.2-2.1z" opacity=".7" />
              <path fill="#fff" d="M12 5.9c1.4 0 2.7.5 3.7 1.4l2.8-2.8C16.8 2.9 14.6 2 12 2 8.2 2 5 4.1 3.4 6.8l3.2 2.5c.7-2.3 2.9-3.4 5.4-3.4z" opacity=".9" />
            </svg>
            Add to Google Calendar
          </a>
          <button
            type="button"
            onClick={downloadCalendarFile}
            className="inline-flex h-11 items-center justify-center rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-muted transition-colors hover:border-brand hover:text-ink"
            title="Download an .ics file for Apple Calendar or Outlook"
          >
            .ics
          </button>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
        <span>
          Daily at <strong className="text-ink">{formatTimeLabel(time)}</strong> for {duration} min · repeats every day ({localTimeZone()})
        </span>
        {saving && <span>Saving…</span>}
        {error && <span className="font-medium text-bad">{error}</span>}
      </div>
    </section>
  );
}
