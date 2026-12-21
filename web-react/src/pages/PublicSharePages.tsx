import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';

function PublicShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-app px-4 py-8 sm:py-12">
      <div className="mx-auto w-full max-w-2xl space-y-5">
        <header className="flex items-center justify-between">
          <Link to="/" className="text-sm font-black tracking-[0.22em] text-ink">
            PR<span className="text-gold">O</span>OF
          </Link>
          <Link
            to="/"
            className="rounded-xl bg-brand px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-brand-deep"
          >
            Start learning
          </Link>
        </header>
        {children}
        <p className="text-center text-xs text-muted">Learn it. Prove it. Earn it.</p>
      </div>
    </div>
  );
}

function LoadingCard({ label }: { label: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-8 text-center shadow-sm">
      <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-brand border-t-transparent" />
      <p className="mt-3 text-sm text-muted">{label}</p>
    </div>
  );
}

function ErrorCard({ message }: { message: string }) {
  return (
    <div className="rounded-2xl border border-bad bg-bad-soft p-8 text-center">
      <p className="font-semibold text-bad">{message}</p>
      <Link to="/" className="mt-4 inline-block rounded-lg bg-brand px-4 py-2 text-sm font-bold text-white">
        Go to PROOF
      </Link>
    </div>
  );
}

interface SharedSkillResponse {
  skill: { slug: string; name: string; emoji: string; blurb: string; category: string };
  stats: { learners: number; verifiedLearners: number; proofsPassed: number };
  topProofers: Array<{ username: string; avatar: string; score: number; tier: string; verified: boolean }>;
  proofer: { username: string; avatar: string; score: number; tier: string; verified: boolean; proofsPassed: number } | null;
}

