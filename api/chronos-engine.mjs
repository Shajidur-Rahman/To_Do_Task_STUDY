import {
  COGNITIVE_CATEGORIES,
  CONFIDENCE_RATINGS,
  CUSTOM_COLOR_PRESETS,
  DISTRIBUTION_CURVES,
  ENERGY_LEVELS,
  EXAM_FORMAT_MODES,
  HSC_PAPERS,
  HSC_SUBJECTS,
  HSC_SYLLABUS_CATALOG,
  buildEbbinghausEchoSlices,
  buildStructuredTopicChain,
  colorHexToCss,
  computeBossHp,
  computeDominoShiftUpdates,
  computeInstantCatchUpUpdates,
  computeLocalBatchExamEvaluation,
  computeRequiredBossShield,
  cssHexToColorLong,
  epochDayToIsoDate,
  formatShortBadge,
  formatSliceDisplayTitle,
  generateUuid,
  getChapterNameBangla,
  getChaptersFor,
  isoDateToEpochDay,
  normalizeSharedStores,
  phaseTagForDay,
  resolveChainSubjectDisplay,
  serializeSharedStores,
  toBanglaDigits,
  todayEpochDay,
} from '../shared/chronos-core.mjs';
import {
  commitBatch,
  getAccessContext,
  getDoc,
  listCollection,
  setDoc,
} from './firestore-rest.mjs';

const API_DEVICE_ID = 'antigravity-api';

// ============================================================================
// PARSING & LOOKUP HELPERS
// ============================================================================

export function parseDateInput(value, fallbackEpochDay = todayEpochDay()) {
  if (value === undefined || value === null || value === '') return fallbackEpochDay;
  if (typeof value === 'number' && Number.isFinite(value)) return Math.trunc(value);
  const str = String(value).trim().toLowerCase();
  if (str === 'today') return todayEpochDay();
  if (str === 'tomorrow') return todayEpochDay() + 1;
  if (str === 'yesterday') return todayEpochDay() - 1;
  const relMatch = str.match(/^([+-]\d+)d?$/);
  if (relMatch) return todayEpochDay() + Number(relMatch[1]);
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    const ep = isoDateToEpochDay(str);
    if (ep != null) return ep;
  }
  if (/^\d{4,6}$/.test(str)) return Number(str);
  throw new Error(`Invalid date "${value}". Use YYYY-MM-DD, "today", "tomorrow", "+3d", or an epochDay integer.`);
}

export function resolvePaperId(input, isSinglePaperOnly = false) {
  if (isSinglePaperOnly) return 'SINGLE';
  if (!input) return 'FIRST_PAPER';
  const norm = String(input).trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (norm === '1' || norm === '1ST' || norm === 'FIRST' || norm === 'FIRST_PAPER' || norm === '1ST_PAPER') {
    return 'FIRST_PAPER';
  }
  if (norm === '2' || norm === '2ND' || norm === 'SECOND' || norm === 'SECOND_PAPER' || norm === '2ND_PAPER') {
    return 'SECOND_PAPER';
  }
  if (norm === 'SINGLE' || norm === 'FULL') return 'SINGLE';
  if (HSC_PAPERS[norm]) return norm;
  throw new Error(`Unknown paper "${input}". Use FIRST_PAPER (1st), SECOND_PAPER (2nd), or SINGLE.`);
}

export function resolveBuiltInSubjectId(input) {
  if (!input) return null;
  const norm = String(input).trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (HSC_SUBJECTS[norm]) return norm;
  const lower = String(input).trim().toLowerCase();
  for (const sub of Object.values(HSC_SUBJECTS)) {
    if (
      sub.fullName.toLowerCase() === lower ||
      sub.shortCode.toLowerCase() === lower ||
      sub.id.toLowerCase() === lower
    ) {
      return sub.id;
    }
  }
  // Friendly aliases
  if (lower === 'math' || lower === 'hm' || lower === 'higher math' || lower === 'hmath') return 'HIGHER_MATH';
  if (lower === 'phy' || lower === 'physics') return 'PHYSICS';
  if (lower === 'chem' || lower === 'chemistry') return 'CHEMISTRY';
  if (lower === 'bio' || lower === 'biology') return 'BIOLOGY';
  if (lower === 'ban' || lower === 'bangla') return 'BANGLA';
  if (lower === 'eng' || lower === 'english') return 'ENGLISH';
  if (lower === 'ict') return 'ICT';
  return null;
}

export function resolveCustomSubject(query, customSubjects = []) {
  if (!query) return null;
  const lower = String(query).trim().toLowerCase();
  return (
    customSubjects.find(
      (cs) =>
        cs.id.toLowerCase() === lower ||
        cs.name.toLowerCase() === lower ||
        cs.shortCode.toLowerCase() === lower
    ) || null
  );
}

function resolveColorHexLong(colorInput) {
  if (colorInput === undefined || colorInput === null || colorInput === '') {
    return CUSTOM_COLOR_PRESETS[0].colorHex;
  }
  if (typeof colorInput === 'number' && Number.isFinite(colorInput)) {
    return colorInput >= 0xff000000 ? Math.trunc(colorInput) : 0xff000000 + (Math.trunc(colorInput) & 0xffffff);
  }
  const str = String(colorInput).trim();
  if (/^\d+$/.test(str)) {
    const n = Number(str);
    return n >= 0xff000000 ? n : 0xff000000 + (n & 0xffffff);
  }
  const preset = CUSTOM_COLOR_PRESETS.find((p) => p.name.toLowerCase() === str.toLowerCase());
  if (preset) return preset.colorHex;
  return cssHexToColorLong(str);
}

async function mutateSharedStores(uid, mutator) {
  const path = `users/${uid}/meta/shared_stores`;
  const existing = await getDoc(path);
  const current = normalizeSharedStores(existing || {});
  const next = mutator(current) || current;
  const payload = serializeSharedStores(next, API_DEVICE_ID, Date.now());
  await setDoc(path, payload, { merge: true });
  return normalizeSharedStores(payload);
}

async function awardUserXp(uid, xpDelta) {
  if (!xpDelta) return null;
  const statsPath = `users/${uid}/meta/user_stats`;
  const existing = (await getDoc(statsPath)) || {
    id: 1,
    totalXp: 0,
    currentLevel: 1,
    streakDays: 0,
    lastStudyEpochDay: null,
  };
  const today = todayEpochDay();
  const newXp = Math.max(0, Number(existing.totalXp || 0) + xpDelta);
  const newLevel = Math.floor(newXp / 500) + 1;
  let streakDays = Number(existing.streakDays || 0);
  let lastStudyEpochDay = existing.lastStudyEpochDay ?? null;
  if (xpDelta > 0) {
    if (lastStudyEpochDay == null) streakDays = 1;
    else if (Number(lastStudyEpochDay) === today) streakDays = Math.max(1, streakDays);
    else if (Number(lastStudyEpochDay) === today - 1) streakDays += 1;
    else streakDays = 1;
    lastStudyEpochDay = today;
  }
  const nextStats = {
    id: 1,
    totalXp: newXp,
    currentLevel: newLevel,
    streakDays,
    lastStudyEpochDay,
    lastUpdatedByDeviceId: API_DEVICE_ID,
    lastModifiedTimestamp: Date.now(),
  };
  await setDoc(statsPath, nextStats, { merge: true });
  return nextStats;
}

// ============================================================================
// READ FULL STATE & SUMMARY
// ============================================================================

export async function getFullState() {
  const { uid, email } = await getAccessContext();
  const [chainDocs, sliceDocs, examDocs, neuroDocs, statsDoc, sharedDoc] = await Promise.all([
    listCollection(`users/${uid}/chains`),
    listCollection(`users/${uid}/slices`),
    listCollection(`users/${uid}/exam_countdowns`),
    listCollection(`users/${uid}/neuro_sessions`),
    getDoc(`users/${uid}/meta/user_stats`),
    getDoc(`users/${uid}/meta/shared_stores`),
  ]);

  const chains = chainDocs.map((d) => ({ ...d.data, chainId: d.data.chainId || d.id }));
  const slices = sliceDocs.map((d) => ({ ...d.data, sliceId: d.data.sliceId || d.id }));
  const exams = examDocs.map((d) => ({ ...d.data, examId: d.data.examId || d.id }));
  const neuroSessions = neuroDocs.map((d) => ({ ...d.data, sessionId: d.data.sessionId || d.id }));
  const userStats = statsDoc || {
    id: 1,
    totalXp: 0,
    currentLevel: 1,
    streakDays: 0,
    lastStudyEpochDay: null,
  };
  const sharedStores = normalizeSharedStores(sharedDoc || {});

  return {
    uid,
    email,
    todayEpochDay: todayEpochDay(),
    todayDate: epochDayToIsoDate(todayEpochDay()),
    userStats,
    chains,
    slices,
    exams,
    neuroSessions,
    sharedStores,
  };
}

