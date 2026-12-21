/**
 * TeachingService — teach-to-earn (spec §15).
 * Only users with a VERIFIED skill (score ≥ 70 on a passed proof) can teach it.
 * Payments run through the RewardService ledger; platform takes 2%.
 *
 * All store access is awaited so the service behaves identically on the
 * embedded JSON store and the async Supabase store used in production.
 * Seeded demo sessions are never listed or bookable.
 */
import { uid, now } from '../util.js';

const MAX_PRICE_NIM = 1000;
const SKILL_SLUG_RE = /^[a-z0-9-]{2,50}$/;

/** Seeded demo content is flagged isDemo; treat sessions whose teacher is a demo account the same way. */
function isDemoTeacher(teacher) {
  return Boolean(teacher && (teacher.isDemo || teacher.walletMode === 'demo'));
}

export class TeachingService {
  constructor(store, config, { users, skills, rewards, notifications }) {
    this.store = store;
    this.config = config;
    this.users = users;
    this.skills = skills;
    this.rewards = rewards;
    this.notify = notifications;
    store.declareUniques('teaching_sessions', []);
    store.declareUniques('bookings', []);
    store.declareUniques('reviews', []);
  }

  async createSession(user, { title, description, durationMin, duration, priceNim, maxStudents, skillSlug } = {}) {
    const cleanTitle = String(title || '').trim();
    const cleanDescription = String(description || '').trim();
    const cleanSkillSlug = String(skillSlug || '').trim();
    const normalizedDurationMin = Number(durationMin ?? duration ?? 0);
    const normalizedPriceNim = Number(priceNim);
    const normalizedMaxStudents = Number(maxStudents ?? 5);

    if (!cleanTitle || !cleanDescription || !cleanSkillSlug)
      throw Object.assign(new Error('Title, description, and a verified skill are required.'), { code: 'BAD_INPUT', status: 400 });
    if (!SKILL_SLUG_RE.test(cleanSkillSlug))
      throw Object.assign(new Error('Invalid skill format.'), { code: 'BAD_INPUT', status: 400 });

    const us = await this.skills.userSkill(user.id, cleanSkillSlug);
    if (!us || !us.verified || us.score < 70)
      throw Object.assign(new Error(`You can teach ${cleanSkillSlug.replace('-', ' ')} once it's verified at 70+. Prove it first — you're ${us ? `at ${us.score}` : 'not started'}.`), { code: 'NOT_VERIFIED', status: 403 });
    if (!Number.isFinite(normalizedPriceNim) || normalizedPriceNim <= 0 || normalizedPriceNim > MAX_PRICE_NIM)
      throw Object.assign(new Error(`Price must be between 0.01 and ${MAX_PRICE_NIM} NIM.`), { code: 'BAD_INPUT', status: 400 });
    if (!Number.isFinite(normalizedDurationMin) || normalizedDurationMin < 10)
      throw Object.assign(new Error('Duration (≥10 min) and a positive price are required.'), { code: 'BAD_INPUT', status: 400 });

    const session = await this.store.insert('teaching_sessions', {
      id: uid('ts'),
      teacherId: user.id, skillSlug: cleanSkillSlug,
      title: cleanTitle.slice(0, 120),
      description: cleanDescription.slice(0, 800),
      durationMin: Math.min(normalizedDurationMin, 240),
      priceLuna: Math.round(normalizedPriceNim * 100000),
      maxStudents: Math.min(Math.max(normalizedMaxStudents || 5, 1), 50),
      bookings: 0, rating: null, ratingCount: 0,
      createdAt: now(),
    });
    await this.store.save();
    return session;
  }

  async view(session) {
    const teacher = await this.users.get(session.teacherId);
    const us = teacher ? await this.skills.userSkill(session.teacherId, session.skillSlug) : null;
    const reviews = await this.store.filter('reviews', (r) => r.sessionId === session.id);
    return {
      id: session.id,
      title: session.title, description: session.description,
      durationMin: session.durationMin,
      priceNim: Math.round(session.priceLuna / 100000 * 100) / 100,
      maxStudents: session.maxStudents, bookings: session.bookings,
      skillSlug: session.skillSlug,
      teacher: teacher ? {
        id: teacher.id, username: teacher.username, avatar: teacher.avatar,
        reputation: teacher.reputation,
        skillScore: us?.score || 0, skillVerified: !!us?.verified,
      } : null,
      rating: session.ratingCount ? Math.round((session.rating / session.ratingCount) * 10) / 10 : null,
      ratingCount: session.ratingCount,
      reviews: reviews.slice(-5),
      soldOut: session.bookings >= session.maxStudents,
    };
  }

