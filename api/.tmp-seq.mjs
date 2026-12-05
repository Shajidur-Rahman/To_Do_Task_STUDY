import { getFullState, editChain } from './chronos-engine.mjs';
import { commitBatch } from './firestore-rest.mjs';
import { computeRequiredBossShield, isoDateToEpochDay, epochDayToIsoDate, todayEpochDay } from '../shared/chronos-core.mjs';

const APPLY = process.argv.includes('--apply');
const LIGHT = Number(process.argv.find((a) => a.startsWith('--light='))?.split('=')[1] ?? 8);
const START = isoDateToEpochDay('2026-12-06');
const END = isoDateToEpochDay('2027-01-15');
const DEC = isoDateToEpochDay('2026-12-31') - START + 1; // 26
const N = END - START + 1; // 41
const CHEM_DEC = 24;
const capFor = (d) => (d < LIGHT ? 5 : 6);
const CHEM_ORDER = [['FIRST_PAPER', 4], ['SECOND_PAPER', 3], ['FIRST_PAPER', 3], ['SECOND_PAPER', 1], ['FIRST_PAPER', 2], ['SECOND_PAPER', 4], ['FIRST_PAPER', 1], ['SECOND_PAPER', 5]];

let state = await getFullState();
const act = () => state.chains.filter((c) => !c.isChainCompleted);
const find = (subj, paper, ch) => {
  const r = act().filter((c) => c.subject === subj && c.paper === paper && c.chapterNumber === ch);
  if (r.length !== 1) throw new Error(`expected 1 chain ${subj} ${paper} ${ch}, got ${r.length}`);
  return r[0];
};
const chemIds = CHEM_ORDER.map(([p, ch]) => find('CHEMISTRY', p, ch).chainId);

if (APPLY) { // relink chemistry into one chain sequence so future Domino Shifts keep it
  for (let k = 0; k < chemIds.length; k++) {
    const c = state.chains.find((x) => x.chainId === chemIds[k]);
    const want = k === 0 ? null : chemIds[k - 1];
    if ((c.linkedPreviousChainId || null) !== want) await editChain(c.chainId, { linkedPreviousChainId: want });
  }
  state = await getFullState();
}

const byId = (id) => state.chains.find((c) => c.chainId === id);
const pend = (c) => state.slices.filter((s) => s.chainId === c.chainId && !s.isRetentionEcho && !s.isCompleted).sort((a, b) => a.sliceNumber - b.sliceNumber);
const mk = (name, group, chains, deadline) => ({ name, group, chains, slices: chains.flatMap(pend), deadline, i: 0 });
const others = act().filter((c) => c.subject !== 'CHEMISTRY');
const ids = new Set(others.map((c) => c.chainId));
const next = new Map();
for (const c of others) if (ids.has(c.linkedPreviousChainId)) next.set(c.linkedPreviousChainId, c);
const tracks = others.filter((c) => !ids.has(c.linkedPreviousChainId)).map((h) => {
  const chains = [];
  for (let c = h; c; c = next.get(c.chainId)) chains.push(c);
  const group = h.subject === 'HIGHER_MATH' ? (h.paper === 'SECOND_PAPER' ? 'HS' : 'HF') : 'O';
  return mk(`${h.subject} ${h.paper[0]}${h.chapterNumber}`, group, chains, group === 'O' ? N - 1 : DEC - 1);
});
tracks.push(mk('CHEMISTRY seq', 'C', chemIds.map(byId), N - 1));
const T = tracks.filter((t) => t.slices.length);

const tot = (g) => T.filter((t) => t.group === g).reduce((a, t) => a + t.slices.length, 0);
const done = (g) => T.filter((t) => t.group === g).reduce((a, t) => a + t.i, 0);
const HS = tot('HS'), HF = tot('HF'), C = tot('C');
const target = {
  HS: (d) => Math.min(HS, d + 1),
  HF: (d) => (d < DEC ? Math.ceil((HF * (d + 1)) / DEC) : HF),
  C: (d) => (d < DEC ? Math.min(CHEM_DEC, d + 1) : CHEM_DEC + Math.ceil(((C - CHEM_DEC) * (d - DEC + 1)) / (N - DEC))),
};