export async function getSummary() {
  const state = await getFullState();
  const today = state.todayEpochDay;
  const activeSlices = state.slices.filter((s) => !s.isCompleted);
  const overdueSlices = activeSlices
    .filter((s) => Number(s.scheduledDateEpochDay) < today)
    .sort((a, b) => a.scheduledDateEpochDay - b.scheduledDateEpochDay);
  const todaySlices = state.slices
    .filter((s) => Number(s.scheduledDateEpochDay) === today)
    .sort((a, b) => Number(a.isCompleted) - Number(b.isCompleted) || a.sliceNumber - b.sliceNumber);

  const pinnedCountdown =
    state.exams.find((e) => e.isPrimaryPinned) ||
    [...state.exams].sort((a, b) => a.targetDateEpochDay - b.targetDateEpochDay)[0] ||
    null;

  const upcomingBatchExams = [...state.sharedStores.batchExams]
    .filter((e) => !e.isCompleted)
    .sort((a, b) => a.examDateEpochDay - b.examDateEpochDay);

  return {
    uid: state.uid,
    email: state.email,
    todayDate: state.todayDate,
    todayEpochDay: today,
    stats: {
      level: state.userStats.currentLevel || 1,
      totalXp: state.userStats.totalXp || 0,
      streakDays: state.userStats.streakDays || 0,
    },
    counts: {
      chains: state.chains.length,
      activeChains: state.chains.filter((c) => !c.isChainCompleted).length,
      completedChains: state.chains.filter((c) => c.isChainCompleted).length,
      slicesTotal: state.slices.length,
      slicesToday: todaySlices.length,
      slicesTodayCompleted: todaySlices.filter((s) => s.isCompleted).length,
      slicesOverdue: overdueSlices.length,
      customSubjects: state.sharedStores.customSubjects.length,
      batchExamsActive: upcomingBatchExams.length,
      countdowns: state.exams.length,
    },
    pinnedCountdown: pinnedCountdown
      ? {
          examId: pinnedCountdown.examId,
          examTitle: pinnedCountdown.examTitle,
          targetDate: epochDayToIsoDate(pinnedCountdown.targetDateEpochDay),
          daysLeft: Number(pinnedCountdown.targetDateEpochDay) - today,
        }
      : null,
    overdueSlices: overdueSlices.map((s) => ({
      sliceId: s.sliceId,
      chainId: s.chainId,
      shortBadge: s.shortBadge,
      displayTitle: s.displayTitle,
      scheduledDate: epochDayToIsoDate(s.scheduledDateEpochDay),
      daysLate: today - Number(s.scheduledDateEpochDay),
      problems: `${s.problemsCompleted}/${s.problemsTarget}`,
    })),
    todaySlices: todaySlices.map((s) => ({
      sliceId: s.sliceId,
      chainId: s.chainId,
      shortBadge: s.shortBadge,
      displayTitle: s.displayTitle,
      phaseTag: s.phaseTag,
      isCompleted: Boolean(s.isCompleted),
      problems: `${s.problemsCompleted}/${s.problemsTarget}`,
    })),
    upcomingBatchExams: upcomingBatchExams.slice(0, 5).map((e) => ({
      examId: e.examId,
      batchOrCoachingName: e.batchOrCoachingName,
      subjectName: e.subjectName,
      paperName: e.paperName,
      chapters: e.chapterNumbersAndTitles,
      examDate: epochDayToIsoDate(e.examDateEpochDay),
      daysLeft: Number(e.examDateEpochDay) - today,
      format: e.examFormatMode,
      studyHoursLogged: e.studyHoursLogged,
    })),
    customSubjects: state.sharedStores.customSubjects.map((cs) => ({
      id: cs.id,
      name: cs.name,
      shortCode: cs.shortCode,
      color: colorHexToCss(cs.colorHex),
      isSinglePaperOnly: Boolean(cs.isSinglePaperOnly),
    })),
  };
}

export function getSyllabus({ subject, paper }) {
  if (!subject) {
    return {
      subjects: Object.values(HSC_SUBJECTS).map((s) => ({
        id: s.id,
        fullName: s.fullName,
        shortCode: s.shortCode,
        isSinglePaperOnly: s.isSinglePaperOnly,
      })),
      catalogKeys: Object.keys(HSC_SYLLABUS_CATALOG),
    };
  }
  const subjectId = resolveBuiltInSubjectId(subject);
  if (!subjectId) {
    throw new Error(`Unknown HSC subject "${subject}". Available: ${Object.keys(HSC_SUBJECTS).join(', ')}`);
  }
  const subMeta = HSC_SUBJECTS[subjectId];
  const paperId = resolvePaperId(paper, subMeta.isSinglePaperOnly);
  const chapters = getChaptersFor(subjectId, paperId).map((title, idx) => ({
    chapterNumber: idx + 1,
    title,
  }));
  return {
    subject: subjectId,
    subjectName: subMeta.fullName,
    paper: paperId,
    chapters,
  };
}

// ============================================================================
// CHAINS (CHAPTERS / TOPICS)
// ============================================================================

export async function listChains({ subject = null, completed = null, search = null } = {}) {
  const state = await getFullState();
  const today = state.todayEpochDay;
  let items = state.chains.map((chain) => {
    const chainSlices = state.slices
      .filter((s) => s.chainId === chain.chainId)
      .sort((a, b) => Number(a.isRetentionEcho) - Number(b.isRetentionEcho) || a.sliceNumber - b.sliceNumber);
    const core = chainSlices.filter((s) => !s.isRetentionEcho);
    const doneCount = core.filter((s) => s.isCompleted).length;
    const display = resolveChainSubjectDisplay(chain, state.sharedStores.chainLinks);
    const bossHp = computeBossHp(chain, chainSlices, today);
    const startEpoch = core[0]?.scheduledDateEpochDay ?? null;
    const endEpoch = core[core.length - 1]?.scheduledDateEpochDay ?? null;

    return {
      ...chain,
      subjectDisplayName: display.name,
      subjectShortCode: display.shortCode,
      subjectColor: display.colorCss,
      isCustomSubject: display.isCustom,
      customSubjectId: display.customSubjectId || null,
      startDate: startEpoch != null ? epochDayToIsoDate(startEpoch) : null,
      endDate: endEpoch != null ? epochDayToIsoDate(endEpoch) : null,
      completedSlices: doneCount,
      totalCoreSlices: core.length,
      echoSlices: chainSlices.length - core.length,
      bossHp,
    };
  });

  if (subject) {
    const lower = String(subject).trim().toLowerCase();
    const builtInId = resolveBuiltInSubjectId(subject);
    items = items.filter(
      (c) =>
        (builtInId && !c.isCustomSubject && c.subject === builtInId) ||
        c.subjectDisplayName.toLowerCase().includes(lower) ||
        c.subjectShortCode.toLowerCase() === lower ||
        (c.customSubjectId && c.customSubjectId.toLowerCase() === lower)
    );
  }
  if (completed !== null && completed !== undefined) {
    const want = Boolean(completed);
    items = items.filter((c) => Boolean(c.isChainCompleted) === want);
  }
  if (search) {
    const q = String(search).trim().toLowerCase();
    items = items.filter(
      (c) =>
        c.chapterName.toLowerCase().includes(q) ||
        c.subjectDisplayName.toLowerCase().includes(q) ||
        String(c.chapterNumber) === q ||
        c.chainId.toLowerCase().startsWith(q)
    );
  }

  return items.sort((a, b) => Number(a.isChainCompleted) - Number(b.isChainCompleted) || b.createdAtTimestamp - a.createdAtTimestamp);
}