  async list({ skillSlug = null } = {}) {
    const [all, teachers] = await Promise.all([
      this.store.all('teaching_sessions'),
      this.store.all('users'),
    ]);
    const teachersById = new Map(teachers.map((teacher) => [teacher.id, teacher]));
    const hideDemo = this.config.env === 'production' || process.env.DB_MODE === 'supabase';
    const candidates = all
      .filter((s) => !s.isDemo && (!skillSlug || s.skillSlug === skillSlug))
      .filter((s) => {
        const teacher = teachersById.get(s.teacherId);
        if (!teacher) return false;
        // In production, legacy seeded sessions taught by demo accounts are hidden.
        return !(hideDemo && isDemoTeacher(teacher));
      })
      .sort((a, b) => (b.rating || 0) - (a.rating || 0) || b.createdAt - a.createdAt);
    return Promise.all(candidates.map((s) => this.view(s)));
  }

  async mine(userId) {
    const filtered = await this.store.filter('teaching_sessions', (s) => s.teacherId === userId);
    return Promise.all(filtered.map((s) => this.view(s)));
  }

  async book(sessionId, user) {
    const s = await this.store.get('teaching_sessions', sessionId);
    if (!s || s.isDemo) throw Object.assign(new Error('Session not found.'), { code: 'NOT_FOUND', status: 404 });
    const teacher = await this.users.get(s.teacherId);
    const hideDemo = this.config.env === 'production' || process.env.DB_MODE === 'supabase';
    if (hideDemo && isDemoTeacher(teacher)) throw Object.assign(new Error('Session not found.'), { code: 'NOT_FOUND', status: 404 });
    if (s.teacherId === user.id) throw Object.assign(new Error('This is your own session.'), { code: 'OWN_SESSION', status: 400 });
    if (s.bookings >= s.maxStudents) throw Object.assign(new Error('This session is fully booked.'), { code: 'SOLD_OUT', status: 409 });
    if (!(s.priceLuna > 0)) throw Object.assign(new Error('Session price is invalid.'), { code: 'BAD_INPUT', status: 400 });
    if (await this.store.find('bookings', (b) => b.sessionId === sessionId && b.userId === user.id))
      throw Object.assign(new Error('You already booked this session.'), { code: 'ALREADY_BOOKED', status: 409 });

    await this.rewards.debit(user.id, s.priceLuna, 'session_payment', `Booked: ${s.title}`, { sessionId });
    await this.rewards.releaseEscrow({
      fromUserId: user.id, toUserId: s.teacherId,
      amountNim: s.priceLuna / 100000, kind: 'session_payment',
      note: `Teaching: ${s.title}`, meta: { sessionId },
    });
    const bookings = (Number(s.bookings) || 0) + 1;
    const updated = await this.store.update('teaching_sessions', sessionId, { bookings });
    await this.store.insert('bookings', { id: uid('bk'), sessionId, userId: user.id, bookedAt: now() });
    await this.notify.push(s.teacherId, {
      type: 'booking', emoji: '🎓', title: `New student: ${user.username}`,
      body: `Booked “${s.title}”.`, href: '#/profile',
    });
    await this.users.checkAchievements(s.teacherId);
    await this.store.save();
    return this.view(updated || { ...s, bookings });
  }

  async review(sessionId, user, { rating, text }) {
    const s = await this.store.get('teaching_sessions', sessionId);
    if (!s || s.isDemo) throw Object.assign(new Error('Session not found.'), { code: 'NOT_FOUND', status: 404 });
    const b = await this.store.find('bookings', (x) => x.sessionId === sessionId && x.userId === user.id);
    if (!b) throw Object.assign(new Error('Book the session before reviewing.'), { code: 'NOT_BOOKED', status: 403 });
    if (await this.store.find('reviews', (r) => r.sessionId === sessionId && r.userId === user.id))
      throw Object.assign(new Error('You already reviewed this session.'), { code: 'ALREADY_REVIEWED', status: 409 });

    const rate = Math.min(Math.max(Math.round(Number(rating) || 0), 1), 5);
    await this.store.insert('reviews', {
      id: uid('rv'), sessionId, userId: user.id,
      revieweeId: s.teacherId, rating: rate, text: String(text || '').slice(0, 400), createdAt: now(),
    });
    const rating_ = (s.rating || 0) + rate;
    const ratingCount = (s.ratingCount || 0) + 1;
    const updated = await this.store.update('teaching_sessions', sessionId, { rating: rating_, ratingCount });
    await this.users.addReputation(s.teacherId, rate >= 4 ? +2 : rate <= 2 ? -2 : 0);
    await this.users.checkAchievements(s.teacherId);
    await this.store.save();
    return this.view(updated || { ...s, rating: rating_, ratingCount });
  }
}
