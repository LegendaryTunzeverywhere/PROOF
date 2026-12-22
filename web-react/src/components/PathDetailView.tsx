import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { LockClosedIcon } from '@heroicons/react/24/outline';
import { Reveal } from './Reveal';
import { pathsService } from '../services/paths.service';
import type { LearningPath } from '../types/api';

interface PathDetailViewProps {
  pathId: string;
}

export function PathDetailView({ pathId }: PathDetailViewProps) {
  const [path, setPath] = useState<LearningPath | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadPath();
  }, [pathId]);

  const loadPath = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await pathsService.getPath(pathId);
      setPath(response.path);
    } catch (err: any) {
      console.error('Failed to load path:', err);
      setError(err.message || 'Failed to load path');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand border-t-transparent" />
      </div>
    );
  }

  if (error || !path) {
    return (
      <div className="rounded-2xl border border-bad bg-bad-soft p-8 text-center">
        <p className="font-semibold text-bad">Failed to load path</p>
        <p className="mt-2 text-sm text-bad">{error}</p>
        <Link
          to="/learn"
          className="mt-4 inline-block rounded-lg bg-bad px-4 py-2 text-sm font-semibold text-white"
        >
          Back to Learning
        </Link>
      </div>
    );
  }

  const isItemComplete = (item: any) => item.kind === 'study'
    ? Boolean(item.practiceDone)
    : item.attempt?.status === 'passed';

  const getDayIcon = (day: any) => {
    const allDone = day.items.every(isItemComplete);
    if (day.kind === 'final') return '🏆';
    if (day.kind !== 'study') return '🎯';
    if (allDone) return '✅';
    return ['📖', '📗', '📘'][day.index % 3];
  };

  const getItemIcon = (item: any) => {
    if (item.kind === 'study') return item.practiceDone ? '✏️' : '📖';
    if (item.kind === 'final') return '🏆';
    if (item.kind === 'project') return '🛠️';
    return '🎯';
  };

  const firstTopic = path.days.flatMap((day) => day.items).find((item) => item.topic)?.topic || '';
  const languageName = path.skillSlug === 'languages'
    ? ({ fr: 'French', es: 'Spanish', de: 'German', pt: 'Portuguese', zh: 'Mandarin' } as Record<string, string>)[firstTopic.split('-')[0]]
    : undefined;
  const pathTitle = languageName && path.title.startsWith('Languages')
    ? `${languageName} — ${path.level} Path`
    : path.title;

  const studySequence = path.days.flatMap((day: any) =>
    day.items
      .map((item: any, itemIndex: number) => ({ day, item, itemIndex }))
      .filter(({ item }: { item: any }) => item.kind === 'study')
  );
  const isLessonLocked = (dayIndex: number, itemIndex: number, item: any) => {
    if (item.practiceDone) return false;
    const currentIndex = studySequence.findIndex((entry) => entry.day.index === dayIndex && entry.itemIndex === itemIndex);
    return currentIndex > 0 && studySequence.slice(0, currentIndex).some((entry) => !entry.item.practiceDone);
  };

  // Curriculum overview: outcomes, weekly milestones, and workload stats.
  const derivedOutcomes: string[] = path.outcomes?.length
    ? path.outcomes
    : (() => {
        const list: string[] = [];
        for (const day of path.days as any[]) {
          for (const item of day.items || []) {
            if (item.kind !== 'study') continue;
            for (const objective of item.objectives || []) {
              const clean = String(objective || '').trim();
              if (clean && !list.includes(clean) && list.length < 8) list.push(clean);
            }
          }
        }
        return list.length ? list : path.days.slice(0, 4).map((day: any) => day.title);
      })();

  const daysList = path.days as any[];
  const totalMin = path.totalMin ?? daysList.reduce((sum, day) => sum + Number(day.estMin || 0), 0);
  const curriculum = path.curriculum ?? {
    lessons: daysList.reduce((sum, day) => sum + (day.items || []).filter((item: any) => item.kind === 'study').length, 0),
    proofs: daysList.reduce((sum, day) => sum + (day.items || []).filter((item: any) => item.kind === 'proof').length, 0),
    projects: daysList.reduce((sum, day) => sum + (day.items || []).filter((item: any) => item.kind === 'project').length, 0),
    finals: daysList.reduce((sum, day) => sum + (day.items || []).filter((item: any) => item.kind === 'final').length, 0),
    totalMin,
    estimatedHours: Math.round((totalMin / 60) * 10) / 10,
  };
  const weeks = path.weeks?.length
    ? path.weeks
    : daysList.reduce((acc: any[], day: any, i: number) => {
        const weekIndex = Math.floor(i / 7) + 1;
        let week = acc.find((entry) => entry.index === weekIndex);
        if (!week) {
          const totalWeeks = Math.ceil(daysList.length / 7);
          const theme = totalWeeks === 1 ? 'Full path' : weekIndex === 1 ? 'Foundations' : weekIndex === totalWeeks ? 'Proof & Mastery' : 'Build & Practice';
          week = {
            index: weekIndex,
            title: totalWeeks === 1 ? 'This week’s plan' : `Week ${weekIndex} · ${theme}`,
            theme,
            dayIndexes: [],
            estMin: 0,
            xp: 0,
            rewardNim: 0,
            objectives: [],
          };
          acc.push(week);
        }
        week.dayIndexes.push(day.index);
        week.estMin += Number(day.estMin || 0);
        week.xp += Number(day.xp || 0);
        week.rewardNim += Number(day.rewardNim || 0);
        for (const objective of day.objectives || []) {
          if (week.objectives.length < 3 && !week.objectives.includes(objective)) week.objectives.push(objective);
        }
        return acc;
      }, []);

  const estimatedFinish = (() => {
    const finish = new Date();
    finish.setDate(finish.getDate() + Math.max(1, daysList.length) - 1);
    return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(finish);
  })();

  return (
    <div className="space-y-6">
      {/* Header */}
      <Reveal>
        <div className="flex items-center justify-between gap-4">
          <Link
            to="/learn"
            className="text-sm font-semibold text-muted transition-colors hover:text-brand"
          >
            ← Back to Learning
          </Link>
          <div className="rounded-full bg-gold/10 px-3 py-1 text-sm font-semibold text-gold">
            💰 {path.rewardNim?.toFixed(1) || 0} NIM in this path
          </div>
        </div>
      </Reveal>

      {/* Hero Card */}
      <Reveal delay={0.05}>
        <div
          className="rounded-2xl p-6 shadow-lg"
          style={{
            background: 'linear-gradient(135deg, var(--brand), var(--brand-deep))',
          }}
        >
          <div className="text-4xl">{path.skillEmoji}</div>
          <h1 className="mt-3 text-3xl font-bold text-white">{pathTitle}</h1>
          <p className="mt-2 text-base leading-relaxed text-white/90">{path.description}</p>

          {/* Progress Bar */}
          <div className="mt-4 flex items-center gap-3">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/20">
              <div
                className="h-full bg-white/90 transition-all duration-500"
                style={{ width: `${path.percent}%` }}
              />
            </div>
            <div className="text-sm font-bold text-white">{path.percent}%</div>
          </div>

          {/* Metadata */}
          <div className="mt-4 flex flex-wrap gap-2">
            <span className="rounded-full bg-white/20 px-3 py-1 text-sm font-medium text-white backdrop-blur-sm">
              {path.level}
            </span>
            <span className="rounded-full bg-white/20 px-3 py-1 text-sm font-medium text-white backdrop-blur-sm">
              {path.minutesPerDay} min/day
            </span>
            <span className="rounded-full bg-white/20 px-3 py-1 text-sm font-medium text-white backdrop-blur-sm">
              {path.totalXp} XP total
            </span>
            <span className="rounded-full bg-white/20 px-3 py-1 text-sm font-medium text-white backdrop-blur-sm">
              {curriculum.estimatedHours}h total
            </span>
          </div>
        </div>
      </Reveal>

      {/* Curriculum Overview */}
      <Reveal delay={0.07}>
        <div className="grid gap-4 lg:grid-cols-[1.25fr_0.75fr]">
          {derivedOutcomes.length > 0 && (
            <div className="rounded-2xl border border-line bg-surface p-5 shadow-sm">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">What you'll learn</h2>
              <p className="mt-1 text-sm text-muted">
                By the end of this path you'll be able to:
              </p>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {derivedOutcomes.map((outcome) => (
                  <li key={outcome} className="flex items-start gap-2 text-sm text-ink">
                    <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-brand-soft text-[10px] font-bold text-brand" aria-hidden="true">✓</span>
                    <span>{outcome}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="rounded-2xl border border-line bg-surface p-5 shadow-sm">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">Curriculum at a glance</h2>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-xl bg-elevated p-3">
                <dt className="text-xs text-muted">Lessons</dt>
                <dd className="mt-0.5 text-xl font-bold text-ink">{curriculum.lessons}</dd>
              </div>
              <div className="rounded-xl bg-elevated p-3">
                <dt className="text-xs text-muted">Proof checkpoints</dt>
                <dd className="mt-0.5 text-xl font-bold text-ink">{curriculum.proofs + curriculum.projects + curriculum.finals}</dd>
              </div>
              <div className="rounded-xl bg-elevated p-3">
                <dt className="text-xs text-muted">Total study time</dt>
                <dd className="mt-0.5 text-xl font-bold text-ink">{curriculum.estimatedHours}h</dd>
              </div>
              <div className="rounded-xl bg-elevated p-3">
                <dt className="text-xs text-muted">Finish by</dt>
                <dd className="mt-0.5 text-sm font-bold text-ink">{estimatedFinish}</dd>
              </div>
            </dl>
            <p className="mt-3 text-xs text-muted">
              One day at a time at {path.minutesPerDay} min/day · {path.days.length} days.
            </p>
          </div>
        </div>
      </Reveal>

      {/* Weekly Plan */}
      {weeks.length > 0 && (
        <Reveal delay={0.08}>
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Weekly plan</h2>
              <span className="text-sm text-muted">{weeks.length} week{weeks.length === 1 ? '' : 's'}</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {weeks.map((week) => (
                <motion.div key={week.index} initial={{opacity:0,y:14}} animate={{opacity:1,y:0}} transition={{duration:0.3, delay:0.1, ease:'easeOut'}} whileHover={{y:-2}} className="rounded-2xl border border-line bg-surface p-4 shadow-sm">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-bold text-ink">{week.title}</h3>
                    <span className="shrink-0 rounded-full bg-brand-soft px-2 py-0.5 text-[11px] font-semibold text-brand">
                      Days {week.dayIndexes[0]}–{week.dayIndexes[week.dayIndexes.length - 1]}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
                    <span>{week.estMin} min</span>
                    <span>+{week.xp} XP</span>
                    {week.rewardNim > 0 && <span className="font-semibold text-gold">+{week.rewardNim} NIM</span>}
                  </div>
                  {week.objectives?.length > 0 && (
                    <ul className="mt-2 space-y-1">
                      {week.objectives.slice(0, 3).map((objective: string) => (
                        <li key={objective} className="flex items-start gap-1.5 text-xs text-muted">
                          <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-brand" aria-hidden="true" />
                          <span>{objective}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </motion.div>
              ))}
            </div>
          </div>
        </Reveal>
      )}

      {/* Days List */}
      <Reveal delay={0.1}>
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">
              {path.days.length}-Day Skill Path
            </h2>
            <span className="text-sm text-muted">Tap to expand</span>
          </div>

          <div className="space-y-3">
            {path.days.map((day: any) => {
              const allDone = day.items.every(isItemComplete);
              const icon = getDayIcon(day);

              return (
                <details
                  key={day.index}
                  className={`group rounded-2xl border ${
                    allDone ? 'border-ok bg-ok-soft/30' : 'border-line bg-surface'
                  } shadow-sm transition-all`}
                  open={day.index === 1}
                >
                  <summary className="flex cursor-pointer items-center gap-4 p-4 transition-colors hover:bg-elevated">
                    <div
                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-2xl ${
                        day.kind !== 'study'
                          ? 'bg-gold/10'
                          : allDone
                          ? 'bg-ok-soft'
                          : 'bg-brand-soft'
                      }`}
                    >
                      {icon}
                    </div>
                    <div className="flex-1">
                      <h3 className="text-base font-bold text-ink">
                        Day {day.index} · {day.title}
                      </h3>
                      {day.focus && (
                        <p className="mt-0.5 text-sm font-medium text-ink-soft">{day.focus}</p>
                      )}
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
                        <span>{day.estMin} min</span>
                        <span>·</span>
                        <span>+{day.xp} XP</span>
                        {day.rewardNim > 0 && (
                          <>
                            <span>·</span>
                            <span className="font-semibold text-gold">+{day.rewardNim} NIM</span>
                          </>
                        )}
                        {day.milestone && (
                          <span className="rounded-full bg-gold/10 px-2 py-0.5 text-[11px] font-semibold text-gold">
                            Week {day.week || 1} milestone
                          </span>
                        )}
                      </div>
                    </div>
                    {allDone && (
                      <div className="shrink-0 rounded-full bg-ok px-3 py-1 text-xs font-semibold text-white">
                        ✓ Complete
                      </div>
                    )}
                  </summary>

                  {/* Day Items */}
                  <div className="border-t border-line p-4">
                    {day.objectives?.length > 0 && (
                      <div className="mb-3 rounded-xl border border-brand/20 bg-brand-soft/40 p-3">
                        <p className="text-[11px] font-bold uppercase tracking-wide text-brand">Today's goals</p>
                        <ul className="mt-1.5 space-y-1">
                          {day.objectives.map((objective: string) => (
                            <li key={objective} className="flex items-start gap-2 text-sm text-ink">
                              <span className="mt-0.5 text-brand" aria-hidden="true">✓</span>
                              <span>{objective}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    <div className="space-y-2">
                      {day.items.map((item: any, idx: number) => {
                        const lessonLocked = item.kind === 'study' && isLessonLocked(day.index, idx, item);
                        const status = item.attempt
                          ? item.attempt.status === 'passed'
                            ? 'passed'
                            : 'failed'
                          : item.practiceDone
                          ? 'done'
                          : 'pending';

                        return (
                          <div
                            key={idx}
                            className="flex items-center gap-3 rounded-lg border border-line bg-elevated p-3 transition-all hover:border-brand"
                          >
                            <span className="text-xl">{getItemIcon(item)}</span>
                            <div className="flex-1">
                              <h4 className="text-sm font-semibold text-ink">{item.title}</h4>
                              <div className="mt-0.5 text-xs text-muted">
                                {item.kind === 'study'
                                  ? 'Lesson + practice'
                                  : `${
                                      item.kind === 'final'
                                        ? 'Final assessment'
                                        : item.kind === 'project'
                                        ? 'Project proof'
                                        : 'Proof checkpoint'
                                    } · ${item.estMin} min`}
                                {item.rewardNim && ` · ${item.rewardNim} NIM`}
                              </div>
                            </div>

                            {/* Status Badge */}
                            {status !== 'pending' && (
                              <div
                                className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
                                  status === 'passed'
                                    ? 'bg-ok-soft text-ok'
                                    : status === 'done'
                                    ? 'bg-brand-soft text-brand'
                                    : 'bg-bad-soft text-bad'
                                }`}
                              >
                                {status === 'passed'
                                  ? `✓ ${item.attempt.score}`
                                  : status === 'done'
                                  ? '✓'
                                  : '✗'}
                              </div>
                            )}

                            {/* Action Button */}
                            {item.kind === 'study' && item.practiceDone ? (
                              <span
                                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-ok/30 bg-ok-soft px-3 py-2 text-sm font-semibold text-ok"
                                title="Completed lessons are locked and cannot be redone"
                              >
                                <LockClosedIcon className="h-4 w-4" aria-hidden="true" />
                                Completed
                              </span>
                            ) : item.kind === 'study' && lessonLocked ? (
                              <span
                                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-sm font-semibold text-muted"
                                title="Finish the previous lesson's practice to unlock this lesson"
                              >
                                <LockClosedIcon className="h-4 w-4" aria-hidden="true" />
                                Locked
                              </span>
                            ) : item.kind === 'study' ? (
                              <Link
                                to={`/learn/lesson/${pathId}/${path.skillSlug}/${item.topic}?day=${day.index}`}
                                className="shrink-0 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-deep"
                              >
                                {item.lessonDone ? 'Finish practice' : 'Learn'}
                              </Link>
                            ) : (
                              <Link
                                to={`/prove/challenge/${item.challengeId}?fromPath=${pathId}`}
                                className={`shrink-0 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
                                  item.attempt?.status === 'passed'
                                    ? 'bg-elevated text-ink hover:bg-surface-2'
                                    : 'bg-gold text-white hover:bg-gold/90'
                                }`}
                              >
                                {item.attempt
                                  ? item.attempt.status === 'passed'
                                    ? 'Review'
                                    : 'Retry'
                                  : 'Start proof'}
                              </Link>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </details>
              );
            })}
          </div>
        </div>
      </Reveal>
    </div>
  );
}
