/**
 * Remove seeded DEMO content from a database without touching real users,
 * their progress, proofs, rewards, or paths.
 *
 * Dry run by default:
 *   node scripts/purge-demo-content.js
 * Apply:
 *   node scripts/purge-demo-content.js --apply
 *
 * Respects DB_MODE (.env): embedded JSON store or Supabase.
 * Only removes:
 *  - sponsored_challenges seeded by seed.js (ids spon_python/spon_web/spon_ai or isDemo)
 *  - teaching_sessions seeded by seed.js (isDemo, or taught by a seeded demo user)
 *  - reviews/bookings tied to those seeded sessions
 *  - legacy seeded demo marketplace tasks (posted by seeded demo client usernames)
 * Demo user accounts themselves are kept so no foreign-key/history is disturbed.
 */
import { config } from '../server/config.js';

const APPLY = process.argv.includes('--apply');

const SEEDED_DEMO_USERNAMES = new Set([
  'tunz', 'amaraokafor', 'kofimensah', 'lenafischer', 'diegoruiz', 'priyasharma',
  'kicklayer', 'zoo road brews', 'savenest', 'mama nkechi foods', 'swiftdrop', 'hajar textiles', 'bara studio',
]);
const LEGACY_DEMO_SPONSORED_IDS = new Set(['spon_python', 'spon_web', 'spon_ai']);

async function main() {
  const { Store } = await import('../server/store.js');
  const store = process.env.DB_MODE === 'supabase'
    ? await (await import('../server/supabase-store.js')).createStore()
    : await new Store().open();

  const [users, sponsored, sessions, reviews, bookings, tasks] = await Promise.all([
    store.all('users'),
    store.all('sponsored_challenges'),
    store.all('teaching_sessions'),
    store.all('reviews'),
    store.all('bookings'),
    store.all('marketplace_tasks'),
  ]);
  const usersById = new Map(users.map((u) => [u.id, u]));
  const seededUserIds = new Set(users
    .filter((u) => SEEDED_DEMO_USERNAMES.has(String(u.usernameLower || u.username || '').toLowerCase()) && (u.isDemo || u.walletMode === 'demo'))
    .map((u) => u.id));

  const demoSponsored = sponsored.filter((s) => s.isDemo === true || LEGACY_DEMO_SPONSORED_IDS.has(s.id));
  const demoSessions = sessions.filter((s) => s.isDemo === true || seededUserIds.has(s.teacherId));
  const demoSessionIds = new Set(demoSessions.map((s) => s.id));
  const demoReviews = reviews.filter((r) => demoSessionIds.has(r.sessionId));
  const demoBookings = bookings.filter((b) => demoSessionIds.has(b.sessionId));
  const demoTasks = tasks.filter((t) => seededUserIds.has(t.clientId));

  const plan = [
    ['sponsored_challenges', demoSponsored, (row) => `${row.id} — ${row.title} (${row.sponsor})`],
    ['teaching_sessions', demoSessions, (row) => `${row.id} — ${row.title} (teacher: ${usersById.get(row.teacherId)?.username || row.teacherId})`],
    ['reviews', demoReviews, (row) => `${row.id} — session ${row.sessionId}`],
    ['bookings', demoBookings, (row) => `${row.id} — session ${row.sessionId}`],
    ['marketplace_tasks', demoTasks, (row) => `${row.id} — ${row.title} (client: ${usersById.get(row.clientId)?.username || row.clientId})`],
  ];

  console.log(`[purge-demo-content] mode=${APPLY ? 'APPLY' : 'DRY RUN'} · db=${process.env.DB_MODE || 'store'} · env=${config.env}`);
  let total = 0;
  for (const [table, rows, label] of plan) {
    console.log(`\n${table}: ${rows.length} demo row(s)`);
    for (const row of rows.slice(0, 25)) console.log(`  - ${label(row)}`);
    if (rows.length > 25) console.log(`  … and ${rows.length - 25} more`);
    total += rows.length;
  }
  // Demo applications to seeded tasks are surfaced for transparency; they are
  // removed with --apply because those tasks were never real paid work.
  const demoTaskIds = new Set(demoTasks.map((t) => t.id));
  const taskApps = (await store.all('task_applications')).filter((a) => demoTaskIds.has(a.taskId));
  console.log(`\ntask_applications on demo tasks: ${taskApps.length}`);
  total += taskApps.length;

  if (!APPLY) {
    console.log(`\nDry run complete: would remove ${total} row(s). Re-run with --apply to delete. Real users and progress are untouched.`);
    return;
  }
  if (total === 0) {
    console.log('\nNothing to remove.');
    return;
  }
  for (const [table, rows] of plan) {
    for (const row of rows) await store.remove(table, row.id);
  }
  for (const app of taskApps) await store.remove('task_applications', app.id);
  await store.save();
  console.log(`\nRemoved ${total} demo row(s). Real users, skills, proofs, paths, rewards and transactions were not modified.`);
}

main().catch((error) => {
  console.error('[purge-demo-content] failed:', error.message);
  process.exit(1);
});