export async function addChain(input) {
  const { uid } = await getAccessContext();
  const sharedDoc = await getDoc(`users/${uid}/meta/shared_stores`);
  const sharedStores = normalizeSharedStores(sharedDoc || {});

  let customSubject = null;
  let subjectId = null;

  if (input.customSubjectId || input.customSubject) {
    const query = input.customSubjectId || input.customSubject;
    customSubject = resolveCustomSubject(query, sharedStores.customSubjects);
    if (!customSubject) {
      throw new Error(`Custom subject "${query}" not found.`);
    }
    subjectId = customSubject.baseSubject || 'ICT';
  } else if (input.subject) {
    subjectId = resolveBuiltInSubjectId(input.subject);
    if (!subjectId) {
      // Fallback: check if user passed a custom subject name in --subject
      customSubject = resolveCustomSubject(input.subject, sharedStores.customSubjects);
      if (customSubject) {
        subjectId = customSubject.baseSubject || 'ICT';
      } else {
        throw new Error(
          `Unknown subject "${input.subject}". Built-in: ${Object.keys(HSC_SUBJECTS).join(', ')}. Custom: ${
            sharedStores.customSubjects.map((s) => `${s.name} (${s.shortCode})`).join(', ') || 'none'
          }`
        );
      }
    }
  } else {
    throw new Error('Missing required field "subject" (or "customSubject").');
  }

  const isSingleOnly = customSubject
    ? Boolean(customSubject.isSinglePaperOnly)
    : HSC_SUBJECTS[subjectId].isSinglePaperOnly;
  const paper = resolvePaperId(input.paper, isSingleOnly);
  const chapterNumber = Math.max(1, Math.min(15, Number(input.chapterNumber ?? input.chapter ?? 1)));

  let chapterName = String(input.chapterName ?? input.name ?? '').trim();
  if (!chapterName && !customSubject) {
    chapterName = getChapterNameBangla(subjectId, paper, chapterNumber);
  }
  if (!chapterName) {
    chapterName = `Chapter ${chapterNumber}`;
  }

  const totalDays = Math.max(1, Math.min(15, Number(input.totalDays ?? input.days ?? 4)));
  const startDateEpochDay = parseDateInput(input.startDate ?? input.startDateEpochDay, todayEpochDay());
  const distributionCurve = String(input.distributionCurve || input.curve || 'CONCEPT_TO_PROBLEM').toUpperCase();
  if (!DISTRIBUTION_CURVES[distributionCurve]) {
    throw new Error(`Invalid distributionCurve "${distributionCurve}". Options: ${Object.keys(DISTRIBUTION_CURVES).join(', ')}`);
  }
  const energyLevel = String(input.energyLevel || input.energy || 'HIGH_FOCUS').toUpperCase();
  if (!ENERGY_LEVELS[energyLevel]) {
    throw new Error(`Invalid energyLevel "${energyLevel}". Options: ${Object.keys(ENERGY_LEVELS).join(', ')}`);
  }
  const dailyProblemTarget = Math.max(0, Math.min(30, Number(input.dailyProblemTarget ?? input.problems ?? 6)));
  const linkedPreviousChainId = input.linkedPreviousChainId || null;

  const { chain, slices, customSubjectLink } = buildStructuredTopicChain({
    subject: subjectId,
    paper,
    chapterNumber,
    chapterName,
    totalDays,
    startDateEpochDay,
    distributionCurve,
    dailyProblemTarget,
    energyLevel,
    linkedPreviousChainId,
    customSubject,
    deviceId: API_DEVICE_ID,
    now: Date.now(),
  });

  const ops = [
    { type: 'set', path: `users/${uid}/chains/${chain.chainId}`, data: chain },
    ...slices.map((s) => ({ type: 'set', path: `users/${uid}/slices/${s.sliceId}`, data: s })),
  ];
  await commitBatch(ops);

  if (customSubjectLink) {
    await mutateSharedStores(uid, (stores) => ({
      ...stores,
      chainLinks: {
        ...stores.chainLinks,
        [chain.chainId]: customSubjectLink,
      },
    }));
  }

  return {
    chain,
    slices,
    customSubjectLink,
    startDate: epochDayToIsoDate(startDateEpochDay),
    endDate: epochDayToIsoDate(startDateEpochDay + totalDays - 1),
  };
}

export async function editChain(chainId, edits = {}) {
  const state = await getFullState();
  const { uid } = state;
  const existingChain = state.chains.find((c) => c.chainId === chainId || c.chainId.startsWith(chainId));
  if (!existingChain) throw new Error(`Chain "${chainId}" not found.`);

  const targetChainId = existingChain.chainId;
  const existingSlices = state.slices.filter((s) => s.chainId === targetChainId);
  const customSubjectLink = state.sharedStores.chainLinks[targetChainId] || null;
  const customSub = customSubjectLink
    ? {
        id: customSubjectLink.customSubjectId,
        name: customSubjectLink.customSubjectName,
        shortCode: customSubjectLink.customShortCode,
        colorHex: customSubjectLink.customColorHex,
        cognitiveCategory: customSubjectLink.cognitiveCategory,
        isSinglePaperOnly: Boolean(customSubjectLink.isSinglePaperOnly),
      }
    : null;

  const subject = edits.subject ? resolveBuiltInSubjectId(edits.subject) || existingChain.subject : existingChain.subject;
  const isSingle = customSub ? Boolean(customSub.isSinglePaperOnly) : HSC_SUBJECTS[subject]?.isSinglePaperOnly;
  const paper = edits.paper ? resolvePaperId(edits.paper, isSingle) : isSingle ? 'SINGLE' : existingChain.paper;
  const chapterNumber = Math.max(1, Math.min(15, Number(edits.chapterNumber ?? edits.chapter ?? existingChain.chapterNumber)));
  const chapterName = String(edits.chapterName ?? edits.name ?? existingChain.chapterName).trim() || existingChain.chapterName;
  const newTotalDays = Math.max(1, Math.min(15, Number(edits.totalDays ?? edits.days ?? existingChain.totalDays)));
  const distributionCurve = String(edits.distributionCurve || edits.curve || existingChain.distributionCurve).toUpperCase();
  const energyLevel = String(edits.energyLevel || edits.energy || existingChain.energyLevel).toUpperCase();
  const dailyProblemTarget = Math.max(
    0,
    Math.min(30, Number(edits.dailyProblemTarget ?? edits.problems ?? existingChain.dailyProblemTarget))
  );
  const linkedPreviousChainId =
    edits.linkedPreviousChainId !== undefined ? edits.linkedPreviousChainId || null : existingChain.linkedPreviousChainId || null;

  const coreSlices = existingSlices.filter((s) => !s.isRetentionEcho).sort((a, b) => a.sliceNumber - b.sliceNumber);
  const today = todayEpochDay();
  const now = Date.now();
  const hasStartEdit = edits.startDate !== undefined || edits.startDateEpochDay !== undefined;
  const baseStartEpoch = hasStartEdit
    ? parseDateInput(edits.startDate ?? edits.startDateEpochDay, today)
    : coreSlices[0]?.scheduledDateEpochDay ?? today;
  const rescheduleFromStartDate = Boolean(edits.rescheduleFromStartDate || hasStartEdit);
  const applyProblemTargetToSlices =
    edits.applyProblemTargetToSlices !== undefined
      ? Boolean(edits.applyProblemTargetToSlices)
      : edits.dailyProblemTarget !== undefined || edits.problems !== undefined;

  const ops = [];
  const removedSliceIds = [];
  const updatedCore = [];

  for (let i = 0; i < newTotalDays; i++) {
    const dayIndex = i + 1;
    const existing = coreSlices[i];
    const scheduledEpoch = rescheduleFromStartDate
      ? baseStartEpoch + i
      : existing
        ? Number(existing.scheduledDateEpochDay)
        : (updatedCore[i - 1]?.scheduledDateEpochDay ?? baseStartEpoch - 1) + 1;

    const displayTitle = formatSliceDisplayTitle({
      subjectId: subject,
      paperId: paper,
      chapterNumber,
      sliceNumber: dayIndex,
      chapterName,
      customSubject: customSub,
    });
    const shortBadge = formatShortBadge({
      subjectId: subject,
      paperId: paper,
      chapterNumber,
      sliceNumber: dayIndex,
      customSubject: customSub,
    });
    const phaseTag =
      existing && String(existing.phaseTag || '').toLowerCase().startsWith('light review')
        ? existing.phaseTag
        : phaseTagForDay(distributionCurve, dayIndex, newTotalDays);

    const nextSlice = existing
      ? {
          ...existing,
          sliceNumber: dayIndex,
          totalSlicesInChain: newTotalDays,
          displayTitle,
          shortBadge,
          phaseTag,
          scheduledDateEpochDay: scheduledEpoch,
          originalScheduledEpochDay: rescheduleFromStartDate
            ? scheduledEpoch
            : Number(existing.originalScheduledEpochDay ?? scheduledEpoch),
          shiftLagCount: rescheduleFromStartDate ? 0 : Number(existing.shiftLagCount || 0),
          problemsTarget: applyProblemTargetToSlices ? dailyProblemTarget : Number(existing.problemsTarget),
          lastUpdatedByDeviceId: API_DEVICE_ID,
          lastModifiedTimestamp: now,
        }
      : {
          sliceId: generateUuid(),
          chainId: targetChainId,
          sliceNumber: dayIndex,
          totalSlicesInChain: newTotalDays,
          displayTitle,
          shortBadge,
          phaseTag,
          scheduledDateEpochDay: scheduledEpoch,
          problemsCompleted: 0,
          problemsTarget: dailyProblemTarget,
          isCompleted: false,
          completedAtTimestamp: null,
          isRetentionEcho: false,
          echoIntervalDays: null,
          sliceEnergyOverride: null,
          xpMultiplier: 1,
          originalScheduledEpochDay: scheduledEpoch,
          shiftLagCount: 0,
          lastUpdatedByDeviceId: API_DEVICE_ID,
          lastModifiedTimestamp: now,
        };

    updatedCore.push(nextSlice);
    ops.push({ type: 'set', path: `users/${uid}/slices/${nextSlice.sliceId}`, data: nextSlice });
  }

  if (coreSlices.length > newTotalDays) {
    for (let i = newTotalDays; i < coreSlices.length; i++) {
      removedSliceIds.push(coreSlices[i].sliceId);
      ops.push({ type: 'delete', path: `users/${uid}/slices/${coreSlices[i].sliceId}` });
    }
  }

  const echoes = existingSlices.filter((s) => s.isRetentionEcho);
  const allNextSlices = [...updatedCore, ...echoes];
  const allCoreDone = updatedCore.length > 0 && updatedCore.every((s) => s.isCompleted);

  const updatedChain = {
    ...existingChain,
    subject,
    paper,
    chapterNumber,
    chapterName,
    totalDays: newTotalDays,
    distributionCurve,
    energyLevel,
    dailyProblemTarget,
    bossMaxHp: newTotalDays * 100,
    bossBonusShieldHp: computeRequiredBossShield({ ...existingChain, bossMaxHp: newTotalDays * 100 }, allNextSlices, today),
    isChainCompleted: allCoreDone,
    linkedPreviousChainId,
    lastUpdatedByDeviceId: API_DEVICE_ID,
    lastModifiedTimestamp: now,
  };

  ops.unshift({ type: 'set', path: `users/${uid}/chains/${targetChainId}`, data: updatedChain });
  await commitBatch(ops);

  if (removedSliceIds.length > 0) {
    await mutateSharedStores(uid, (stores) => ({
      ...stores,
      deletedSliceIds: [...stores.deletedSliceIds, ...removedSliceIds],
    }));
  }

  return { chain: updatedChain, coreSlicesUpdated: updatedCore.length, removedSliceIds };
}