export function PublicSkillPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();
  const username = searchParams.get('u') || '';
  const [data, setData] = useState<SharedSkillResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setError(null);
    const query = username ? `?u=${encodeURIComponent(username)}` : '';
    api.get<SharedSkillResponse>(`/api/share/skill/${encodeURIComponent(slug)}${query}`)
      .then((response) => { if (!cancelled) setData(response); })
      .catch((err: any) => { if (!cancelled) setError(err?.message || 'Skill not found.'); });
    return () => { cancelled = true; };
  }, [slug, username]);

  if (error) return <PublicShell><ErrorCard message={error} /></PublicShell>;
  if (!data) return <PublicShell><LoadingCard label="Loading skill..." /></PublicShell>;

  const { skill, stats, topProofers, proofer } = data;

  return (
    <PublicShell>
      <section
        className="rounded-2xl p-6 text-white shadow-lg"
        style={{ background: 'linear-gradient(135deg, var(--brand), var(--brand-deep))' }}
      >
        <div className="text-4xl">{skill.emoji}</div>
        <p className="mt-3 text-xs font-bold uppercase tracking-[0.2em] text-white/80">Skill on PROOF</p>
        <h1 className="mt-1 text-3xl font-bold">{skill.name}</h1>
        {skill.blurb && <p className="mt-2 text-sm leading-relaxed text-white/90">{skill.blurb}</p>}
        <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold">
          <span className="rounded-full bg-white/20 px-3 py-1">{stats.learners} learners</span>
          <span className="rounded-full bg-white/20 px-3 py-1">{stats.verifiedLearners} verified</span>
          <span className="rounded-full bg-white/20 px-3 py-1">{stats.proofsPassed} proofs passed</span>
        </div>
      </section>

      {proofer && (
        <section className="rounded-2xl border border-ok/30 bg-surface p-5 shadow-sm">
          <div className="flex items-center gap-4">
            <div className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-brand-soft text-3xl">
              {proofer.avatar || '👤'}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm text-muted">Skill proof</p>
              <h2 className="text-xl font-bold text-ink">{proofer.username}</h2>
              <p className="mt-0.5 text-sm text-muted">
                {proofer.verified ? `Verified · ${proofer.tier}` : `In progress · ${proofer.tier}`}
                {proofer.proofsPassed ? ` · ${proofer.proofsPassed} proofs passed` : ''}
              </p>
            </div>
            <div className="text-right">
              <div className={`text-3xl font-black ${proofer.verified ? 'text-ok' : 'text-brand'}`}>{proofer.score}%</div>
              <div className="text-xs font-semibold uppercase tracking-wide text-muted">Proof score</div>
            </div>
          </div>
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-elevated">
            <div
              className={`h-full transition-all duration-500 ${proofer.verified ? 'bg-ok' : 'bg-brand'}`}
              style={{ width: `${Math.min(100, Math.max(0, proofer.score))}%` }}
            />
          </div>
          <p className="mt-3 text-xs text-muted">
            Scores come from graded, rubric-based proofs — not self-reported claims.
          </p>
        </section>
      )}

      {topProofers.length > 0 && (
        <section className="rounded-2xl border border-line bg-surface p-5 shadow-sm">
          <h2 className="text-xs font-bold uppercase tracking-wide text-muted">Top proofers in {skill.name}</h2>
          <ul className="mt-3 divide-y divide-line">
            {topProofers.map((entry, index) => (
              <li key={entry.username} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                <span className="w-5 text-sm font-bold text-muted">#{index + 1}</span>
                <span className="text-xl">{entry.avatar || '👤'}</span>
                <span className="flex-1 truncate text-sm font-semibold text-ink">{entry.username}</span>
                <span className="text-xs text-muted">{entry.tier}</span>
                <span className={`text-sm font-bold ${entry.verified ? 'text-ok' : 'text-brand'}`}>{entry.score}%</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="rounded-2xl border border-line bg-surface p-5 text-center shadow-sm">
        <h2 className="text-lg font-bold text-ink">Want to prove you can {skill.name.toLowerCase()}?</h2>
        <p className="mt-1 text-sm text-muted">
          Build a personalized learning path, pass real proof checkpoints, and earn NIM.
        </p>
        <Link
          to="/"
          className="mt-4 inline-flex rounded-xl bg-brand px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-brand-deep"
        >
          Start the {skill.name} path
        </Link>
      </section>
    </PublicShell>
  );
}

interface SharedTaskResponse {
  task: {
    id: string;
    title: string;
    description: string;
    budgetNim: number;
    status: string;
    postedAt: number | string;
    tags: string[];
    minProof: { skillSlug: string; min: number } | null;
    applicants: number;
    client: { username: string; avatar: string; reputation: number } | null;
    skillName: string | null;
  };
}

export function PublicTaskPage() {
  const { id = '' } = useParams<{ id: string }>();
  const [data, setData] = useState<SharedTaskResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setError(null);
    api.get<SharedTaskResponse>(`/api/share/task/${encodeURIComponent(id)}`)
      .then((response) => { if (!cancelled) setData(response); })
      .catch((err: any) => { if (!cancelled) setError(err?.message || 'Posted work not found.'); });
    return () => { cancelled = true; };
  }, [id]);

  if (error) return <PublicShell><ErrorCard message={error} /></PublicShell>;
  if (!data) return <PublicShell><LoadingCard label="Loading posted work..." /></PublicShell>;

  const { task } = data;
  const postedLabel = Number.isFinite(new Date(task.postedAt).getTime())
    ? new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(task.postedAt))
    : '';
  const statusLabel = task.status === 'open' ? 'Accepting applicants' : task.status;

  return (
    <PublicShell>
      <section className="rounded-2xl border border-line bg-surface p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand">Posted work on PROOF</p>
            <h1 className="mt-2 text-2xl font-bold text-ink">{task.title}</h1>
          </div>
          <div className="rounded-xl bg-gold/10 px-4 py-2 text-xl font-black text-gold">
            {Number(task.budgetNim).toFixed(1)} NIM
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold">
          <span className={`rounded-full px-2.5 py-1 ${task.status === 'open' ? 'bg-ok-soft text-ok' : 'bg-elevated text-muted'}`}>
            {statusLabel}
          </span>
          {task.skillName && (
            <span className="rounded-full bg-brand-soft px-2.5 py-1 text-brand">
              {task.skillName}{task.minProof?.min ? ` · ${task.minProof.min}+ required` : ''}
            </span>
          )}
          {postedLabel && <span className="text-muted">Posted {postedLabel}</span>}
        </div>

        <p className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-ink-soft">{task.description}</p>

        {task.tags?.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {task.tags.map((tag) => (
              <span key={tag} className="rounded-full border border-line bg-elevated px-2.5 py-1 text-xs text-muted">#{tag}</span>
            ))}
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-sm">
          <span className="text-muted">
            {task.client ? (
              <><span className="mr-1">{task.client.avatar || '👤'}</span>Posted by <strong className="text-ink">{task.client.username}</strong></>
            ) : 'Posted on PROOF'}
          </span>
          <span className="text-muted">{task.applicants} applicant{task.applicants === 1 ? '' : 's'}</span>
        </div>
      </section>

      <section className="rounded-2xl border border-line bg-surface p-5 text-center shadow-sm">
        <h2 className="text-lg font-bold text-ink">Have the proof to take this on?</h2>
        <p className="mt-1 text-sm text-muted">
          Build a verified skill score and apply for paid work on PROOF.
        </p>
        <Link
          to="/work"
          className="mt-4 inline-flex rounded-xl bg-brand px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-brand-deep"
        >
          Open Work on PROOF
        </Link>
      </section>
    </PublicShell>
  );
}

interface SharedProofResponse {
  proof: {
    publicId: string;
    username?: string;
    avatar?: string;
    skillName: string;
    skillSlug: string;
    score: number;
    passed: boolean;
    challengeTitle: string;
    kind?: string;
    tier: string | null;
    verified: boolean;
    proofsCompleted: number;
    reputation?: number;
    completedAt: number | string;
  };
}

export function PublicProofPage() {
  const { publicId = '' } = useParams<{ publicId: string }>();
  const [data, setData] = useState<SharedProofResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setError(null);
    api.get<SharedProofResponse>(`/api/share/proof/${encodeURIComponent(publicId)}`)
      .then((response) => { if (!cancelled) setData(response); })
      .catch((err: any) => { if (!cancelled) setError(err?.message || 'Proof not found.'); });
    return () => { cancelled = true; };
  }, [publicId]);

  if (error) return <PublicShell><ErrorCard message={error} /></PublicShell>;
  if (!data) return <PublicShell><LoadingCard label="Loading proof..." /></PublicShell>;

  const { proof } = data;
  const completedLabel = Number.isFinite(new Date(proof.completedAt).getTime())
    ? new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(proof.completedAt))
    : '';

  return (
    <PublicShell>
      <section
        className="rounded-2xl p-6 text-center text-white shadow-lg"
        style={{ background: 'radial-gradient(120% 120% at 100% 0%, rgba(233,178,19,.2), transparent 45%), linear-gradient(160deg, #1F2348, #2A2E66 55%, #5F4B8B)' }}
      >
        <span className="inline-flex items-center gap-2 rounded-full bg-brand px-3 py-1 text-xs font-black tracking-[0.14em]">
          ✓ PROOF VERIFIED
        </span>
        <h1 className="mt-4 text-2xl font-bold">{proof.avatar || '👤'} {proof.username || 'Proofer'}</h1>
        <p className="mt-1 text-sm font-semibold text-white/80">
          {proof.skillName}{proof.tier ? ` · ${proof.tier}` : ''}
        </p>
        <div className="mt-5 text-6xl font-black text-gold">{Math.round(proof.score)}</div>
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-white/60">/ 100 · PROOF score</p>
        <p className="mx-auto mt-4 max-w-md text-sm text-white/80">
          Proved by completing: <strong>{proof.challengeTitle}</strong>
        </p>
        {completedLabel && <p className="mt-2 text-xs text-white/60">Verified {completedLabel}</p>}
      </section>

      <section className="rounded-2xl border border-line bg-surface p-5 text-center shadow-sm">
        <h2 className="text-lg font-bold text-ink">Don't just say you can. Prove it.</h2>
        <p className="mt-1 text-sm text-muted">Learn a skill, pass real proof checkpoints, and earn NIM on PROOF.</p>
        <Link
          to="/"
          className="mt-4 inline-flex rounded-xl bg-brand px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-brand-deep"
        >
          Start your proof
        </Link>
      </section>
    </PublicShell>
  );
}
