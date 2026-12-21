/**
 * UserService — profiles, XP/levels, streaks, achievements, public profiles.
 * XP and levels are derived server-side from completed proofs. Users can
 * never set their own level, score, XP, or balance.
 */
import { uid, now, clamp, normalizeNimiqAddress, looksLikeNimiqAddress } from '../util.js';

const ADJ = ['Swift', 'Bright', 'Keen', 'Bold', 'Lucid', 'Prime', 'Nova', 'Sharp'];
const NOUN = ['Otter', 'Falcon', 'Panda', 'Comet', 'Maple', 'Orbit', 'Ember', 'Cedar'];
const AVATARS = ['🦊', '🐼', '🦉', '🐝', '🦋', '🐙', '🦜', '🐳', '🦁', '🐬'];

function streakEmoji(current) {
  if (current >= 30) return '👑';
  if (current >= 7) return '⚡';
  if (current >= 3) return '🔥';
  return '📚';
}

function normalizeStreakShape(streak = null) {
  const s = streak && typeof streak === 'object' ? streak : { current: 0, longest: 0, lastDay: null };
  const current = Number(s.current) || 0;
  const longest = Number(s.longest) || 0;
  return {
    current,
    longest,
    lastDay: s.lastDay || null,
    emoji: streakEmoji(current),
    atRisk: false,
  };
}

export function xpLedgerTotal(ledger = []) {
  if (!Array.isArray(ledger)) return 0;

  return ledger.reduce((sum, entry) => {
    if (!entry) return sum;

    if (typeof entry === 'number') return sum + entry;
    if (typeof entry === 'string') {
      const numeric = Number(entry);
      return Number.isFinite(numeric) ? sum + numeric : sum;
    }

    if (typeof entry === 'object') {
      const amount = Number(entry.amount ?? entry.xp ?? entry.value ?? 0);
      return Number.isFinite(amount) ? sum + amount : sum;
    }

    return sum;
  }, 0);
}

export class UserService {
  constructor(store, config) {
    this.store = store;
    this.config = config;
    store.declareUniques('users', ['usernameLower']);
    store.declareUniques('achievements', ['key']);
    store.declareUniques('user_achievements', ['userId', 'achievementId']);
  }

  async createUser({ walletAddress = null, walletMode = null, isDemo = false, username = null, avatar = null } = {}) {
    const handle = username || `${ADJ[Math.floor(Math.random() * ADJ.length)]}${NOUN[Math.floor(Math.random() * NOUN.length)]}${Math.floor(10 + Math.random() * 89)}`;
    const canonicalWalletAddress = walletAddress ? normalizeNimiqAddress(walletAddress) : null;
    const chosenAvatar = avatar || AVATARS[Math.floor(Math.random() * AVATARS.length)];
    const user = await this.store.insert('users', {
      id: uid('u'),
      username: handle,
      usernameLower: handle.toLowerCase(),
      avatar: chosenAvatar,
      walletAddress: canonicalWalletAddress,
      walletMode,
      publicKey: null,
      level: 1,
      xp: 0,
      reputation: 50,
      clientReputation: 50,
      applicantReputation: 50,
      balanceLuna: 0,
      earnedLuna: 0,
      proofsPassed: 0,
      proofsAttempted: 0,
      streak: { current: 0, longest: 0, lastDay: null, emoji: '📚', atRisk: false },
      isDemo,
      isAdmin: false, // Admin flag for analytics access
      prefs: { goal: '', level: '', minutesPerDay: 30, style: 'practical', interests: [] },
      createdAt: now(),
      updatedAt: now(),
    });
    this.store.save();
    return user;
  }

  get(id) { return this.store.get('users', id); }

  findByUsername(username) {
    return this.store.find('users', (u) => u.usernameLower === String(username || '').toLowerCase());
  }

  findByWallet(address) {
    const target = normalizeNimiqAddress(String(address || ''));
    return this.store.find('users', (u) => {
      const source = normalizeNimiqAddress(u.walletAddress || '');
      return looksLikeNimiqAddress(source) && source === target;
    });
  }

  findByPublicKey(pubKey) {
    return this.store.find('users', (u) => u.publicKey === pubKey);
  }