export async function deleteChain(chainId) {
  const state = await getFullState();
  const { uid } = state;
  const target = state.chains.find((c) => c.chainId === chainId || c.chainId.startsWith(chainId));
  if (!target) throw new Error(`Chain "${chainId}" not found.`);

  const targetId = target.chainId;
  const chainSlices = state.slices.filter((s) => s.chainId === targetId);
  const sliceIds = chainSlices.map((s) => s.sliceId);

  const ops = [
    { type: 'delete', path: `users/${uid}/chains/${targetId}` },
    ...sliceIds.map((sid) => ({ type: 'delete', path: `users/${uid}/slices/${sid}` })),
  ];
  await commitBatch(ops);

  await mutateSharedStores(uid, (stores) => {
    const nextLinks = { ...stores.chainLinks };
    delete nextLinks[targetId];
    return {
      ...stores,
      chainLinks: nextLinks,
      deletedChainIds: [...stores.deletedChainIds, targetId],
      deletedSliceIds: [...stores.deletedSliceIds, ...sliceIds],
    };
  });

  return { deletedChainId: targetId, chapterName: target.chapterName, deletedSlicesCount: sliceIds.length };
}

// ============================================================================
// SLICES (DAILY TASKS)
// ============================================================================

export async function listSlices({ date = null, todayOnly = false, overdueOnly = false, chainId = null, completed = null } = {}) {
  const state = await getFullState();
  const today = state.todayEpochDay;
  let items = state.slices.map((s) => ({
    ...s,
    scheduledDate: epochDayToIsoDate(s.scheduledDateEpochDay),
    isOverdue: !s.isCompleted && Number(s.scheduledDateEpochDay) < today,
  }));

  if (todayOnly) {
    items = items.filter((s) => Number(s.scheduledDateEpochDay) === today);
  } else if (overdueOnly) {
    items = items.filter((s) => !s.isCompleted && Number(s.scheduledDateEpochDay) < today);
  } else if (date) {
    const targetEpoch = parseDateInput(date, today);
    items = items.filter((s) => Number(s.scheduledDateEpochDay) === targetEpoch);
  }
  if (chainId) {
    items = items.filter((s) => s.chainId === chainId || s.chainId.startsWith(chainId));
  }
  if (completed !== null && completed !== undefined) {
    const want = Boolean(completed);
    items = items.filter((s) => Boolean(s.isCompleted) === want);
  }

  return items.sort((a, b) => a.scheduledDateEpochDay - b.scheduledDateEpochDay || a.sliceNumber - b.sliceNumber);
}

export async function editSlice(sliceId, edits = {}) {
  const state = await getFullState();
  const { uid } = state;
  const slice = state.slices.find((s) => s.sliceId === sliceId || s.sliceId.startsWith(sliceId));
  if (!slice) throw new Error(`Slice "${sliceId}" not found.`);

  const parentChain = state.chains.find((c) => c.chainId === slice.chainId) || null;
  const allChainSlices = state.slices.filter((s) => s.chainId === slice.chainId);
  const today = todayEpochDay();
  const now = Date.now();

  const hasDateEdit = edits.date !== undefined || edits.scheduledDate !== undefined || edits.scheduledDateEpochDay !== undefined;
  const nextScheduled = hasDateEdit
    ? parseDateInput(edits.date ?? edits.scheduledDate ?? edits.scheduledDateEpochDay, slice.scheduledDateEpochDay)
    : Number(slice.scheduledDateEpochDay);
  const dateChanged = nextScheduled !== Number(slice.scheduledDateEpochDay);

  const nextTarget = Math.max(0, Math.min(30, Number(edits.problemsTarget ?? slice.problemsTarget)));
  const nextCompletedCount = Math.max(0, Number(edits.problemsCompleted ?? slice.problemsCompleted));
  const nextIsCompleted = edits.isCompleted !== undefined ? Boolean(edits.isCompleted) : Boolean(slice.isCompleted);

  const updatedSlice = {
    ...slice,
    displayTitle: String(edits.displayTitle ?? edits.title ?? slice.displayTitle).trim() || slice.displayTitle,
    phaseTag: String(edits.phaseTag ?? edits.phase ?? slice.phaseTag).trim() || slice.phaseTag,
    scheduledDateEpochDay: nextScheduled,
    originalScheduledEpochDay: dateChanged ? nextScheduled : Number(slice.originalScheduledEpochDay ?? nextScheduled),
    shiftLagCount: dateChanged ? 0 : Number(slice.shiftLagCount || 0),
    problemsTarget: nextTarget,
    problemsCompleted: nextIsCompleted ? Math.max(nextCompletedCount, nextTarget) : nextCompletedCount,
    isCompleted: nextIsCompleted,
    completedAtTimestamp: nextIsCompleted ? slice.completedAtTimestamp || now : null,
    sliceEnergyOverride:
      edits.sliceEnergyOverride !== undefined ? edits.sliceEnergyOverride || null : slice.sliceEnergyOverride ?? null,
    xpMultiplier: Math.max(1, Number(edits.xpMultiplier ?? slice.xpMultiplier ?? 1)),
    lastUpdatedByDeviceId: API_DEVICE_ID,
    lastModifiedTimestamp: now,
  };

  const ops = [{ type: 'set', path: `users/${uid}/slices/${slice.sliceId}`, data: updatedSlice }];

  if (parentChain) {
    const nextChainSlices = allChainSlices.map((s) => (s.sliceId === slice.sliceId ? updatedSlice : s));
    const coreSlices = nextChainSlices.filter((s) => !s.isRetentionEcho);
    const allCoreCompleted = coreSlices.length > 0 && coreSlices.every((s) => s.isCompleted);
    const nextShield = computeRequiredBossShield(parentChain, nextChainSlices, today);
    if (parentChain.isChainCompleted !== allCoreCompleted || parentChain.bossBonusShieldHp !== nextShield) {
      ops.push({
        type: 'set',
        path: `users/${uid}/chains/${parentChain.chainId}`,
        data: {
          ...parentChain,
          isChainCompleted: allCoreCompleted,
          bossBonusShieldHp: nextShield,
          lastUpdatedByDeviceId: API_DEVICE_ID,
          lastModifiedTimestamp: now,
        },
      });
    }
  }

  await commitBatch(ops);
  return { ...updatedSlice, scheduledDate: epochDayToIsoDate(updatedSlice.scheduledDateEpochDay) };
}

export async function toggleSlice(sliceId) {
  const state = await getFullState();
  const { uid } = state;
  const slice = state.slices.find((s) => s.sliceId === sliceId || s.sliceId.startsWith(sliceId));
  if (!slice) throw new Error(`Slice "${sliceId}" not found.`);

  const parentChain = state.chains.find((c) => c.chainId === slice.chainId) || null;
  const allChainSlices = state.slices.filter((s) => s.chainId === slice.chainId);
  const mult = Number(slice.xpMultiplier || 1);

  if (!slice.isCompleted) {
    const remainingProbXp = Math.max(0, Number(slice.problemsTarget) - Number(slice.problemsCompleted)) * 10;
    const baseXp = (50 + remainingProbXp) * mult;
    const coreAfter = allChainSlices
      .filter((s) => !s.isRetentionEcho)
      .map((s) => (s.sliceId === slice.sliceId ? { ...s, isCompleted: true } : s));
    const allCoreDone = coreAfter.length > 0 && coreAfter.every((s) => s.isCompleted);
    const bossBonus = allCoreDone && parentChain && !parentChain.isChainCompleted ? 100 : 0;

    const updated = await editSlice(slice.sliceId, {
      isCompleted: true,
      problemsCompleted: Math.max(Number(slice.problemsCompleted), Number(slice.problemsTarget)),
    });
    const stats = await awardUserXp(uid, baseXp + bossBonus);
    return { slice: updated, completed: true, xpDelta: baseXp + bossBonus, bossConquered: bossBonus > 0, stats };
  } else {
    const reopened = Boolean(parentChain?.isChainCompleted && !slice.isRetentionEcho);
    const updated = await editSlice(slice.sliceId, { isCompleted: false });
    const deduction = 50 * mult + (reopened ? 100 : 0);
    const stats = await awardUserXp(uid, -deduction);
    return { slice: updated, completed: false, xpDelta: -deduction, bossConquered: false, stats };
  }
}

