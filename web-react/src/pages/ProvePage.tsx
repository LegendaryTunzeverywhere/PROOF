import { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { PanelHeader } from '../components/PanelHeader';
import { Reveal } from '../components/Reveal';
import { DailyChallenge } from '../components/DailyChallenge';
import { TrendingProofs } from '../components/TrendingProofs';
import { ArrowRightIcon, CheckIcon, ProveIcon, TrophyIcon } from '../components/Icons';
import { ChessProofBoard, type ChessProofPayload } from '../components/chess/ChessProofBoard';
import { CodeEditor } from '../components/CodeEditor';
import { TypeOnlyInput } from '../components/TypeOnlyInput';
import { LanguageSpeechPractice } from '../components/LanguageSpeechPractice';
import { ShareButton } from '../components/ShareButton';
import { proofShareUrl } from '../lib/share';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { getPageCopy } from '../i18n/pageCopy';
import { pathsService } from '../services/paths.service';
import { challengesService } from '../services/challenges.service';
import type { LearningPath, SponsoredChallenge, Challenge, Attempt } from '../types/api';

export function ProvePage() {
  const params = useParams<{ id?: string }>();
  const [searchParams] = useSearchParams();
  const { id: challengeId } = params;
  const returnPathId = searchParams.get('fromPath');
  
  // If there's a challengeId in the URL, show challenge detail
  if (challengeId) {
    return <ChallengeDetailView challengeId={challengeId} returnPathId={returnPathId} />;
  }
  
  // Otherwise show the main prove hub
  return <ProveHubView />;
}

export default ProvePage;

function ChallengeDetailView({ challengeId, returnPathId }: { challengeId: string; returnPathId: string | null }) {
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Attempt | null>(null);
  const [code, setCode] = useState('');
  const [speechTranscript, setSpeechTranscript] = useState('');
  const proofStartedAt = useRef(Date.now());
  const typingEffort = useRef(0);
  const pasteAttempts = useRef(0);
  const [chessPayload, setChessPayload] = useState<ChessProofPayload>({ positions: [] });
  const { refreshUser } = useAuth();
  const returnHref = returnPathId ? `/learn/path/${returnPathId}` : '/prove';
  const returnLabel = returnPathId ? 'Back to Learning Path' : 'Back to Challenges';
  const isCodeProof = challenge?.type === 'html' || challenge?.type === 'js-static';
  const isChessProof = challenge?.type === 'chess';
  const isSpeechProof = challenge?.type === 'speech';
  const responseLabel = isChessProof ? 'Chess proof board' : isSpeechProof ? 'Listen and speak proof' : isCodeProof ? 'Your solution' : 'Your response';
  const requirements = Array.isArray(challenge?.requirements)
    ? challenge.requirements
    : String(challenge?.requirements || '').split(/\r?\n|\s*â€¢\s*/).map((item) => item.trim()).filter(Boolean);
  const onChessChange = useCallback((payload: ChessProofPayload) => setChessPayload(payload), []);

  const handleProofTextChange = (value: string) => {
    typingEffort.current += Math.max(1, Math.abs(value.length - code.length));
    setCode(value);
  };

  const resetTypingTelemetry = () => {
    proofStartedAt.current = Date.now();
    typingEffort.current = 0;
    pasteAttempts.current = 0;
  };

  useEffect(() => {
    loadChallenge();
  }, [challengeId]);

  const loadChallenge = async () => {
    try {
      setLoading(true);
      setError(null);
      
      // Handle "daily" as a special case
      if (challengeId === 'daily') {
        const dailyRes = await challengesService.getTodayDaily();
        setChallenge(dailyRes.challenge);
        if (dailyRes.passed && dailyRes.passedAttempt) {
          setResult({ ...dailyRes.passedAttempt, feedback: dailyRes.passedAttempt.feedback || '' });
          setAttemptId(dailyRes.passedAttempt.id);
        } else {
          setResult(null);
          setAttemptId(dailyRes.openAttemptId || null);
        }
      } else {
        const res = await challengesService.getChallenge(challengeId);
        setChallenge(res.challenge);
        if (res.passed && res.passedAttempt) {
          setResult({ ...res.passedAttempt, feedback: res.passedAttempt.feedback || '' });
          setAttemptId(res.passedAttempt.id);
        } else {
          setResult(null);
          setAttemptId(res.openAttemptId || null);
        }
      }
    } catch (err: any) {
      console.error('Failed to load challenge:', err);
      setError(err.message || 'Failed to load challenge');
    } finally {
      setLoading(false);
    }
  };

  const handleStartAttempt = async () => {
    if (!challenge) {
      console.error('Cannot start attempt: challenge is null');
      setError('Challenge not loaded. Please refresh the page.');
      return;
    }
    
    if (!challenge.id) {
      console.error('Cannot start attempt: challenge.id is undefined', challenge);
      setError('Invalid challenge data. Please try another challenge.');
      return;
    }
    
    try {
      setError(null);
      resetTypingTelemetry();
      const res = await challengesService.startAttempt(challenge.id);
      setAttemptId(res.attemptId);
    } catch (err: any) {
      console.error('Failed to start attempt:', err);
      if (err?.code === 'ALREADY_PASSED') {
        // Passed proofs are locked forever — reload to show the final result.
        await loadChallenge();
        return;
      }
      setError(err.message || 'Failed to start attempt');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!attemptId || (isChessProof ? !chessPayload.positions.length : isSpeechProof ? !speechTranscript.trim() : !code.trim())) {
      setError(isChessProof ? 'Make at least one legal move on the board before submitting.' : isSpeechProof ? 'Say the target phrase before submitting.' : `Write your ${isCodeProof ? 'solution' : 'response'} before submitting`);
      return;
    }

    try {
      setSubmitting(true);
      setError(null);
      
      const payload: Record<string, unknown> = isChessProof ? chessPayload : isSpeechProof ? { transcript: speechTranscript } : isCodeProof ? { code } : { text: code };

      if (!isChessProof && !isSpeechProof) {
        payload.meta = {
          effort: typingEffort.current,
          pastes: pasteAttempts.current,
          ms: Date.now() - proofStartedAt.current,
        };
      }
      
      // Add other fields based on challenge type
      if (challenge?.submissionFields?.includes('explanation')) {
        payload.explanation = 'Solution explanation'; // Could add another textarea
      }
      if (!isSpeechProof && challenge?.submissionFields?.includes('text')) {
        payload.text = code;
      }
      
      const res = await challengesService.submitAttempt(attemptId, payload) as any;
      const evaluation = res.evaluation || null;
      const feedback = evaluation?.feedback || [
        evaluation?.strengths?.length ? `Strengths: ${evaluation.strengths.join(' · ')}` : '',
        evaluation?.improvements?.length ? `To improve: ${evaluation.improvements.join(' · ')}` : '',
        evaluation?.nextStep ? `Next step: ${evaluation.nextStep}` : '',
      ].filter(Boolean).join('\n\n');
      setResult({ ...res.attempt, feedback, reward: res.reward, skill: res.skill ?? null });
      await refreshUser();
    } catch (err: any) {
      console.error('Failed to submit attempt:', err);
      setError(err.message || 'Failed to submit solution');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand border-t-transparent" />
      </div>
    );
  }

  if (!challenge) {
    return (
      <div className="rounded-2xl border border-bad bg-bad-soft p-8 text-center">
        <p className="font-semibold text-bad">Challenge not found</p>
        {error && <p className="mt-2 text-sm text-bad">{error}</p>}
        <Link
          to={returnHref}
          className="mt-4 inline-block rounded-lg bg-bad px-4 py-2 text-sm font-semibold text-white"
        >
          Back to Challenges
        </Link>
      </div>
    );
  }

  // Show result if submission was successful
  if (result) {
    const passed = result.status === 'passed';
    const score = Math.max(0, Math.min(100, Math.round(Number(result.score) || 0)));
    const skillName = (result.skill?.slug || challenge.skillSlug || '').replace(/-/g, ' ');
    const skillTier = result.skill?.tier || '';
    const rewardNim = Number(result.reward?.amountNim ?? 0);
    const rewardGranted = passed && Boolean(result.reward?.granted);
    const xpEarned = passed ? Number(challenge.xp || 0) : 0;
    const shareText = passed
      ? `I proved I can ${challenge.title} on PROOF${score ? ` with a ${score}% score` : ''}${rewardGranted ? ` and earned ${rewardNim} NIM` : ''}${challenge.xp ? ` (+${challenge.xp} XP)` : ''}.`
      : `I took on ${challenge.title} on PROOF and scored ${score}%. Back to practice.`;
    const retry = () => {
      setResult(null);
      setCode('');
      setSpeechTranscript('');
      resetTypingTelemetry();
      setChessPayload({ positions: [] });
      handleStartAttempt();
    };

    return (
      <div className="mx-auto w-full max-w-4xl space-y-4">
        <div className="flex items-center justify-between gap-3">
          <BackButton to={returnHref} label={returnLabel} />
          {passed && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-ok/25 bg-ok-soft px-3 py-1.5 text-xs font-bold text-ok">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5" aria-hidden="true">
                <rect x="5" y="11" width="14" height="10" rx="2" />
                <path d="M8 11V7a4 4 0 0 1 8 0v4" />
              </svg>
              Locked result
            </span>
          )}
        </div>

        {passed ? (
          <motion.section
            initial={{ opacity: 0, y: 18, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: 'spring', stiffness: 260, damping: 26, mass: 0.9 }}
            className="overflow-hidden rounded-3xl border border-brand/25 bg-surface shadow-xl"
          >
            <div
              className="relative overflow-hidden px-6 py-8 sm:px-10 sm:py-10"
              style={{
                background: 'radial-gradient(120% 140% at 100% 0%, rgba(233,170,25,.34), transparent 46%), radial-gradient(95% 120% at 0% 100%, rgba(35,173,153,.38), transparent 55%), linear-gradient(140deg, #121538 0%, #1F2763 52%, #113f39 130%)',
              }}
            >
              <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-gold/20 blur-3xl" aria-hidden="true" />
              <div className="pointer-events-none absolute -bottom-24 -left-10 h-56 w-56 rounded-full bg-brand/25 blur-3xl" aria-hidden="true" />

              <div className="relative flex flex-col items-center gap-7 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:items-center sm:gap-5 sm:text-left">
                  <motion.div
                    initial={{ scale: 0.45, rotate: -14, opacity: 0 }}
                    animate={{ scale: 1, rotate: 0, opacity: 1 }}
                    transition={{ type: 'spring', stiffness: 300, damping: 18, delay: 0.1 }}
                    className="grid h-20 w-20 shrink-0 place-items-center rounded-[1.75rem] bg-white/10 shadow-inner ring-1 ring-white/25 backdrop-blur"
                  >
                    <span className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-[#2BC4AE] to-[#147568] shadow-lg">
                      <CheckIcon className="h-8 w-8 text-white" />
                    </span>
                  </motion.div>
                  <div>
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[10px] font-black uppercase tracking-[0.18em] text-white/85 ring-1 ring-white/15">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#5eead4]" aria-hidden="true" />
                      Verified proof
                    </div>
                    <h1 className="mt-2.5 text-3xl font-black tracking-tight text-white sm:text-4xl">
                      Proof Passed!
                    </h1>
                    <p className="mt-1.5 max-w-lg text-sm font-medium leading-relaxed text-white/80 sm:text-[15px]">
                      {challenge.title}
                    </p>
                  </div>
                </div>

                <motion.div
                  initial={{ scale: 0.7, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 260, damping: 20, delay: 0.16 }}
                  className="relative grid h-32 w-32 shrink-0 place-items-center rounded-full"
                  style={{ background: `conic-gradient(#F0C43A ${score * 3.6}deg, rgba(255,255,255,.14) 0deg)` }}
                >
                  <div className="grid h-[112px] w-[112px] place-items-center rounded-full bg-[#1B2159] shadow-inner ring-1 ring-white/10">
                    <div className="text-center">
                      <div className="text-4xl font-black leading-none text-white"><AnimatedScore value={score} /></div>
                      <div className="mt-1.5 text-[9px] font-bold uppercase tracking-[0.18em] text-white/55">score / 100</div>
                    </div>
                  </div>
                </motion.div>
              </div>

              <div className="relative mt-7 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-black/30 px-3 py-1.5 text-xs font-semibold text-white/90 ring-1 ring-white/15">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5" aria-hidden="true">
                    <rect x="5" y="11" width="14" height="10" rx="2" />
                    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                  </svg>
                  Locked forever — this proof cannot be retaken
                </span>
                {skillTier && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold text-white/90 ring-1 ring-white/15">
                    🏆 {skillTier} tier
                  </span>
                )}
              </div>
            </div>

            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.32, delay: 0.2, ease: 'easeOut' }}
              className="grid gap-3 bg-surface p-4 sm:grid-cols-3 sm:p-5"
            >
              <div className="rounded-2xl border border-line bg-elevated/60 p-4">
                <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
                  <span className="grid h-6 w-6 place-items-center rounded-lg bg-brand-soft text-brand" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5">
                      <path d="M12 3 4 7v5c0 4.5 3.4 8.7 8 9.8 4.6-1.1 8-5.3 8-9.8V7l-8-4Z" />
                      <path d="m9 12 2 2 4-4" />
                    </svg>
                  </span>
                  Skill
                </div>
                <div className="mt-2.5 text-lg font-bold capitalize text-ink">{skillName || 'Daily challenge'}</div>
                <div className="mt-1 text-xs text-muted">
                  {result.skill?.verified ? `Verified${skillTier ? ` · ${skillTier}` : ''}` : skillTier || 'Proof recorded'}
                </div>
              </div>

              <div className="rounded-2xl border border-line bg-elevated/60 p-4">
                <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
                  <span className="grid h-6 w-6 place-items-center rounded-lg bg-gold-soft text-gold" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5">
                      <circle cx="12" cy="12" r="9" />
                      <path d="M12 7v10M9.5 9.5h4a1.8 1.8 0 0 1 0 3.6h-3a1.8 1.8 0 0 0 0 3.6h4" />
                    </svg>
                  </span>
                  Reward
                </div>
                <div className={`mt-2.5 text-lg font-bold ${rewardGranted ? 'text-gold' : 'text-muted'}`}>
                  {rewardGranted ? `+${rewardNim.toFixed(1)} NIM` : 'No NIM reward'}
                </div>
                <div className="mt-1 text-xs text-muted">
                  {rewardGranted ? 'Added to your balance' : 'This challenge has no NIM pool'}
                </div>
              </div>

              <div className="rounded-2xl border border-line bg-elevated/60 p-4">
                <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
                  <span className="grid h-6 w-6 place-items-center rounded-lg bg-brand-soft text-brand" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5">
                      <path d="m13 2-8 12h6l-1 8 8-12h-6l1-8Z" />
                    </svg>
                  </span>
                  XP earned
                </div>
                <div className="mt-2.5 text-lg font-bold text-brand">{xpEarned ? `+${xpEarned} XP` : '—'}</div>
                <div className="mt-1 text-xs text-muted">Locked in for this proof</div>
              </div>
            </motion.div>
            </motion.section>
          ) : (
          <section className="overflow-hidden rounded-3xl border border-warn/35 bg-surface shadow-lg">
            <div className="border-b border-warn/20 bg-warn-soft/60 px-6 py-7 sm:px-8">
              <div className="flex flex-col items-center gap-5 text-center sm:flex-row sm:justify-between sm:text-left">
                <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-center sm:gap-4">
                  <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-warn/15 text-warn">
                    <ProveIcon className="h-7 w-7" />
                  </div>
                  <div>
                    <h1 className="text-2xl font-black text-ink sm:text-3xl">Keep Trying!</h1>
                    <p className="mt-1 max-w-lg text-sm text-muted">{challenge.title}</p>
                  </div>
                </div>
                <div className="rounded-2xl border border-warn/30 bg-surface px-5 py-3 text-center">
                  <div className="text-3xl font-black text-warn">{score}%</div>
                  <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted">attempt score</div>
                </div>
              </div>
              <div className="mt-5 rounded-xl border border-warn/25 bg-surface/80 px-4 py-3 text-sm text-muted">
                No reward, XP, or skill score was issued for this attempt. Review the feedback below, then retake it when you're ready.
              </div>
            </div>
          </section>
        )}

        {result.feedback && (
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.32, delay: 0.26, ease: 'easeOut' }}
            className="rounded-2xl border border-line bg-surface p-5 shadow-sm sm:p-6"
          >
            <div className="flex items-center gap-2.5">
              <span className={`grid h-8 w-8 place-items-center rounded-xl ${passed ? 'bg-brand-soft text-brand' : 'bg-warn-soft text-warn'}`} aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
                  <path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10Z" />
                  <path d="M8 9h8M8 13h5" />
                </svg>
              </span>
              <h2 className="text-lg font-extrabold tracking-tight text-ink">Evaluator feedback</h2>
            </div>
            <p className="mt-3 whitespace-pre-wrap text-[15px] leading-7 text-ink-soft">{result.feedback}</p>
          </motion.section>
        )}

        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, delay: 0.32, ease: 'easeOut' }}
          className="rounded-2xl border border-line bg-surface p-5 shadow-sm"
        >
          {passed ? (
            <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-start gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
                    <rect x="5" y="11" width="14" height="10" rx="2" />
                    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                  </svg>
                </span>
                <div>
                  <h2 className="text-lg font-extrabold tracking-tight text-ink">This result is final</h2>
                  <p className="mt-1 max-w-xl text-sm leading-relaxed text-muted">
                    Passed proofs are locked forever and cannot be retaken. Share your achievement or keep moving on your path.
                  </p>
                </div>
              </div>
              <div className="flex w-full flex-col-reverse gap-2.5 sm:w-auto sm:flex-row sm:items-center">
                <ShareButton
                  url={proofShareUrl(result.proof?.publicId)}
                  title={`I proved ${challenge.title} on PROOF`}
                  text={shareText}
                  label="Share"
                  className="w-full sm:w-auto [&>button]:h-12 [&>button]:w-full [&>button]:rounded-xl [&>button]:px-5 [&>button]:text-sm"
                />
                <Link
                  to={returnHref}
                  className="inline-flex h-12 w-full items-center justify-center rounded-xl bg-brand px-6 text-sm font-bold tracking-tight text-white shadow-[0_10px_24px_-14px_rgba(35,173,153,.9)] transition-all hover:-translate-y-[1px] hover:bg-brand-deep sm:w-auto"
                >
                  {returnLabel}
                </Link>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-bold text-ink">Ready for another attempt?</h2>
                <p className="mt-0.5 text-sm text-muted">Use the feedback above, improve your answer, and resubmit.</p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  onClick={retry}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-brand-deep"
                >
                  Try Again <ArrowRightIcon className="h-4 w-4" />
                </button>
                <Link
                  to={returnHref}
                  className="inline-flex items-center justify-center rounded-lg border border-line bg-surface px-5 py-3 text-sm font-semibold text-ink transition-colors hover:bg-elevated"
                >
                  {returnLabel}
                </Link>
              </div>
            </div>
          )}
        </motion.section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <BackButton to={returnHref} label={returnLabel} />
      </div>

      <Reveal className="reveal-in">
        <div className="rounded-2xl border border-line bg-surface p-6 shadow-sm">
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1">
              <h1 className="text-2xl font-bold text-ink">{challenge.title}</h1>
              {challenge.brief && (
                <p className="mt-2 text-base text-muted">{challenge.brief}</p>
              )}
              
              <div className="mt-4 flex flex-wrap items-center gap-3">
                {challenge.timeMin && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-elevated px-3 py-1 text-sm text-muted">
                    ⏱ ~{challenge.timeMin} min
                  </span>
                )}
                {challenge.skillSlug && (
                  <span className="inline-flex items-center rounded-full border border-brand/20 bg-brand-soft px-3 py-1 text-sm font-medium text-brand">
                    {challenge.skillSlug}
                  </span>
                )}
              </div>
            </div>

            {challenge.rewardNim !== undefined && challenge.rewardNim > 0 && (
              <div className="rounded-xl bg-gold/10 px-4 py-2 text-center">
                <div className="text-2xl font-bold text-gold">{challenge.rewardNim}</div>
                <div className="text-xs text-muted">NIM</div>
              </div>
            )}
          </div>
        </div>
      </Reveal>

      {requirements.length > 0 && (
        <Reveal delay={0.05}>
          <div className="rounded-2xl border border-line bg-surface p-6 shadow-sm">
            <h2 className="text-lg font-bold text-ink">What to demonstrate</h2>
            <ul className="mt-4 grid gap-2 sm:grid-cols-2">
              {requirements.map((requirement, index) => (
                <li key={`${requirement}-${index}`} className="flex items-start gap-2 rounded-lg bg-elevated px-3 py-2.5 text-sm leading-relaxed text-ink">
                  <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                  <span>{requirement}</span>
                </li>
              ))}
            </ul>
          </div>
        </Reveal>
      )}

      {!attemptId ? (
        <Reveal delay={0.1}>
          <div className="rounded-2xl border border-line bg-surface p-6 text-center shadow-sm">
            {error ? (
              <>
                <div className="mb-4 rounded-lg bg-bad-soft p-4 text-bad">
                  {error}
                </div>
                <div className="flex gap-3 justify-center">
                  <Link
                    to={returnHref}
                    className="rounded-lg border border-line bg-surface px-6 py-2 font-semibold text-ink hover:bg-elevated"
                  >
                    {returnLabel}
                  </Link>
                  <button
                    onClick={() => {
                      setError(null);
                      loadChallenge();
                    }}
                    className="rounded-lg bg-brand px-6 py-2 font-semibold text-white hover:bg-brand-deep"
                  >
                    Try Again
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="mx-auto max-w-md text-sm leading-relaxed text-muted">Start when you are ready. Your work is evaluated against the requirements above and rewards are issued only after a passing proof.</p>
                <button
                  onClick={handleStartAttempt}
                  disabled={!challenge || !challenge.id}
                  className="mt-5 inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-ink px-6 text-sm font-bold text-surface shadow-[0_10px_22px_-14px_rgba(3,2,2,.65)] transition-all hover:-translate-y-0.5 hover:bg-brand active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Begin proof <ArrowRightIcon className="h-4 w-4" />
                </button>
              </>
            )}
          </div>
        </Reveal>
      ) : (
        <Reveal delay={0.1}>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="rounded-2xl border border-line bg-surface p-6 shadow-sm">
              <h2 className="text-lg font-bold text-ink">{responseLabel}</h2>
              <p className="mt-1 text-sm text-muted">
                {isChessProof
                  ? 'Use the FEN board to make a real legal line. The AI coach evaluates the board after every move.'
                  : isSpeechProof
                  ? 'Listen to the model phrase, say it aloud, and submit the transcript for server-side pronunciation practice.'
                  : isCodeProof
                  ? 'Write your work directly here. Your proof is evaluated against the task requirements.'
                  : 'Write a complete response that addresses each requirement above.'}
              </p>
              {isChessProof ? (
                <ChessProofBoard challenge={challenge} disabled={submitting} onChange={onChessChange} />
              ) : (
                isSpeechProof ? (
                  <LanguageSpeechPractice
                    target={challenge.speech?.target || ''}
                    language={challenge.speech?.language || 'en'}
                    value={speechTranscript}
                    onChange={setSpeechTranscript}
                    disabled={submitting}
                    compact
                  />
                ) : isCodeProof ? (
                  <CodeEditor
                    value={code}
                    onChange={handleProofTextChange}
                    onPasteAttempt={() => { pasteAttempts.current += 1; }}
                    placeholder="Write your code here..."
                    disabled={submitting}
                    className="mt-4"
                  />
                ) : (
                  <TypeOnlyInput
                    value={code}
                    onChange={handleProofTextChange}
                    onPasteAttempt={() => { pasteAttempts.current += 1; }}
                    type="textarea"
                    placeholder="Write your proof response here..."
                    rows={8}
                    disabled={submitting}
                    className="mt-4"
                  />
                )
              )}
              
              {error && (
                <div className="mt-4 rounded-lg bg-bad-soft p-3 text-sm text-bad">
                  {error}
                </div>
              )}

              <div className="mt-4 flex gap-3">
                <button
                  type="submit"
                  disabled={submitting || (isChessProof ? !chessPayload.positions.length : isSpeechProof ? !speechTranscript.trim() : !code.trim())}
                  className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-ink px-6 text-sm font-bold text-surface shadow-[0_10px_22px_-14px_rgba(3,2,2,.65)] transition-all hover:-translate-y-0.5 hover:bg-brand active:translate-y-0 disabled:opacity-60 disabled:hover:translate-y-0"
                >
                  {submitting ? (
                    <>
                      <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent mr-2" />
                      Submitting...
                    </>
                  ) : (
                    <>{isChessProof ? 'Submit board proof' : 'Submit proof'} <ArrowRightIcon className="h-4 w-4" /></>
                  )}
                </button>
              </div>
            </div>
          </form>
        </Reveal>
      )}
    </div>
  );
}