const assign = [], loads = [];
for (let d = 0; d < N; d++) {
  const left = (t) => t.slices.length - t.i;
  const daysLeft = (t) => t.deadline - d + 1;
  const lag = (t) => (left(t) >= daysLeft(t) ? 1e9 : 0) + (t.slices.length * (d + 1)) / (t.deadline + 1) - t.i;
  const avail = T.filter((t) => t.i < t.slices.length);
  const grp = (g) => avail.filter((t) => t.group === g).sort((a, b) => lag(b) - lag(a)).slice(0, Math.max(0, target[g](d) - done(g)));
  const base = [...grp('HS'), ...grp('HF'), ...grp('C')];
  const forcedO = avail.filter((t) => t.group === 'O' && left(t) >= daysLeft(t));
  const restO = avail.filter((t) => t.group === 'O' && !forcedO.includes(t)).sort((a, b) => lag(b) - lag(a));
  const picked = [...base, ...forcedO, ...restO.slice(0, Math.max(0, capFor(d) - base.length - forcedO.length))];
  for (const t of picked) assign.push([t.slices[t.i++], START + d, t]);
  loads.push(picked.length);
}
const bad = T.filter((t) => t.i < t.slices.length || assign.some(([, d, tt]) => tt === t && d - START > t.deadline));
console.log('loads:', loads.join(' '), '| max', Math.max(...loads), bad.length ? 'INFEASIBLE ' + bad.map((t) => t.name) : 'OK');
const row = (g) => Array.from({ length: N }, (_, d) => assign.filter(([, dd, t]) => t.group === g && dd - START === d).length).join('');
for (const g of ['HS', 'HF', 'C', 'O']) console.log(g.padEnd(2), row(g));
const per = (g, a, b) => assign.filter(([, d, t]) => t.group === g && d - START >= a && d - START < b).length;
console.log(`Math Dec ${per('HS', 0, DEC) + per('HF', 0, DEC)} | Chem Dec ${per('C', 0, DEC)} Jan ${per('C', DEC, N)}`);
const chemSeq = assign.filter(([, , t]) => t.group === 'C').sort((a, b) => a[1] - b[1]).map(([s]) => s.shortBadge.replace(/-\d+$/, ''));
console.log('chem chapter blocks:', chemSeq.filter((x, k) => k === 0 || x !== chemSeq[k - 1]).join(' -> '));
const hsSeq = assign.filter(([, , t]) => t.group === 'HS').sort((a, b) => a[1] - b[1]);
console.log('HS dates:', epochDayToIsoDate(hsSeq[0][1]), '..', epochDayToIsoDate(hsSeq.at(-1)[1]), 'count', hsSeq.length);
if (bad.length || Math.max(...loads) > 6) process.exit(1);

if (APPLY) {
  const now = Date.now();
  const dateOf = new Map(assign.map(([s, d]) => [s.sliceId, d]));
  const ops = [];
  for (const t of T) for (const c of t.chains) {
    const all = state.slices.filter((s) => s.chainId === c.chainId).map((s) => {
      if (!dateOf.has(s.sliceId)) return s;
      const d = dateOf.get(s.sliceId);
      const ns = { ...s, scheduledDateEpochDay: d, originalScheduledEpochDay: d, shiftLagCount: 0, lastUpdatedByDeviceId: 'antigravity-api', lastModifiedTimestamp: now };
      ops.push({ type: 'set', path: `users/${state.uid}/slices/${s.sliceId}`, data: ns });
      return ns;
    });
    const fresh = byId(c.chainId);
    ops.push({ type: 'set', path: `users/${state.uid}/chains/${c.chainId}`, data: { ...fresh, bossBonusShieldHp: computeRequiredBossShield(fresh, all, todayEpochDay()), lastUpdatedByDeviceId: 'antigravity-api', lastModifiedTimestamp: now } });
  }
  await commitBatch(ops);
  console.log(`APPLIED ${ops.length} ops`);
}