  async update(user, patch) {
    delete patch.id; delete patch.balanceLuna; delete patch.earnedLuna; delete patch.xp; delete patch.level; delete patch.reputation; delete patch.isAdmin;
    if (patch.avatar) patch.avatar = String(patch.avatar).trim().slice(0, 4);
    if (patch.username) {
      const name = String(patch.username).trim().slice(0, 24).replace(/[^\w\d -]/g, '');
      patch.username = name;
      patch.usernameLower = name.toLowerCase();
    }
    patch.updatedAt = now();
    const next = await this.store.update('users', user.id, patch);
    this.store.save();
    return next;
  }

  async listWalletAccounts() {
    const users = await this.store.all('users');
    const demo = [];
    const real = [];
    for (const u of users) {
      const row = {
        id: u.id,
        username: u.username,
        avatar: u.avatar || '🙂',
        walletMode: u.walletMode || 'none',
        walletAddress: u.walletAddress ? normalizeNimiqAddress(u.walletAddress) : null,
        isDemo: Boolean(u.isDemo || u.walletMode === 'demo'),
        publicKey: u.publicKey || null,
      };
      if (row.isDemo || row.walletMode === 'demo') demo.push(row);
      else real.push(row);
    }
    return { demo, real };
  }

  async deleteDemoUser(userId) {
    const user = await this.get(userId);
    if (!user) return false;
    if (!user.isDemo && user.walletMode !== 'demo') return false;

    const tableHints = [
      { table: 'user_skills', userField: 'userId' },
      { table: 'skill_proofs', userField: 'userId' },
      { table: 'attempts', userField: 'userId' },
      { table: 'rewards', userField: 'userId' },
      { table: 'wallet_txs', userField: 'userId' },
      { table: 'notifications', userField: 'userId' },
      { table: 'achievements', userField: 'userId' },
      { table: 'user_achievements', userField: 'userId' },
      { table: 'task_applications', userField: 'userId' },
      { table: 'teaching_sessions', userField: 'teacherId' },
      { table: 'bookings', userField: 'userId' },
      { table: 'reviews', userField: 'userId' },
      { table: 'reviews', userField: 'revieweeId' },
      { table: 'marketplace_tasks', userField: 'clientId' },
    ];

    for (const hint of tableHints) {
      const rows = await this.store.filter(hint.table, (row) => row[hint.userField] === userId);
      for (const row of rows) {
        await this.store.remove(hint.table, row.id);
      }
    }

    // Remove the user itself last.
    const removed = await this.store.remove('users', userId);
    await this.store.save();
    return removed;
  }

  /** XP curve: level n needs 60·(n−1)² xp. */
  xpForLevel(level) { return 60 * (level - 1) * (level - 1); }

  xpEarned(user) {
    if (!user) return 0;
    return Math.max(xpLedgerTotal(user.xpLedger), Number(user.xp) || 0);
  }

  levelForXp(xp) {
    let level = 1;
    const totalXp = Math.max(0, Number(xp) || 0);
    while (this.xpForLevel(level + 1) <= totalXp) level++;
    return level;
  }

  currentStreak(user) {
    const streak = user?.streak || {};
    const lastDay = String(streak.lastDay || '');
    const today = new Date().toISOString().slice(0, 10);
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    return lastDay === today || lastDay === yesterday ? Number(streak.current) || 0 : 0;
  }

  async recordedXp(userId) {
    const [attempts, challenges, paths] = await Promise.all([
      this.store.filter('attempts', (attempt) => attempt.userId === userId && attempt.submittedAt),
      this.store.all('challenges'),
      this.store.filter('paths', (path) => path.userId === userId),
    ]);
    const challengeXp = new Map(challenges.map((challenge) => [challenge.id, Number(challenge.xp) || 0]));
    const attemptXp = attempts.reduce((sum, attempt) => {
      const award = attempt.status === 'passed' ? (challengeXp.get(attempt.challengeId) || 0) : 10;
      return sum + award;
    }, 0);
    const pathXp = paths.reduce((sum, path) => {
      const keys = Object.keys(path.progress || {});
      return sum + keys.filter((key) => key.endsWith(':lesson')).length * 20
        + keys.filter((key) => key.endsWith(':practice')).length * 10;
    }, 0);
    return attemptXp + pathXp;
  }