export async function adjustProblems(sliceId, { delta = 1, set = null } = {}) {
  const state = await getFullState();
  const { uid } = state;
  const slice = state.slices.find((s) => s.sliceId === sliceId || s.sliceId.startsWith(sliceId));
  if (!slice) throw new Error(`Slice "${sliceId}" not found.`);
  if (slice.isCompleted) return { slice, xpDelta: 0 };

  const cur = Number(slice.problemsCompleted || 0);
  const target = Number(slice.problemsTarget || 0);
  let next;
  if (set !== null && set !== undefined) {
    next = Math.max(0, Number(set));
  } else {
    next = delta > 0 ? (target > 0 ? Math.min(target, cur + Number(delta)) : cur + Number(delta)) : Math.max(0, cur + Number(delta));
  }
  const updated = await editSlice(slice.sliceId, { problemsCompleted: next });
  const xpDelta = next > cur ? (next - cur) * 10 * Number(slice.xpMultiplier || 1) : 0;
  if (xpDelta > 0) await awardUserXp(uid, xpDelta);
  return { slice: updated, xpDelta };
}

export async function pushSlicePlusOne(sliceId) {
  const state = await getFullState();
  const { uid } = state;
  const targetSlice = state.slices.find((s) => s.sliceId === sliceId || s.sliceId.startsWith(sliceId));
  if (!targetSlice) throw new Error(`Slice "${sliceId}" not found.`);

  const today = todayEpochDay();
  const now = Date.now();
  const updatedSliceMap = new Map();

  if (targetSlice.isRetentionEcho) {
    const newDate = Number(targetSlice.scheduledDateEpochDay) + 1;
    updatedSliceMap.set(targetSlice.sliceId, {
      ...targetSlice,
      scheduledDateEpochDay: newDate,
      originalScheduledEpochDay: newDate,
      shiftLagCount: 0,
      lastUpdatedByDeviceId: API_DEVICE_ID,
      lastModifiedTimestamp: now,
    });
  } else {
    const chainSlices = state.slices
      .filter((s) => s.chainId === targetSlice.chainId && !s.isCompleted && !s.isRetentionEcho && s.sliceNumber >= targetSlice.sliceNumber)
      .sort((a, b) => a.sliceNumber - b.sliceNumber);
    for (const s of chainSlices) {
      const newDate = Number(s.scheduledDateEpochDay) + 1;
      updatedSliceMap.set(s.sliceId, {
        ...s,
        scheduledDateEpochDay: newDate,
        originalScheduledEpochDay: newDate,
        shiftLagCount: 0,
        lastUpdatedByDeviceId: API_DEVICE_ID,
        lastModifiedTimestamp: now,
      });
    }
    const shiftDown = (parentId) => {
      for (const child of state.chains.filter((c) => c.linkedPreviousChainId === parentId)) {
        for (const s of state.slices.filter((x) => x.chainId === child.chainId && !x.isCompleted)) {
          const newDate = Number(s.scheduledDateEpochDay) + 1;
          updatedSliceMap.set(s.sliceId, {
            ...s,
            scheduledDateEpochDay: newDate,
            originalScheduledEpochDay: newDate,
            shiftLagCount: 0,
            lastUpdatedByDeviceId: API_DEVICE_ID,
            lastModifiedTimestamp: now,
          });
        }
        shiftDown(child.chainId);
      }
    };
    shiftDown(targetSlice.chainId);
  }

  const ops = Array.from(updatedSliceMap.values()).map((s) => ({
    type: 'set',
    path: `users/${uid}/slices/${s.sliceId}`,
    data: s,
  }));

  const affectedChainIds = new Set(Array.from(updatedSliceMap.values()).map((s) => s.chainId));
  for (const chain of state.chains.filter((c) => affectedChainIds.has(c.chainId))) {
    const chainSlices = state.slices
      .filter((s) => s.chainId === chain.chainId)
      .map((s) => updatedSliceMap.get(s.sliceId) || s);
    const reqShield = computeRequiredBossShield(chain, chainSlices, today);
    if (chain.bossBonusShieldHp !== reqShield) {
      ops.push({
        type: 'set',
        path: `users/${uid}/chains/${chain.chainId}`,
        data: { ...chain, bossBonusShieldHp: reqShield, lastUpdatedByDeviceId: API_DEVICE_ID, lastModifiedTimestamp: now },
      });
    }
  }

  await commitBatch(ops);
  return { pushedSlicesCount: updatedSliceMap.size };
}

export async function deleteSlice(sliceId) {
  const state = await getFullState();
  const { uid } = state;
  const targetSlice = state.slices.find((s) => s.sliceId === sliceId || s.sliceId.startsWith(sliceId));
  if (!targetSlice) throw new Error(`Slice "${sliceId}" not found.`);

  const parentChain = state.chains.find((c) => c.chainId === targetSlice.chainId);
  const chainSlices = state.slices.filter((s) => s.chainId === targetSlice.chainId);
  const customSubjectLink = state.sharedStores.chainLinks[targetSlice.chainId] || null;
  const today = todayEpochDay();
  const now = Date.now();

  if (targetSlice.isRetentionEcho || !parentChain) {
    await commitBatch([{ type: 'delete', path: `users/${uid}/slices/${targetSlice.sliceId}` }]);
    await mutateSharedStores(uid, (stores) => ({
      ...stores,
      deletedSliceIds: [...stores.deletedSliceIds, targetSlice.sliceId],
    }));
    return { deletedSliceId: targetSlice.sliceId, reindexedCount: 0, deletedParentChain: false };
  }

  const remainingCore = chainSlices
    .filter((s) => !s.isRetentionEcho && s.sliceId !== targetSlice.sliceId)
    .sort((a, b) => a.sliceNumber - b.sliceNumber);
  const remainingEchoes = chainSlices.filter((s) => s.isRetentionEcho);

  if (remainingCore.length === 0 && remainingEchoes.length === 0) {
    await deleteChain(parentChain.chainId);
    return { deletedSliceId: targetSlice.sliceId, reindexedCount: 0, deletedParentChain: true };
  }

  const customSub = customSubjectLink
    ? {
        id: customSubjectLink.customSubjectId,
        name: customSubjectLink.customSubjectName,
        shortCode: customSubjectLink.customShortCode,
        colorHex: customSubjectLink.customColorHex,
        isSinglePaperOnly: Boolean(customSubjectLink.isSinglePaperOnly),
      }
    : null;

  const newTotalDays = Math.max(1, remainingCore.length);
  const ops = [{ type: 'delete', path: `users/${uid}/slices/${targetSlice.sliceId}` }];

  const reindexed = remainingCore.map((s, idx) => {
    const newNum = idx + 1;
    const wasAfter = s.sliceNumber > targetSlice.sliceNumber;
    let updatedDate = Number(s.scheduledDateEpochDay);
    if (wasAfter && !s.isCompleted) {
      const pulled = updatedDate - 1;
      updatedDate = updatedDate >= today ? Math.max(today, pulled) : pulled;
    }
    const nextSlice = {
      ...s,
      sliceNumber: newNum,
      totalSlicesInChain: newTotalDays,
      displayTitle: formatSliceDisplayTitle({
        subjectId: parentChain.subject,
        paperId: parentChain.paper,
        chapterNumber: parentChain.chapterNumber,
        sliceNumber: newNum,
        chapterName: parentChain.chapterName,
        customSubject: customSub,
      }),
      shortBadge: formatShortBadge({
        subjectId: parentChain.subject,
        paperId: parentChain.paper,
        chapterNumber: parentChain.chapterNumber,
        sliceNumber: newNum,
        customSubject: customSub,
      }),
      phaseTag: String(s.phaseTag || '').toLowerCase().startsWith('light review')
        ? s.phaseTag
        : phaseTagForDay(parentChain.distributionCurve, newNum, newTotalDays),
      scheduledDateEpochDay: updatedDate,
      originalScheduledEpochDay: wasAfter && !s.isCompleted ? updatedDate : Number(s.originalScheduledEpochDay ?? updatedDate),
      lastUpdatedByDeviceId: API_DEVICE_ID,
      lastModifiedTimestamp: now,
    };
    ops.push({ type: 'set', path: `users/${uid}/slices/${nextSlice.sliceId}`, data: nextSlice });
    return nextSlice;
  });

  const allNextSlices = [...reindexed, ...remainingEchoes];
  const updatedChain = {
    ...parentChain,
    totalDays: newTotalDays,
    bossMaxHp: newTotalDays * 100,
    bossBonusShieldHp: computeRequiredBossShield({ ...parentChain, bossMaxHp: newTotalDays * 100 }, allNextSlices, today),
    isChainCompleted: reindexed.length === 0 || reindexed.every((s) => s.isCompleted),
    lastUpdatedByDeviceId: API_DEVICE_ID,
    lastModifiedTimestamp: now,
  };
  ops.push({ type: 'set', path: `users/${uid}/chains/${updatedChain.chainId}`, data: updatedChain });

  await commitBatch(ops);
  await mutateSharedStores(uid, (stores) => ({
    ...stores,
    deletedSliceIds: [...stores.deletedSliceIds, targetSlice.sliceId],
  }));

  return {
    deletedSliceId: targetSlice.sliceId,
    reindexedCount: remainingCore.filter((s) => s.sliceNumber > targetSlice.sliceNumber).length,
    deletedParentChain: false,
  };
}