function ProveHubView() {
  const { user, loading: authLoading } = useAuth();
  const { language, t } = useLanguage();
  const copy = getPageCopy(language).prove;
  const [paths, setPaths] = useState<LearningPath[]>([]);
  const [sponsoredChallenges, setSponsoredChallenges] = useState<SponsoredChallenge[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setLoading(false);
      return;
    }
    
    loadProveData();
  }, [user?.id, authLoading]);

  const loadProveData = async () => {
    try {
      setLoading(true);
      setError(null);
      const [pathsRes, sponsoredRes] = await Promise.all([
        pathsService.getPaths(),
        challengesService.getSponsoredChallenges().catch(() => ({ sponsored: [] })),
      ]);
      
      setPaths(pathsRes.paths);
      setSponsoredChallenges(sponsoredRes.sponsored);
    } catch (err: any) {
      console.error('Failed to load prove data:', err);
      setError(err.message || 'Failed to load challenges');
    } finally {
      setLoading(false);
    }
  };

  if (authLoading || loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand border-t-transparent" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="rounded-2xl border border-line bg-surface p-8 text-center">
        <p className="text-muted">{copy.login}</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-bad bg-bad-soft p-8 text-center">
        <p className="font-semibold text-bad">{copy.failed}</p>
        <p className="mt-2 text-sm text-bad">{error}</p>
        <button
          onClick={loadProveData}
          className="mt-4 rounded-lg bg-bad px-4 py-2 text-sm font-semibold text-white"
        >
          {t.common.retry}
        </button>
      </div>
    );
  }

  const formatNim = (amount: number) => amount.toFixed(1);

  // Mock proof checkpoints from learning paths
  const proofCheckpoints = paths.flatMap((path) =>
    path.days.flatMap((day) =>
      day.items
        .filter((item) => item.kind !== 'study')
        .map((item) => ({
          ...item,
          dayIndex: day.index,
          skillEmoji: path.skillEmoji,
          pathId: path.id,
        }))
    )
  );

  const hasCheckpoints = proofCheckpoints.length > 0;

  return (
    <div className="space-y-6">
      <Reveal className="reveal-in">
        <div>
          <h1 className="text-3xl font-bold text-ink">{copy.title}</h1>
          <p className="mt-2 text-base text-muted">
            {copy.subtitle}
          </p>
        </div>
      </Reveal>

      {/* Daily Proof - Prominent */}
      <Reveal delay={0.05} className="reveal-in">
        <DailyChallenge />
      </Reveal>

      {/* Your Proof Checkpoints */}
      {hasCheckpoints && (
        <Reveal delay={0.1} className="reveal-in">
          <div className="space-y-4">
            <PanelHeader 
              title={copy.checkpoints}
            />

            <div className="space-y-3">
              {proofCheckpoints.map((checkpoint, index) => {
                const attempt = checkpoint.attempt as { status: string; score: number } | null;
                const hasAttempt = attempt !== null && attempt !== undefined;
                const isPassed = hasAttempt && attempt.status === 'passed';
                const isFailed = hasAttempt && attempt.status !== 'passed';
                
                return (
                  <div
                    key={`${checkpoint.pathId}-${checkpoint.topic}-${index}`}
                    className="rounded-2xl border border-line bg-surface p-4 shadow-sm transition-all hover:border-brand hover:shadow-md"
                  >
                    <div className="flex items-start gap-4">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-xl">
                        {checkpoint.kind === 'final' ? <TrophyIcon className="h-5 w-5 text-gold" /> : <ProveIcon className="h-5 w-5 text-brand" />}
                      </div>

                      <div className="flex-1">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex-1">
                            <h3 className="text-base font-semibold text-ink">{checkpoint.title}</h3>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
                              <span className="flex items-center gap-1">
                                {checkpoint.skillEmoji} Day {checkpoint.dayIndex}
                              </span>
                              <span>·</span>
                              <span>CHECKPOINT</span>
                              {checkpoint.estMin && (
                                <>
                                  <span>·</span>
                                  <span>~{checkpoint.estMin} min</span>
                                </>
                              )}
                              {checkpoint.rewardNim && (
                                <>
                                  <span>·</span>
                                  <span className="font-semibold text-gold">
                                    {formatNim(checkpoint.rewardNim)} NIM
                                  </span>
                                </>
                              )}
                            </div>
                          </div>

                          {attempt && (
                            <span
                              className={`rounded-full px-3 py-1 text-xs font-bold ${
                                isPassed
                                  ? 'bg-ok-soft text-ok'
                                  : 'bg-bad-soft text-bad'
                              }`}
                            >
                            {isPassed ? copy.passed : copy.scored} {attempt.score}
                            </span>
                          )}
                        </div>

                        <div className="mt-4">
                          {checkpoint.challengeId ? (
                            <Link
                              to={`/prove/challenge/${checkpoint.challengeId}`}
                              className={`inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-bold transition-all ${
                                isPassed
                                  ? 'bg-surface-2 text-muted hover:bg-elevated'
                                  : 'bg-ink text-surface shadow-[0_8px_18px_-12px_rgba(3,2,2,.62)] hover:-translate-y-0.5 hover:bg-brand active:translate-y-0'
                              }`}
                            >
                              {isPassed ? copy.review : isFailed ? copy.tryAgain : copy.begin}
                              {!isPassed && <ArrowRightIcon className="h-4 w-4" />}
                            </Link>
                          ) : (
                            <span className="inline-flex h-10 items-center rounded-lg bg-elevated px-4 text-sm font-medium text-muted">{copy.preparing}</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </Reveal>
      )}

      {/* Empty State for Checkpoints */}
      {!hasCheckpoints && (
        <Reveal delay={0.1} className="reveal-in">
          <div className="rounded-2xl border border-line bg-surface p-8 text-center shadow-sm">
            <ProveIcon className="mx-auto mb-3 h-10 w-10 text-brand" />
            <h3 className="text-lg font-semibold text-ink">{copy.emptyTitle}</h3>
            <p className="mt-2 text-sm text-muted">
              {copy.emptyBody}
            </p>
            <Link
              to="/learn"
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-brand px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-deep"
            >
              {copy.browse}
            </Link>
          </div>
        </Reveal>
      )}

      {/* Sponsored Challenges */}
      <Reveal delay={0.15} className="reveal-in">
        <div className="space-y-4">
          <PanelHeader 
            title={copy.sponsored}
            action={copy.viewAll}
          />

          {sponsoredChallenges.length > 0 ? (
            <div className="space-y-3">
              {sponsoredChallenges.map((challenge) => (
                <div
                  key={challenge.id}
                  className="rounded-2xl border border-line bg-surface p-5 shadow-sm transition-all hover:border-gold hover:shadow-md"
                >
                  <div className="flex items-start gap-4">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gold/10 text-2xl">
                      {challenge.emoji}
                    </div>

                    <div className="flex-1">
                      <h3 className="text-base font-bold text-ink">{challenge.title}</h3>
                      <div className="mt-1 text-sm text-muted">by {challenge.sponsor}</div>

                      <div className="mt-3 grid grid-cols-3 gap-3">
                        <div className="rounded-lg bg-surface-2 p-2.5 text-center">
                          <div className="text-lg font-bold text-gold">{formatNim(challenge.poolNim)}</div>
                          <div className="text-xs text-muted">Total Pool</div>
                        </div>
                        <div className="rounded-lg bg-surface-2 p-2.5 text-center">
                          <div className="text-lg font-bold text-ink">{formatNim(challenge.topNim)}</div>
                          <div className="text-xs text-muted">Top Prize</div>
                        </div>
                        <div className="rounded-lg bg-surface-2 p-2.5 text-center">
                          <div className="text-lg font-bold text-brand">{challenge.participants}</div>
                          <div className="text-xs text-muted">Competing</div>
                        </div>
                      </div>

                      <p className="mt-3 text-sm text-muted">{challenge.description}</p>

                      <div className="mt-4 flex items-center justify-between gap-3">
                        <span className="text-sm text-muted">
                          {challenge.endsInDays} days remaining
                        </span>
                        <button
                          type="button"
                          onClick={async () => { await challengesService.joinSponsoredChallenge(challenge.id); loadProveData(); }}
                          disabled={challenge.joined}
                          className="rounded-lg bg-gold px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-gold/90"
                        >
                          {challenge.joined ? 'Joined' : 'Join Challenge'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-line bg-surface p-6 text-center shadow-sm">
              <p className="text-sm text-muted">No sponsored challenges available right now</p>
            </div>
          )}
        </div>
      </Reveal>

      {/* Trending Proofs */}
      <Reveal delay={0.2} className="reveal-in">
        <TrendingProofs skills={[]} />
      </Reveal>
    </div>
  );
}

function BackButton({ to, label }: { to: string; label: string }) {
  const text = label.replace(/^Back to\s*/i, '');
  return (
    <motion.div whileHover={{ x: -2 }} whileTap={{ scale: 0.97 }} className="inline-flex shrink-0">
      <Link
        to={to}
        className="group inline-flex items-center gap-2.5 rounded-2xl border border-line bg-surface py-1.5 pl-1.5 pr-4 shadow-sm transition-colors hover:border-brand/40 hover:bg-elevated focus:outline-none focus:ring-2 focus:ring-brand/30"
      >
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-elevated text-muted transition-colors group-hover:bg-brand group-hover:text-white">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
            <path d="M19 12H5M12 19l-7-7 7-7" />
          </svg>
        </span>
        <span className="flex flex-col text-left leading-tight">
          <span className="text-[9px] font-bold uppercase tracking-[0.16em] text-muted">Prove</span>
          <span className="text-[13px] font-bold text-ink">{text || 'Back'}</span>
        </span>
      </Link>
    </motion.div>
  );
}

function AnimatedScore({ value }: { value: number }) {
  const reduceMotion = useReducedMotion();
  const [display, setDisplay] = useState(reduceMotion ? value : 0);

  useEffect(() => {
    if (reduceMotion) {
      setDisplay(value);
      return;
    }
    let frame = 0;
    const duration = 800;
    const start = performance.now();
    const tick = (time: number) => {
      const progress = Math.min(1, (time - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(value * eased));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, reduceMotion]);

  return <>{display}</>;
}