  async addXp(userId, amount, reason = '', eventKey = null) {
    const user = await this.store.get('users', userId);
    if (!user || !(amount > 0)) return { user, leveledUp: false };

    const ledger = Array.isArray(user.xpLedger) ? [...user.xpLedger] : [];
    if (eventKey && ledger.includes(eventKey)) {
      return { user, leveledUp: false, duplicated: true, reason };
    }

    const hasMatchingEntry = ledger.some((entry) => {
      if (!entry || typeof entry !== 'object') return false;
      return entry.eventKey === eventKey;
    });
    if (eventKey && hasMatchingEntry) {
      return { user, leveledUp: false, duplicated: true, reason };
    }

    const before = user.level;
    const xp = user.xp + Math.round(amount);
    let lvl = 1;
    while (this.xpForLevel(lvl + 1) <= xp) lvl++;
    const updatedAt = now();
    if (eventKey) {
      ledger.push({ eventKey, amount: Math.round(amount), reason: reason || 'xp-award', grantedAt: updatedAt });
    } else {
      ledger.push({ amount: Math.round(amount), reason: reason || 'xp-award', grantedAt: updatedAt });
    }
    let updated;
    try {
      updated = await this.store.update('users', userId, { xp, level: lvl, xpLedger: ledger, updatedAt });
    } catch (error) {
      // Older Supabase deployments may not have run the XP ledger migration
      // yet. XP must still be awarded; deduplication resumes after migration.
      if (!/xpLedger.*column|column.*xpLedger|schema cache/i.test(String(error.message || ''))) throw error;
      console.warn('[XP] xpLedger column is unavailable; saving XP without ledger');
      updated = await this.store.update('users', userId, { xp, level: lvl, updatedAt });
    }
    await this.store.save();
    return { user: updated || { ...user, xp, level: lvl, xpLedger: ledger, updatedAt }, leveledUp: lvl > before, newLevel: lvl, reason, duplicated: false };
  }

  /* ── streaks (encouraging, never punitive — spec §53) ── */
  async touchStreak(userId) {
    const user = await this.store.get('users', userId);
    if (!user) return undefined;

    const today = new Date().toISOString().slice(0, 10);
    const s = user.streak || { current: 0, longest: 0, lastDay: null, emoji: '📚', atRisk: false };
    const lastDay = s.lastDay || null;

    if (lastDay === today) {
      return normalizeStreakShape({ ...s, emoji: streakEmoji(s.current || 0), atRisk: false });
    }

    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    const next = {
      current: lastDay === yesterday ? (Number(s.current) || 0) + 1 : 1,
      longest: Number(s.longest) || 0,
      lastDay: today,
      emoji: '📚',
      atRisk: false,
    };
    next.longest = Math.max(next.longest, next.current);
    next.emoji = streakEmoji(next.current);

    await this.store.update('users', userId, { streak: next, updatedAt: now() });
    await this.store.save();
    return normalizeStreakShape(next);
  }

  async addReputation(userId, delta) {
    const user = this.get(userId);
    if (!user || !delta) return;
    const reputation = clamp(Number(user.reputation ?? 50) + delta, 0, 100);
    await this.store.update('users', userId, { reputation, updatedAt: now() });
    await this.store.save();
  }

  async updateRoleReputation(userId, role, delta) {
    const user = this.get(userId);
    if (!user || !delta) return;
    const key = role === 'client' ? 'clientReputation' : role === 'applicant' ? 'applicantReputation' : null;
    if (!key) return;
    const current = Math.round(Number(user[key] ?? user.reputation ?? 50));
    const next = clamp(Math.round(current + Number(delta)), 0, 100);
    const clientReputation = Math.round(key === 'clientReputation' ? next : Number(user.clientReputation ?? 50));
    const applicantReputation = Math.round(key === 'applicantReputation' ? next : Number(user.applicantReputation ?? 50));
    const overallReputation = clamp(Math.round((clientReputation + applicantReputation) / 2), 0, 100);
    await this.store.update('users', userId, { [key]: next, clientReputation, applicantReputation, reputation: overallReputation, updatedAt: now() });
    await this.store.save();
  }