// ============================================================================
// SCHEDULER ACTIONS (DOMINO SHIFT, CATCH UP, EBBINGHAUS ECHOES)
// ============================================================================

export async function dominoShift() {
  const state = await getFullState();
  const { uid } = state;
  const { updatedSlices, updatedChains, shiftedChainsCount } = computeDominoShiftUpdates(
    state.chains,
    state.slices,
    todayEpochDay(),
    API_DEVICE_ID,
    Date.now()
  );
  if (updatedSlices.length === 0 && updatedChains.length === 0) {
    return { shiftedSlicesCount: 0, shiftedChainsCount: 0 };
  }
  const ops = [
    ...updatedSlices.map((s) => ({ type: 'set', path: `users/${uid}/slices/${s.sliceId}`, data: s })),
    ...updatedChains.map((c) => ({ type: 'set', path: `users/${uid}/chains/${c.chainId}`, data: c })),
  ];
  await commitBatch(ops);
  return { shiftedSlicesCount: updatedSlices.length, shiftedChainsCount };
}

export async function catchUpAll() {
  const state = await getFullState();
  const { uid } = state;
  const { updatedSlices, updatedChains } = computeInstantCatchUpUpdates(
    state.chains,
    state.slices,
    todayEpochDay(),
    API_DEVICE_ID,
    Date.now()
  );
  if (updatedSlices.length === 0 && updatedChains.length === 0) {
    return { caughtUpSlicesCount: 0 };
  }
  const ops = [
    ...updatedSlices.map((s) => ({ type: 'set', path: `users/${uid}/slices/${s.sliceId}`, data: s })),
    ...updatedChains.map((c) => ({ type: 'set', path: `users/${uid}/chains/${c.chainId}`, data: c })),
  ];
  await commitBatch(ops);
  return { caughtUpSlicesCount: updatedSlices.length };
}

export async function spawnEchoes(chainId, confidenceRating = 'MEDIUM') {
  const state = await getFullState();
  const { uid } = state;
  const chain = state.chains.find((c) => c.chainId === chainId || c.chainId.startsWith(chainId));
  if (!chain) throw new Error(`Chain "${chainId}" not found.`);
  const raw = String(confidenceRating || 'MEDIUM').toUpperCase();
  const aliasMap = { HARD: 'BRUTAL', STRUGGLED: 'BRUTAL', MODERATE: 'MEDIUM', GOOD: 'MEDIUM', MASTERED: 'EASY' };
  const rating = aliasMap[raw] || raw;
  if (!CONFIDENCE_RATINGS[rating]) {
    throw new Error(`Invalid confidenceRating "${confidenceRating}". Use BRUTAL, MEDIUM, or EASY.`);
  }
  const customSubjectLink = state.sharedStores.chainLinks[chain.chainId] || null;
  const echoes = buildEbbinghausEchoSlices({
    chain,
    confidenceRating: rating,
    fromEpochDay: todayEpochDay(),
    customSubjectLink,
    deviceId: API_DEVICE_ID,
    now: Date.now(),
  });
  await commitBatch(echoes.map((e) => ({ type: 'set', path: `users/${uid}/slices/${e.sliceId}`, data: e })));
  return { chainId: chain.chainId, confidenceRating: rating, echoesCreated: echoes.length, echoes };
}

// ============================================================================
// CUSTOM SUBJECTS (ANDROID-SAFE VIA TOMBSTONE + FRESH UUID)
// ============================================================================

export async function listSubjects() {
  const state = await getFullState();
  const chainLinks = state.sharedStores.chainLinks || {};
  const builtIn = Object.values(HSC_SUBJECTS).map((s) => ({
    ...s,
    color: s.hexCss || colorHexToCss(s.colorHex),
    linkedChainsCount: state.chains.filter((c) => !chainLinks[c.chainId] && c.subject === s.id).length,
  }));
  const custom = state.sharedStores.customSubjects.map((cs) => ({
    ...cs,
    color: colorHexToCss(cs.colorHex),
    linkedChainsCount: state.chains.filter((c) => chainLinks[c.chainId]?.customSubjectId === cs.id).length,
  }));
  return { builtIn, custom };
}

export async function addCustomSubject({
  name,
  shortCode = '',
  color = null,
  colorHex = null,
  cognitiveCategory = 'BALANCED_CONCEPTUAL',
  isSinglePaperOnly = true,
}) {
  if (!name || !String(name).trim()) {
    throw new Error('Missing required field "name" for custom subject.');
  }
  const { uid } = await getAccessContext();
  const cleanName = String(name).trim();
  const cleanCode =
    String(shortCode || cleanName.slice(0, 4))
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 5) || 'SUB';
  const category = String(cognitiveCategory || 'BALANCED_CONCEPTUAL').toUpperCase();
  if (!COGNITIVE_CATEGORIES[category]) {
    throw new Error(`Invalid cognitiveCategory "${category}". Options: ${Object.keys(COGNITIVE_CATEGORIES).join(', ')}`);
  }

  const subjectObj = {
    id: generateUuid(),
    name: cleanName,
    shortCode: cleanCode,
    colorHex: resolveColorHexLong(colorHex ?? color),
    cognitiveCategory: category,
    isSinglePaperOnly: Boolean(isSinglePaperOnly),
    baseSubject: 'ICT',
  };

  await mutateSharedStores(uid, (stores) => ({
    ...stores,
    customSubjects: [...stores.customSubjects, subjectObj],
  }));

  return { ...subjectObj, color: colorHexToCss(subjectObj.colorHex) };
}