  /* ── achievements (spec §54) ── */
  ACHIEVEMENTS = [
    { id: 'first_proof', name: 'First Proof', desc: 'Complete your first proof challenge.', emoji: '🎯' },
    { id: 'nim_earner', name: 'NIM Earner', desc: 'Earn your first NIM.', emoji: '🪙' },
    { id: 'skill_builder', name: 'Skill Builder', desc: 'Reach Intermediate in any skill.', emoji: '🧱' },
    { id: 'verified', name: 'Verified', desc: 'Pass an advanced-tier proof.', emoji: '✅' },
    { id: 'streak_7', name: 'On Fire', desc: 'Keep a 7-day learning streak.', emoji: '🔥' },
    { id: 'first_gig', name: 'First Gig', desc: 'Get accepted for a marketplace task.', emoji: '💼' },
    { id: 'mentor', name: 'Mentor', desc: 'Host your first teaching session.', emoji: '🎓' },
    { id: 'knowledge_sharer', name: 'Knowledge Sharer', desc: 'Receive 5 positive reviews.', emoji: '🌟' },
  ];

  async checkAchievements(userId) {
    const user = await this.get(userId);
    if (!user) return [];
    const unlocked = [];
    const has = (id) => this.store.find('user_achievements', (a) => a.userId === userId && a.achievementId === id);
    const ensureAchievement = async (id) => {
      const def = this.ACHIEVEMENTS.find((a) => a.id === id);
      if (!def) return null;
      let achievement = await this.store.find('achievements', (a) => a.key === id);
      if (!achievement) {
        try {
          achievement = await this.store.insert('achievements', {
            id: uid('ach'),
            key: id,
            name: def.name,
            emoji: def.emoji,
            desc: def.desc,
          });
        } catch (error) {
          const message = String(error?.message || error || '');
          if (!/UNIQUE_VIOLATION|duplicate key|unique constraint/i.test(message)) {
            throw error;
          }
          achievement = await this.store.find('achievements', (a) => a.key === id);
        }
      }
      return achievement;
    };
    const give = async (id) => {
      if (await has(id)) return;
      const achievement = await ensureAchievement(id);
      if (!achievement) return;
      try {
        await this.store.insert('user_achievements', {
          id: uid('ach'),
          userId,
          achievementId: achievement.id,
          unlockedAt: now(),
        });
      } catch (error) {
        const message = String(error?.message || error || '');
        if (!/UNIQUE_VIOLATION|duplicate key|unique constraint/i.test(message)) {
          throw error;
        }
        return;
      }
      unlocked.push(this.ACHIEVEMENTS.find((a) => a.id === id));
    };
    const skills = await this.store.filter('user_skills', (s) => s.userId === userId);
    if (user.proofsPassed >= 1) await give('first_proof');
    if (user.earnedLuna > 0) await give('nim_earner');
    if (skills.some((s) => s.tier === 'Intermediate' || s.tier === 'Advanced' || s.tier === 'Expert')) await give('skill_builder');
    if (skills.some((s) => s.tier === 'Advanced' || s.tier === 'Expert')) await give('verified');
    if ((user.streak?.current || 0) >= 7 || (user.streak?.longest || 0) >= 7) await give('streak_7');
    if (await this.store.count('task_applications', (a) => a.userId === userId && a.status === 'accepted') >= 1) await give('first_gig');
    if (await this.store.count('teaching_sessions', (t) => t.teacherId === userId && t.bookings > 0) >= 1) await give('mentor');
    const goodReviews = await this.store.count('reviews', (r) => r.revieweeId === userId && r.rating >= 4);
    if (goodReviews >= 5) await give('knowledge_sharer');
    if (unlocked.length) await this.store.save();
    return unlocked;
  }