export async function editCustomSubject(subjectQuery, edits = {}, { recreateLinkedChains = true } = {}) {
  const state = await getFullState();
  const { uid } = state;
  const existing = resolveCustomSubject(subjectQuery, state.sharedStores.customSubjects);
  if (!existing) throw new Error(`Custom subject "${subjectQuery}" not found.`);

  const linkedChains = state.chains.filter(
    (c) => state.sharedStores.chainLinks[c.chainId]?.customSubjectId === existing.id
  );
  const shouldReplaceId = linkedChains.length === 0 || Boolean(recreateLinkedChains);
  const finalId = shouldReplaceId ? generateUuid() : existing.id;

  const cleanName = String(edits.name ?? existing.name).trim() || existing.name;
  const cleanCode =
    String(edits.shortCode ?? existing.shortCode)
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 5) || existing.shortCode;
  const category = String(edits.cognitiveCategory ?? existing.cognitiveCategory ?? 'BALANCED_CONCEPTUAL').toUpperCase();

  const subjectObj = {
    id: finalId,
    name: cleanName,
    shortCode: cleanCode,
    colorHex:
      edits.colorHex !== undefined || edits.color !== undefined
        ? resolveColorHexLong(edits.colorHex ?? edits.color)
        : Number(existing.colorHex),
    cognitiveCategory: COGNITIVE_CATEGORIES[category] ? category : existing.cognitiveCategory,
    isSinglePaperOnly: edits.isSinglePaperOnly !== undefined ? Boolean(edits.isSinglePaperOnly) : Boolean(existing.isSinglePaperOnly),
    baseSubject: 'ICT',
  };

  const now = Date.now();
  if (shouldReplaceId && linkedChains.length > 0) {
    const ops = [];
    const oldChainIds = [];
    const oldSliceIds = [];
    const newChainLinks = {};

    for (const oldChain of linkedChains) {
      const newChainId = generateUuid();
      oldChainIds.push(oldChain.chainId);
      const oldChainSlices = state.slices.filter((s) => s.chainId === oldChain.chainId);
      const paper = subjectObj.isSinglePaperOnly ? 'SINGLE' : oldChain.paper === 'SINGLE' ? 'FIRST_PAPER' : oldChain.paper;

      const clonedChain = {
        ...oldChain,
        chainId: newChainId,
        paper,
        lastUpdatedByDeviceId: API_DEVICE_ID,
        lastModifiedTimestamp: now,
      };
      ops.push({ type: 'set', path: `users/${uid}/chains/${newChainId}`, data: clonedChain });
      ops.push({ type: 'delete', path: `users/${uid}/chains/${oldChain.chainId}` });

      newChainLinks[newChainId] = {
        customSubjectId: subjectObj.id,
        customSubjectName: subjectObj.name,
        customShortCode: subjectObj.shortCode,
        customColorHex: subjectObj.colorHex,
        cognitiveCategory: subjectObj.cognitiveCategory,
        isSinglePaperOnly: subjectObj.isSinglePaperOnly,
      };

      for (const s of oldChainSlices) {
        oldSliceIds.push(s.sliceId);
        const newSliceId = generateUuid();
        const bnCh = toBanglaDigits(oldChain.chapterNumber);
        const clonedSlice = {
          ...s,
          sliceId: newSliceId,
          chainId: newChainId,
          displayTitle: s.isRetentionEcho
            ? `${subjectObj.name} • অধ্যায় ${bnCh}: ${oldChain.chapterName} (Echo +${s.echoIntervalDays || 3}d)`
            : formatSliceDisplayTitle({
                subjectId: clonedChain.subject,
                paperId: paper,
                chapterNumber: oldChain.chapterNumber,
                sliceNumber: s.sliceNumber,
                chapterName: oldChain.chapterName,
                customSubject: subjectObj,
              }),
          shortBadge: s.isRetentionEcho
            ? `${subjectObj.shortCode} Ch ${oldChain.chapterNumber} ⟳+${s.echoIntervalDays || 3}d`
            : formatShortBadge({
                subjectId: clonedChain.subject,
                paperId: paper,
                chapterNumber: oldChain.chapterNumber,
                sliceNumber: s.sliceNumber,
                customSubject: subjectObj,
              }),
          lastUpdatedByDeviceId: API_DEVICE_ID,
          lastModifiedTimestamp: now,
        };
        ops.push({ type: 'set', path: `users/${uid}/slices/${newSliceId}`, data: clonedSlice });
        ops.push({ type: 'delete', path: `users/${uid}/slices/${s.sliceId}` });
      }
    }

    await commitBatch(ops);
    await mutateSharedStores(uid, (stores) => {
      const nextSubs = stores.customSubjects.filter((s) => s.id !== existing.id);
      nextSubs.push(subjectObj);
      const nextLinks = { ...stores.chainLinks };
      for (const oc of oldChainIds) delete nextLinks[oc];
      Object.assign(nextLinks, newChainLinks);
      return {
        ...stores,
        customSubjects: nextSubs,
        chainLinks: nextLinks,
        deletedCustomSubjectIds: [...stores.deletedCustomSubjectIds, existing.id],
        deletedChainIds: [...stores.deletedChainIds, ...oldChainIds],
        deletedSliceIds: [...stores.deletedSliceIds, ...oldSliceIds],
      };
    });

    return {
      ...subjectObj,
      color: colorHexToCss(subjectObj.colorHex),
      recreatedChainsCount: oldChainIds.length,
    };
  }

  await mutateSharedStores(uid, (stores) => {
    const nextSubs = stores.customSubjects.filter((s) => s.id !== existing.id && s.id !== finalId);
    nextSubs.push(subjectObj);
    const nextLinks = { ...stores.chainLinks };
    if (!shouldReplaceId) {
      for (const [cid, link] of Object.entries(nextLinks)) {
        if (link.customSubjectId === existing.id) {
          nextLinks[cid] = {
            ...link,
            customSubjectName: subjectObj.name,
            customShortCode: subjectObj.shortCode,
            customColorHex: subjectObj.colorHex,
            cognitiveCategory: subjectObj.cognitiveCategory,
            isSinglePaperOnly: subjectObj.isSinglePaperOnly,
          };
        }
      }
    }
    return {
      ...stores,
      customSubjects: nextSubs,
      chainLinks: nextLinks,
      deletedCustomSubjectIds: shouldReplaceId
        ? [...stores.deletedCustomSubjectIds, existing.id]
        : stores.deletedCustomSubjectIds,
    };
  });

  return { ...subjectObj, color: colorHexToCss(subjectObj.colorHex), recreatedChainsCount: 0 };
}

export async function deleteCustomSubject(subjectQuery) {
  const state = await getFullState();
  const { uid } = state;
  const existing = resolveCustomSubject(subjectQuery, state.sharedStores.customSubjects);
  if (!existing) throw new Error(`Custom subject "${subjectQuery}" not found.`);

  await mutateSharedStores(uid, (stores) => {
    const nextSubs = stores.customSubjects.filter((s) => s.id !== existing.id);
    const nextLinks = {};
    for (const [cid, link] of Object.entries(stores.chainLinks)) {
      if (link.customSubjectId !== existing.id) nextLinks[cid] = link;
    }
    return {
      ...stores,
      customSubjects: nextSubs,
      chainLinks: nextLinks,
      deletedCustomSubjectIds: [...stores.deletedCustomSubjectIds, existing.id],
    };
  });

  return { deletedCustomSubjectId: existing.id, name: existing.name };
}

// ============================================================================
// BATCH EXAMS (ANDROID-SAFE VIA TOMBSTONE + FRESH UUID)
// ============================================================================

export async function listBatchExams({ includeCompleted = true } = {}) {
  const state = await getFullState();
  const today = state.todayEpochDay;
  let items = state.sharedStores.batchExams.map((e) => ({
    ...e,
    examDate: epochDayToIsoDate(e.examDateEpochDay),
    daysLeft: Number(e.examDateEpochDay) - today,
  }));
  if (!includeCompleted) {
    items = items.filter((e) => !e.isCompleted);
  }
  return items.sort((a, b) => Number(a.isCompleted) - Number(b.isCompleted) || a.examDateEpochDay - b.examDateEpochDay);
}

export async function addBatchExam(input, editingOldExamId = null) {
  const { uid } = await getAccessContext();
  const today = todayEpochDay();
  const examDateEpochDay = parseDateInput(input.examDate ?? input.date ?? input.examDateEpochDay, today + 5);
  const daysLeft = Math.max(0, examDateEpochDay - today);
  const formatMode = String(input.examFormatMode || input.format || 'MCQ_AND_CQ_BOTH').toUpperCase();
  if (!EXAM_FORMAT_MODES[formatMode]) {
    throw new Error(`Invalid examFormatMode "${formatMode}". Options: ${Object.keys(EXAM_FORMAT_MODES).join(', ')}`);
  }
  const mcqCount = formatMode === 'CQ_ONLY' ? 0 : Math.max(0, Number(input.mcqCount ?? input.mcq ?? 25));
  const cqCount = formatMode === 'MCQ_ONLY' ? 0 : Math.max(0, Number(input.cqCount ?? input.cq ?? 3));
  const subjectName = String(input.subjectName ?? input.subject ?? 'Physics').trim();

  const evalResult = computeLocalBatchExamEvaluation({
    subjectName,
    examFormatMode: formatMode,
    mcqCount,
    cqCount,
    daysLeft,
  });

  const record = {
    examId: generateUuid(),
    batchOrCoachingName: String(input.batchOrCoachingName ?? input.batch ?? 'Private Batch').trim(),
    subjectName,
    paperName: String(input.paperName ?? input.paper ?? '1st Paper').trim(),
    chapterNumbersAndTitles: String(input.chapterNumbersAndTitles ?? input.chapters ?? 'Ch 1').trim(),
    examDateEpochDay,
    createdAtEpochDay: Number(input.createdAtEpochDay ?? today),
    examFormatMode: formatMode,
    mcqCount,
    cqCount,
    aiDifficultyScore: Number(input.aiDifficultyScore ?? evalResult.difficultyScore),
    aiDifficultyLabel: input.aiDifficultyLabel || evalResult.difficultyLabel,
    aiEstimatedTotalStudyHours: Number(input.aiEstimatedTotalStudyHours ?? evalResult.estimatedTotalStudyHours),
    aiImportanceScore: Number(input.aiImportanceScore ?? evalResult.importanceScore),
    aiPrepStrategyAdvice: input.aiPrepStrategyAdvice || evalResult.prepStrategyAdvice,
    studyHoursLogged: Number(input.studyHoursLogged || 0),
    isCompleted: Boolean(input.isCompleted || false),
  };

  await mutateSharedStores(uid, (stores) => {
    const filtered = editingOldExamId ? stores.batchExams.filter((e) => e.examId !== editingOldExamId) : stores.batchExams;
    return {
      ...stores,
      batchExams: [record, ...filtered],
      deletedBatchExamIds: editingOldExamId
        ? [...stores.deletedBatchExamIds, editingOldExamId]
        : stores.deletedBatchExamIds,
    };
  });

  return { ...record, examDate: epochDayToIsoDate(record.examDateEpochDay) };
}

export async function editBatchExam(examId, edits = {}) {
  const state = await getFullState();
  const existing = state.sharedStores.batchExams.find((e) => e.examId === examId || e.examId.startsWith(examId));
  if (!existing) throw new Error(`Batch exam "${examId}" not found.`);
  return addBatchExam(
    {
      ...existing,
      ...edits,
      examDateEpochDay:
        edits.examDate !== undefined || edits.date !== undefined || edits.examDateEpochDay !== undefined
          ? parseDateInput(edits.examDate ?? edits.date ?? edits.examDateEpochDay, existing.examDateEpochDay)
          : existing.examDateEpochDay,
    },
    existing.examId
  );
}