  /* ── public profile ── */
  async publicProfile(userId) {
    const user = await this.get(userId);
    if (!user) return null;
    const skillsArray = await this.store.filter('user_skills', (s) => s.userId === userId);
    const skills = skillsArray
      .sort((a, b) => b.score - a.score)
      .map((s) => ({ skillSlug: s.skillSlug, score: s.score, tier: s.tier, verified: s.verified, verifiedAt: s.verifiedAt, proofs: s.proofs }));
    const proofsArray = await this.store.filter('skill_proofs', (p) => p.userId === userId);
    const proofs = proofsArray
      .sort((a, b) => b.completedAt - a.completedAt).slice(0, 20);
    const tasksArray = await this.store.filter('task_applications', (a) => a.userId === userId && a.status === 'accepted');
    const tasks = tasksArray.length;
    const teachingArray = await this.store.filter('teaching_sessions', (t) => t.teacherId === userId);
    const teaching = teachingArray.length;
    const achievementsArray = await this.store.filter('achievements', (a) => a.userId === userId);
    const achievements = achievementsArray
      .map((a) => ({ ...this.ACHIEVEMENTS.find((d) => d.id === a.achievementId), unlockedAt: a.unlockedAt }));
    return {
      id: user.id,
      username: user.username,
      avatar: user.avatar,
      level: user.level,
      xp: user.xp,
      reputation: user.reputation,
      clientReputation: user.clientReputation ?? 50,
      applicantReputation: user.applicantReputation ?? 50,
      earnedNim: Math.round(user.earnedLuna / 100000 * 100) / 100,
      proofsCompleted: user.proofsPassed,
      proofsAttempted: user.proofsAttempted,
      verifiedSkills: skills.filter((s) => s.verified),
      learningSkills: skills.filter((s) => !s.verified),
      proofs,
      tasksAccepted: tasks,
      teachingSessions: teaching,
      achievements,
      memberSince: user.createdAt,
      streak: user.streak,
    };
  }

  async leaderboard(category = 'proofs', limit = 10, offset = 0) {
    const allUsers = await this.store.all('users');
    let users = allUsers.filter((u) => !u.isClient);
    // Seeded demo accounts (from seed.js) inflate rankings with fictional XP.
    // Keep them out of production leaderboards without touching real users.
    const hideDemo = this.config.env === 'production' || process.env.DB_MODE === 'supabase';
    if (hideDemo) {
      const seeded = new Set(['tunz', 'amaraokafor', 'kofimensah', 'lenafischer', 'diegoruiz', 'priyasharma']);
      users = users.filter((u) => !(u.isDemo && seeded.has(String(u.usernameLower || u.username || '').toLowerCase())));
    }
    const score = {
      proofs: async (u) => u.proofsPassed * 10 + u.xp / 50,
      score: async (u) => avgScore(this.store, u.id),
      xp: async (u) => Math.max(this.xpEarned(u), await this.recordedXp(u.id)),
      streak: async (u) => this.currentStreak(u),
      helpful: async (u) => (await this.store.count('reviews', (r) => r.revieweeId === u.id && r.rating >= 4)) * 8 + u.reputation,
      teacher: async (u) => (await this.store.count('teaching_sessions', (t) => t.teacherId === u.id && t.bookings > 0)) * 12 + (await this.store.count('reviews', (r) => r.revieweeId === u.id && r.rating >= 4)) * 4,
      consistent: async (u) => (u.streak?.longest || 0) * 6 + u.proofsPassed,
      tasks: async (u) => (await this.store.count('task_applications', (a) => a.userId === u.id && a.status === 'accepted')) * 15,
      earned: async (u) => u.earnedLuna / 100000,
    }[category] || (async (u) => u.proofsPassed);
    const scored = await Promise.all(users.map(async (u) => ({
      user: u,
      value: Math.round((await score(u)) * 10) / 10,
      totalXpEarned: Math.max(this.xpEarned(u), await this.recordedXp(u.id)),
    })));
    return scored
      .sort((a, b) => b.value - a.value)
      .slice(offset, offset + limit)
      .map(({ user, value, totalXpEarned }, i) => ({
        rank: offset + i + 1,
        userId: user.id,
        username: user.username,
        avatar: user.avatar,
        level: user.level,
        reputation: user.reputation,
        xp: user.xp || 0,
        totalXpEarned,
        streak: this.currentStreak(user),
        proofsPassed: user.proofsPassed,
        walletAddress: user.walletAddress,
        walletMode: user.walletMode,
        isDemo: user.isDemo,
        value,
      }));
  }
}

async function avgScore(store, userId) {
  // Only count passed attempts for average score calculation
  const passed = await store.filter('attempts', (a) => a.userId === userId && a.submittedAt && a.score != null && a.status === 'passed');
  if (!passed.length) return 0;
  return passed.reduce((a, x) => a + x.score, 0) / passed.length;
}