export async function updateBatchExamProgress(examId, { deltaHours = 0, isCompleted = undefined } = {}) {
  const state = await getFullState();
  const { uid } = state;
  const existing = state.sharedStores.batchExams.find((e) => e.examId === examId || e.examId.startsWith(examId));
  if (!existing) throw new Error(`Batch exam "${examId}" not found.`);

  const nextHours = Math.max(0, Number(existing.studyHoursLogged || 0) + Number(deltaHours || 0));
  const nextCompleted = isCompleted !== undefined ? Boolean(isCompleted) : Boolean(existing.isCompleted);

  // Android's mergeBatchExams uses maxOf(hours) and (l.isCompleted || c.isCompleted).
  // If decreasing hours or reopening a completed exam, rotate UUID + tombstone so Android syncs the reduction!
  const needsUuidRotation =
    nextHours < Number(existing.studyHoursLogged || 0) || (existing.isCompleted && !nextCompleted);

  if (needsUuidRotation) {
    return editBatchExam(existing.examId, {
      studyHoursLogged: nextHours,
      isCompleted: nextCompleted,
    });
  }

  let updated = null;
  await mutateSharedStores(uid, (stores) => ({
    ...stores,
    batchExams: stores.batchExams.map((e) => {
      if (e.examId !== existing.examId) return e;
      updated = { ...e, studyHoursLogged: nextHours, isCompleted: nextCompleted };
      return updated;
    }),
  }));
  return { ...updated, examDate: epochDayToIsoDate(updated.examDateEpochDay) };
}

export async function deleteBatchExam(examId) {
  const state = await getFullState();
  const { uid } = state;
  const existing = state.sharedStores.batchExams.find((e) => e.examId === examId || e.examId.startsWith(examId));
  if (!existing) throw new Error(`Batch exam "${examId}" not found.`);

  await mutateSharedStores(uid, (stores) => ({
    ...stores,
    batchExams: stores.batchExams.filter((e) => e.examId !== existing.examId),
    deletedBatchExamIds: [...stores.deletedBatchExamIds, existing.examId],
  }));

  return { deletedBatchExamId: existing.examId, subjectName: existing.subjectName };
}

export async function createPrepSlicesForBatchExam(examId) {
  const state = await getFullState();
  const exam = state.sharedStores.batchExams.find((e) => e.examId === examId || e.examId.startsWith(examId));
  if (!exam) throw new Error(`Batch exam "${examId}" not found.`);

  const today = todayEpochDay();
  const daysUntil = Number(exam.examDateEpochDay) - today;
  const totalDays = daysUntil <= 0 ? 1 : Math.max(1, Math.min(14, daysUntil));
  const match = String(exam.chapterNumbersAndTitles || '').match(/\b(\d+)\b/);
  const chapterNumber = match ? Number(match[1]) : 1;

  const customSub = resolveCustomSubject(exam.subjectName, state.sharedStores.customSubjects);
  const paperStr = String(exam.paperName || '').toLowerCase();
  const paper = paperStr.includes('2') ? 'SECOND_PAPER' : paperStr.includes('1') ? 'FIRST_PAPER' : 'SINGLE';
  const formatSummary =
    exam.examFormatMode === 'MCQ_ONLY'
      ? `${exam.mcqCount} MCQ`
      : exam.examFormatMode === 'CQ_ONLY'
        ? `${exam.cqCount} CQ`
        : `${exam.mcqCount} MCQ + ${exam.cqCount} CQ`;

  return addChain({
    subject: customSub ? undefined : resolveBuiltInSubjectId(exam.subjectName) || 'PHYSICS',
    customSubjectId: customSub?.id,
    paper,
    chapterNumber,
    chapterName: `[🎯 EXAM PREP: ${formatSummary}] ${exam.chapterNumbersAndTitles}`,
    totalDays,
    startDateEpochDay: today,
    distributionCurve: 'CONCEPT_TO_PROBLEM',
    dailyProblemTarget: Math.max(5, Math.min(30, Math.floor((exam.mcqCount || 20) / totalDays))),
    energyLevel: 'HIGH_FOCUS',
  });
}

// ============================================================================
// EXAM COUNTDOWNS (ANDROID-SAFE VIA TOMBSTONE + FRESH UUID)
// ============================================================================

export async function listCountdowns() {
  const state = await getFullState();
  const today = state.todayEpochDay;
  return state.exams
    .map((e) => ({
      ...e,
      targetDate: epochDayToIsoDate(e.targetDateEpochDay),
      daysLeft: Number(e.targetDateEpochDay) - today,
    }))
    .sort((a, b) => Number(b.isPrimaryPinned) - Number(a.isPrimaryPinned) || a.targetDateEpochDay - b.targetDateEpochDay);
}

export async function addCountdown({ examTitle, title, targetDate, date, targetDateEpochDay, isPrimaryPinned = true }, editingOldExamId = null) {
  const state = await getFullState();
  const { uid } = state;
  const now = Date.now();
  const cleanTitle = String(examTitle ?? title ?? '').trim();
  if (!cleanTitle) throw new Error('Missing required field "examTitle" (or "title").');

  const targetEpoch = parseDateInput(targetDate ?? date ?? targetDateEpochDay, todayEpochDay() + 30);
  const newExamId = generateUuid();
  const newExam = {
    examId: newExamId,
    examTitle: cleanTitle,
    targetDateEpochDay: targetEpoch,
    createdAtEpochDay: todayEpochDay(),
    isPrimaryPinned: Boolean(isPrimaryPinned),
    lastUpdatedByDeviceId: API_DEVICE_ID,
    lastModifiedTimestamp: now,
  };

  const ops = [{ type: 'set', path: `users/${uid}/exam_countdowns/${newExamId}`, data: newExam }];
  if (editingOldExamId) {
    ops.push({ type: 'delete', path: `users/${uid}/exam_countdowns/${editingOldExamId}` });
  }
  if (newExam.isPrimaryPinned) {
    for (const ex of state.exams) {
      if (ex.examId !== editingOldExamId && ex.isPrimaryPinned) {
        ops.push({
          type: 'set',
          path: `users/${uid}/exam_countdowns/${ex.examId}`,
          data: { ...ex, isPrimaryPinned: false, lastUpdatedByDeviceId: API_DEVICE_ID, lastModifiedTimestamp: now },
        });
      }
    }
  }

  await commitBatch(ops);
  if (editingOldExamId) {
    await mutateSharedStores(uid, (stores) => ({
      ...stores,
      deletedExamCountdownIds: [...stores.deletedExamCountdownIds, editingOldExamId],
    }));
  }

  return { ...newExam, targetDate: epochDayToIsoDate(newExam.targetDateEpochDay) };
}

export async function editCountdown(examId, edits = {}) {
  const state = await getFullState();
  const existing = state.exams.find((e) => e.examId === examId || e.examId.startsWith(examId));
  if (!existing) throw new Error(`Exam countdown "${examId}" not found.`);
  return addCountdown(
    {
      examTitle: edits.examTitle ?? edits.title ?? existing.examTitle,
      targetDateEpochDay:
        edits.targetDate !== undefined || edits.date !== undefined || edits.targetDateEpochDay !== undefined
          ? parseDateInput(edits.targetDate ?? edits.date ?? edits.targetDateEpochDay, existing.targetDateEpochDay)
          : existing.targetDateEpochDay,
      isPrimaryPinned: edits.isPrimaryPinned !== undefined ? Boolean(edits.isPrimaryPinned) : Boolean(existing.isPrimaryPinned),
    },
    existing.examId
  );
}

export async function pinCountdown(examId) {
  const state = await getFullState();
  const { uid } = state;
  const target = state.exams.find((e) => e.examId === examId || e.examId.startsWith(examId));
  if (!target) throw new Error(`Exam countdown "${examId}" not found.`);

  const now = Date.now();
  const ops = state.exams.map((ex) => ({
    type: 'set',
    path: `users/${uid}/exam_countdowns/${ex.examId}`,
    data: { ...ex, isPrimaryPinned: ex.examId === target.examId, lastUpdatedByDeviceId: API_DEVICE_ID, lastModifiedTimestamp: now },
  }));
  await commitBatch(ops);
  return { pinnedExamId: target.examId, examTitle: target.examTitle };
}

export async function deleteCountdown(examId) {
  const state = await getFullState();
  const { uid } = state;
  const target = state.exams.find((e) => e.examId === examId || e.examId.startsWith(examId));
  if (!target) throw new Error(`Exam countdown "${examId}" not found.`);

  await commitBatch([{ type: 'delete', path: `users/${uid}/exam_countdowns/${target.examId}` }]);
  await mutateSharedStores(uid, (stores) => ({
    ...stores,
    deletedExamCountdownIds: [...stores.deletedExamCountdownIds, target.examId],
  }));
  return { deletedExamId: target.examId, examTitle: target.examTitle };
}

// ============================================================================
// BACKUP EXPORT
// ============================================================================

export async function exportBackup() {
  const state = await getFullState();
  return {
    backupVersion: 2,
    exportTimestamp: Date.now(),
    appVersion: 'antigravity-api-1.0.0',
    userStats: state.userStats,
    chains: state.chains,
    slices: state.slices,
    exams: state.exams,
    neuroSessions: state.neuroSessions,
    customSubjectsJson: JSON.stringify(state.sharedStores.customSubjects || []),
    chainLinksJson: JSON.stringify(state.sharedStores.chainLinks || {}),
    batchExamsJson: JSON.stringify(state.sharedStores.batchExams || []),
  };
}
