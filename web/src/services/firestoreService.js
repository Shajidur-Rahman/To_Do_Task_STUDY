import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  runTransaction,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase';
import {
  HSC_PAPERS,
  HSC_SUBJECTS,
  MAX_TOMBSTONES,
  buildEbbinghausEchoSlices,
  buildStructuredTopicChain,
  computeDominoShiftUpdates,
  computeInstantCatchUpUpdates,
  computeLocalBatchExamEvaluation,
  computeRequiredBossShield,
  formatShortBadge,
  formatSliceDisplayTitle,
  generateUuid,
  normalizeSharedStores,
  phaseTagForDay,
  serializeSharedStores,
  toBanglaDigits,
  todayEpochDay,
} from '@shared/chronos-core.mjs';

const DEVICE_ID_STORAGE_KEY = 'chronos_web_device_id';
const BATCH_CHUNK_SIZE = 400;

export function getWebDeviceId() {
  let id = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
  if (!id) {
    id = `web-pc-${generateUuid()}`;
    localStorage.setItem(DEVICE_ID_STORAGE_KEY, id);
  }
  return id;
}

async function commitChunked(ops) {
  for (let i = 0; i < ops.length; i += BATCH_CHUNK_SIZE) {
    const chunk = ops.slice(i, i + BATCH_CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const op of chunk) {
      if (op.type === 'set') {
        batch.set(op.ref, op.data, { merge: true });
      } else if (op.type === 'delete') {
        batch.delete(op.ref);
      }
    }
    await batch.commit();
  }
}

async function mutateSharedStores(uid, mutator) {
  const sharedRef = doc(db, 'users', uid, 'meta', 'shared_stores');
  const deviceId = getWebDeviceId();
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(sharedRef);
    const current = normalizeSharedStores(snap.exists() ? snap.data() : {});
    const next = mutator(current) || current;
    const payload = serializeSharedStores(next, deviceId, Date.now());
    tx.set(sharedRef, payload, { merge: true });
    return next;
  });
}

async function awardUserXp(uid, xpDelta) {
  if (!xpDelta) return;
  const statsRef = doc(db, 'users', uid, 'meta', 'user_stats');
  const deviceId = getWebDeviceId();
  const today = todayEpochDay();
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(statsRef);
    const cur = snap.exists()
      ? snap.data()
      : { id: 1, totalXp: 0, currentLevel: 1, streakDays: 0, lastStudyEpochDay: null };
    const newXp = Math.max(0, Number(cur.totalXp || 0) + xpDelta);
    const newLevel = Math.floor(newXp / 500) + 1;
    let streakDays = Number(cur.streakDays || 0);
    let lastStudyEpochDay = cur.lastStudyEpochDay ?? null;
    if (xpDelta > 0) {
      if (lastStudyEpochDay == null) streakDays = 1;
      else if (Number(lastStudyEpochDay) === today) streakDays = Math.max(1, streakDays);
      else if (Number(lastStudyEpochDay) === today - 1) streakDays += 1;
      else streakDays = 1;
      lastStudyEpochDay = today;
    }
    tx.set(
      statsRef,
      {
        id: 1,
        totalXp: newXp,
        currentLevel: newLevel,
        streakDays,
        lastStudyEpochDay,
        lastUpdatedByDeviceId: deviceId,
        lastModifiedTimestamp: Date.now(),
      },
      { merge: true }
    );
  });
}

export function subscribeToUserData(uid, callbacks) {
  const unsubs = [];
  const userRef = doc(db, 'users', uid);

  unsubs.push(
    onSnapshot(
      collection(userRef, 'chains'),
      (snap) => {
        const list = snap.docs.map((d) => ({ ...d.data(), chainId: d.data().chainId || d.id }));
        callbacks.onChains(list);
      },
      callbacks.onError
    )
  );

  unsubs.push(
    onSnapshot(
      collection(userRef, 'slices'),
      (snap) => {
        const list = snap.docs.map((d) => ({ ...d.data(), sliceId: d.data().sliceId || d.id }));
        callbacks.onSlices(list);
      },
      callbacks.onError
    )
  );

  unsubs.push(
    onSnapshot(
      collection(userRef, 'exam_countdowns'),
      (snap) => {
        const list = snap.docs.map((d) => ({ ...d.data(), examId: d.data().examId || d.id }));
        callbacks.onExams(list);
      },
      callbacks.onError
    )
  );

  unsubs.push(
    onSnapshot(
      collection(userRef, 'neuro_sessions'),
      (snap) => {
        const list = snap.docs.map((d) => ({ ...d.data(), sessionId: d.data().sessionId || d.id }));
        callbacks.onNeuroSessions(list);
      },
      callbacks.onError
    )
  );

  unsubs.push(
    onSnapshot(
      doc(userRef, 'meta', 'user_stats'),
      (snap) => {
        callbacks.onUserStats(
          snap.exists()
            ? snap.data()
            : { id: 1, totalXp: 0, currentLevel: 1, streakDays: 0, lastStudyEpochDay: null }
        );
      },
      callbacks.onError
    )
  );

  unsubs.push(
    onSnapshot(
      doc(userRef, 'meta', 'shared_stores'),
      (snap) => {
        callbacks.onSharedStores(normalizeSharedStores(snap.exists() ? snap.data() : {}));
      },
      callbacks.onError
    )
  );

  return () => unsubs.forEach((u) => u());
}

export async function createTopicChain(uid, params) {
  const deviceId = getWebDeviceId();
  const now = Date.now();
  const { chain, slices, customSubjectLink } = buildStructuredTopicChain({
    ...params,
    deviceId,
    now,
  });

  const ops = [
    { type: 'set', ref: doc(db, 'users', uid, 'chains', chain.chainId), data: chain },
    ...slices.map((s) => ({
      type: 'set',
      ref: doc(db, 'users', uid, 'slices', s.sliceId),
      data: s,
    })),
  ];

  await commitChunked(ops);

  if (customSubjectLink) {
    await mutateSharedStores(uid, (stores) => ({
      ...stores,
      chainLinks: {
        ...stores.chainLinks,
        [chain.chainId]: customSubjectLink,
      },
    }));
  }

  return { chain, slices };
}

export async function updateTopicChain(uid, existingChain, existingSlices, edits, customSubjectLink = null) {
  const deviceId = getWebDeviceId();
  const now = Date.now();
  const today = todayEpochDay();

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

  const subject = edits.subject || existingChain.subject;
  const isSingle = customSub ? Boolean(customSub.isSinglePaperOnly) : HSC_SUBJECTS[subject]?.isSinglePaperOnly;
  const paper = isSingle ? 'SINGLE' : edits.paper || existingChain.paper;
  const chapterNumber = Math.max(1, Math.min(15, Number(edits.chapterNumber ?? existingChain.chapterNumber)));
  const chapterName = (edits.chapterName ?? existingChain.chapterName).trim();
  const newTotalDays = Math.max(1, Math.min(15, Number(edits.totalDays ?? existingChain.totalDays)));
  const distributionCurve = edits.distributionCurve || existingChain.distributionCurve;
  const energyLevel = edits.energyLevel || existingChain.energyLevel;
  const dailyProblemTarget = Math.max(0, Math.min(30, Number(edits.dailyProblemTarget ?? existingChain.dailyProblemTarget)));
  const linkedPreviousChainId =
    edits.linkedPreviousChainId !== undefined ? edits.linkedPreviousChainId || null : existingChain.linkedPreviousChainId || null;

  const coreSlices = existingSlices
    .filter((s) => !s.isRetentionEcho)
    .sort((a, b) => a.sliceNumber - b.sliceNumber);

  const ops = [];
  const removedSliceIds = [];
  const updatedCore = [];
  const baseStartEpoch =
    edits.startDateEpochDay != null
      ? Number(edits.startDateEpochDay)
      : coreSlices[0]?.scheduledDateEpochDay ?? today;

  // Keep/update up to newTotalDays
  for (let i = 0; i < newTotalDays; i++) {
    const dayIndex = i + 1;
    const existing = coreSlices[i];
    const scheduledEpoch =
      edits.rescheduleFromStartDate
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
          originalScheduledEpochDay: edits.rescheduleFromStartDate
            ? scheduledEpoch
            : Number(existing.originalScheduledEpochDay ?? scheduledEpoch),
          shiftLagCount: edits.rescheduleFromStartDate ? 0 : Number(existing.shiftLagCount || 0),
          problemsTarget: edits.applyProblemTargetToSlices ? dailyProblemTarget : Number(existing.problemsTarget),
          lastUpdatedByDeviceId: deviceId,
          lastModifiedTimestamp: now,
        }
      : {
          sliceId: generateUuid(),
          chainId: existingChain.chainId,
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
          lastUpdatedByDeviceId: deviceId,
          lastModifiedTimestamp: now,
        };

    updatedCore.push(nextSlice);
    ops.push({ type: 'set', ref: doc(db, 'users', uid, 'slices', nextSlice.sliceId), data: nextSlice });
  }

  // Delete excess slices if totalDays shrunk
  if (coreSlices.length > newTotalDays) {
    for (let i = newTotalDays; i < coreSlices.length; i++) {
      removedSliceIds.push(coreSlices[i].sliceId);
      ops.push({ type: 'delete', ref: doc(db, 'users', uid, 'slices', coreSlices[i].sliceId) });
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
    lastUpdatedByDeviceId: deviceId,
    lastModifiedTimestamp: now,
  };

  ops.unshift({ type: 'set', ref: doc(db, 'users', uid, 'chains', updatedChain.chainId), data: updatedChain });
  await commitChunked(ops);

  if (removedSliceIds.length > 0) {
    await mutateSharedStores(uid, (stores) => ({
      ...stores,
      deletedSliceIds: [...stores.deletedSliceIds, ...removedSliceIds],
    }));
  }

  return updatedChain;
}

export async function updateSingleSlice(uid, slice, edits, parentChain, allChainSlices) {
  const deviceId = getWebDeviceId();
  const now = Date.now();
  const today = todayEpochDay();

  const dateChanged =
    edits.scheduledDateEpochDay != null && Number(edits.scheduledDateEpochDay) !== Number(slice.scheduledDateEpochDay);
  const nextScheduled =
    edits.scheduledDateEpochDay != null ? Number(edits.scheduledDateEpochDay) : Number(slice.scheduledDateEpochDay);
  const nextTarget = Math.max(0, Math.min(30, Number(edits.problemsTarget ?? slice.problemsTarget)));
  const nextCompletedCount = Math.max(0, Number(edits.problemsCompleted ?? slice.problemsCompleted));
  const nextIsCompleted = edits.isCompleted !== undefined ? Boolean(edits.isCompleted) : Boolean(slice.isCompleted);

  const updatedSlice = {
    ...slice,
    displayTitle: (edits.displayTitle ?? slice.displayTitle).trim() || slice.displayTitle,
    phaseTag: (edits.phaseTag ?? slice.phaseTag).trim() || slice.phaseTag,
    scheduledDateEpochDay: nextScheduled,
    originalScheduledEpochDay: dateChanged ? nextScheduled : Number(slice.originalScheduledEpochDay ?? nextScheduled),
    shiftLagCount: dateChanged ? 0 : Number(slice.shiftLagCount || 0),
    problemsTarget: nextTarget,
    problemsCompleted: nextIsCompleted ? Math.max(nextCompletedCount, nextTarget) : nextCompletedCount,
    isCompleted: nextIsCompleted,
    completedAtTimestamp: nextIsCompleted ? slice.completedAtTimestamp || now : null,
    sliceEnergyOverride: edits.sliceEnergyOverride !== undefined ? edits.sliceEnergyOverride || null : slice.sliceEnergyOverride ?? null,
    xpMultiplier: Math.max(1, Number(edits.xpMultiplier ?? slice.xpMultiplier ?? 1)),
    lastUpdatedByDeviceId: deviceId,
    lastModifiedTimestamp: now,
  };

  const ops = [{ type: 'set', ref: doc(db, 'users', uid, 'slices', slice.sliceId), data: updatedSlice }];

  if (parentChain) {
    const nextChainSlices = (allChainSlices || []).map((s) => (s.sliceId === slice.sliceId ? updatedSlice : s));
    const coreSlices = nextChainSlices.filter((s) => !s.isRetentionEcho);
    const allCoreCompleted = coreSlices.length > 0 && coreSlices.every((s) => s.isCompleted);
    const nextShield = computeRequiredBossShield(parentChain, nextChainSlices, today);
    if (
      parentChain.isChainCompleted !== allCoreCompleted ||
      parentChain.bossBonusShieldHp !== nextShield
    ) {
      ops.push({
        type: 'set',
        ref: doc(db, 'users', uid, 'chains', parentChain.chainId),
        data: {
          ...parentChain,
          isChainCompleted: allCoreCompleted,
          bossBonusShieldHp: nextShield,
          lastUpdatedByDeviceId: deviceId,
          lastModifiedTimestamp: now,
        },
      });
    }
  }

  await commitChunked(ops);
  return updatedSlice;
}

export async function toggleSliceCompletion(uid, slice, parentChain, allChainSlices) {
  const now = Date.now();
  const mult = Number(slice.xpMultiplier || 1);
  if (!slice.isCompleted) {
    const remainingProbXp = Math.max(0, Number(slice.problemsTarget) - Number(slice.problemsCompleted)) * 10;
    const baseXp = (50 + remainingProbXp) * mult;
    const coreAfter = (allChainSlices || [])
      .filter((s) => !s.isRetentionEcho)
      .map((s) => (s.sliceId === slice.sliceId ? { ...s, isCompleted: true } : s));
    const allCoreDone = coreAfter.length > 0 && coreAfter.every((s) => s.isCompleted);
    const bossBonus = allCoreDone && parentChain && !parentChain.isChainCompleted ? 100 : 0;
    const didConquerFinalCore =
      !slice.isRetentionEcho &&
      allCoreDone &&
      parentChain &&
      !parentChain.isChainCompleted &&
      (allChainSlices || []).every((s) => !s.isRetentionEcho);

    await updateSingleSlice(
      uid,
      slice,
      {
        isCompleted: true,
        problemsCompleted: Math.max(Number(slice.problemsCompleted), Number(slice.problemsTarget)),
      },
      parentChain,
      allChainSlices
    );
    await awardUserXp(uid, baseXp + bossBonus);
    return { completed: true, xpDelta: baseXp + bossBonus, didConquerFinalCore };
  } else {
    const reopenedChain = Boolean(parentChain?.isChainCompleted && !slice.isRetentionEcho);
    await updateSingleSlice(uid, slice, { isCompleted: false }, parentChain, allChainSlices);
    const deduction = 50 * mult + (reopenedChain ? 100 : 0);
    await awardUserXp(uid, -deduction);
    return { completed: false, xpDelta: -deduction, didConquerFinalCore: false };
  }
}

export async function adjustProblemCounter(uid, slice, delta, parentChain, allChainSlices) {
  if (slice.isCompleted) return slice;
  const cur = Number(slice.problemsCompleted || 0);
  const target = Number(slice.problemsTarget || 0);
  const next = delta > 0 ? (target > 0 ? Math.min(target, cur + 1) : cur + 1) : Math.max(0, cur - 1);
  if (next === cur) return slice;

  const updated = await updateSingleSlice(uid, slice, { problemsCompleted: next }, parentChain, allChainSlices);
  if (next > cur) {
    await awardUserXp(uid, 10 * Number(slice.xpMultiplier || 1));
  }
  return updated;
}

export async function deleteEntireChain(uid, chainId, chainSlices = []) {
  const sliceIds = chainSlices.map((s) => s.sliceId);
  const ops = [
    { type: 'delete', ref: doc(db, 'users', uid, 'chains', chainId) },
    ...sliceIds.map((sid) => ({ type: 'delete', ref: doc(db, 'users', uid, 'slices', sid) })),
  ];
  await commitChunked(ops);

  await mutateSharedStores(uid, (stores) => {
    const nextLinks = { ...stores.chainLinks };
    delete nextLinks[chainId];
    return {
      ...stores,
      chainLinks: nextLinks,
      deletedChainIds: [...stores.deletedChainIds, chainId],
      deletedSliceIds: [...stores.deletedSliceIds, ...sliceIds],
    };
  });
}

export async function deleteSingleSliceAndReindex(uid, targetSlice, parentChain, chainSlices, customSubjectLink = null) {
  const deviceId = getWebDeviceId();
  const now = Date.now();
  const today = todayEpochDay();

  if (targetSlice.isRetentionEcho) {
    await commitChunked([{ type: 'delete', ref: doc(db, 'users', uid, 'slices', targetSlice.sliceId) }]);
    await mutateSharedStores(uid, (stores) => ({
      ...stores,
      deletedSliceIds: [...stores.deletedSliceIds, targetSlice.sliceId],
    }));
    return 0;
  }

  const remainingCore = chainSlices
    .filter((s) => !s.isRetentionEcho && s.sliceId !== targetSlice.sliceId)
    .sort((a, b) => a.sliceNumber - b.sliceNumber);
  const remainingEchoes = chainSlices.filter((s) => s.isRetentionEcho);

  if (remainingCore.length === 0 && remainingEchoes.length === 0) {
    await deleteEntireChain(uid, parentChain.chainId, chainSlices);
    return 0;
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
  const ops = [{ type: 'delete', ref: doc(db, 'users', uid, 'slices', targetSlice.sliceId) }];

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
      lastUpdatedByDeviceId: deviceId,
      lastModifiedTimestamp: now,
    };
    ops.push({ type: 'set', ref: doc(db, 'users', uid, 'slices', nextSlice.sliceId), data: nextSlice });
    return nextSlice;
  });

  const allNextSlices = [...reindexed, ...remainingEchoes];
  const updatedChain = {
    ...parentChain,
    totalDays: newTotalDays,
    bossMaxHp: newTotalDays * 100,
    bossBonusShieldHp: computeRequiredBossShield({ ...parentChain, bossMaxHp: newTotalDays * 100 }, allNextSlices, today),
    isChainCompleted: reindexed.length === 0 || reindexed.every((s) => s.isCompleted),
    lastUpdatedByDeviceId: deviceId,
    lastModifiedTimestamp: now,
  };
  ops.push({ type: 'set', ref: doc(db, 'users', uid, 'chains', updatedChain.chainId), data: updatedChain });

  await commitChunked(ops);
  await mutateSharedStores(uid, (stores) => ({
    ...stores,
    deletedSliceIds: [...stores.deletedSliceIds, targetSlice.sliceId],
  }));

  return remainingCore.filter((s) => s.sliceNumber > targetSlice.sliceNumber).length;
}

export async function pushSlicePlusOneDay(uid, targetSlice, allChains, allSlices) {
  const deviceId = getWebDeviceId();
  const now = Date.now();
  const today = todayEpochDay();

  const updatedSliceMap = new Map();
  if (targetSlice.isRetentionEcho) {
    const newDate = Number(targetSlice.scheduledDateEpochDay) + 1;
    updatedSliceMap.set(targetSlice.sliceId, {
      ...targetSlice,
      scheduledDateEpochDay: newDate,
      originalScheduledEpochDay: newDate,
      shiftLagCount: 0,
      lastUpdatedByDeviceId: deviceId,
      lastModifiedTimestamp: now,
    });
  } else {
    const chainSlices = allSlices
      .filter((s) => s.chainId === targetSlice.chainId && !s.isCompleted && !s.isRetentionEcho && s.sliceNumber >= targetSlice.sliceNumber)
      .sort((a, b) => a.sliceNumber - b.sliceNumber);
    for (const s of chainSlices) {
      const newDate = Number(s.scheduledDateEpochDay) + 1;
      updatedSliceMap.set(s.sliceId, {
        ...s,
        scheduledDateEpochDay: newDate,
        originalScheduledEpochDay: newDate,
        shiftLagCount: 0,
        lastUpdatedByDeviceId: deviceId,
        lastModifiedTimestamp: now,
      });
    }
    // Shift downstream linked chains recursively
    const shiftDown = (parentId) => {
      for (const child of allChains.filter((c) => c.linkedPreviousChainId === parentId)) {
        for (const s of allSlices.filter((x) => x.chainId === child.chainId && !x.isCompleted)) {
          const newDate = Number(s.scheduledDateEpochDay) + 1;
          updatedSliceMap.set(s.sliceId, {
            ...s,
            scheduledDateEpochDay: newDate,
            originalScheduledEpochDay: newDate,
            shiftLagCount: 0,
            lastUpdatedByDeviceId: deviceId,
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
    ref: doc(db, 'users', uid, 'slices', s.sliceId),
    data: s,
  }));

  // Refresh shields on affected chains
  const affectedChainIds = new Set(Array.from(updatedSliceMap.values()).map((s) => s.chainId));
  for (const chain of allChains.filter((c) => affectedChainIds.has(c.chainId))) {
    const chainSlices = allSlices
      .filter((s) => s.chainId === chain.chainId)
      .map((s) => updatedSliceMap.get(s.sliceId) || s);
    const reqShield = computeRequiredBossShield(chain, chainSlices, today);
    if (chain.bossBonusShieldHp !== reqShield) {
      ops.push({
        type: 'set',
        ref: doc(db, 'users', uid, 'chains', chain.chainId),
        data: { ...chain, bossBonusShieldHp: reqShield, lastUpdatedByDeviceId: deviceId, lastModifiedTimestamp: now },
      });
    }
  }

  await commitChunked(ops);
  return updatedSliceMap.size;
}

export async function executeGlobalDominoShift(uid, allChains, allSlices) {
  const deviceId = getWebDeviceId();
  const { updatedSlices, updatedChains, shiftedChainsCount } = computeDominoShiftUpdates(
    allChains,
    allSlices,
    todayEpochDay(),
    deviceId,
    Date.now()
  );
  if (updatedSlices.length === 0 && updatedChains.length === 0) {
    return { shiftedSlicesCount: 0, shiftedChainsCount: 0 };
  }
  const ops = [
    ...updatedSlices.map((s) => ({ type: 'set', ref: doc(db, 'users', uid, 'slices', s.sliceId), data: s })),
    ...updatedChains.map((c) => ({ type: 'set', ref: doc(db, 'users', uid, 'chains', c.chainId), data: c })),
  ];
  await commitChunked(ops);
  return { shiftedSlicesCount: updatedSlices.length, shiftedChainsCount };
}

export async function executeInstantCatchUpAll(uid, allChains, allSlices) {
  const deviceId = getWebDeviceId();
  const { updatedSlices, updatedChains } = computeInstantCatchUpUpdates(
    allChains,
    allSlices,
    todayEpochDay(),
    deviceId,
    Date.now()
  );
  if (updatedSlices.length === 0 && updatedChains.length === 0) return 0;
  const ops = [
    ...updatedSlices.map((s) => ({ type: 'set', ref: doc(db, 'users', uid, 'slices', s.sliceId), data: s })),
    ...updatedChains.map((c) => ({ type: 'set', ref: doc(db, 'users', uid, 'chains', c.chainId), data: c })),
  ];
  await commitChunked(ops);
  return updatedSlices.length;
}

export async function spawnEbbinghausEchoes(uid, chain, confidenceRating, customSubjectLink = null) {
  const deviceId = getWebDeviceId();
  const echoes = buildEbbinghausEchoSlices({
    chain,
    confidenceRating,
    fromEpochDay: todayEpochDay(),
    customSubjectLink,
    deviceId,
    now: Date.now(),
  });
  await commitChunked(echoes.map((e) => ({ type: 'set', ref: doc(db, 'users', uid, 'slices', e.sliceId), data: e })));
  return echoes;
}

// ============================================================================
// CUSTOM SUBJECTS (Android-compatible via meta/shared_stores)
// ============================================================================

export async function saveCustomSubject(
  uid,
  { name, shortCode, colorHex, cognitiveCategory = 'BALANCED_CONCEPTUAL', isSinglePaperOnly = true },
  editingExistingId = null,
  linkedChains = [],
  allSlices = [],
  recreateLinkedChains = false
) {
  const deviceId = getWebDeviceId();
  const now = Date.now();
  const cleanName = name.trim();
  const cleanCode = (shortCode || cleanName.slice(0, 4)).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5) || 'SUB';

  // If editing and either 0 linked chains OR user opted to recreate linked chains,
  // use a fresh ID + tombstone old ID so Android's mergeCustomSubjects cleanly applies the edit!
  const shouldReplaceId = Boolean(editingExistingId) && (linkedChains.length === 0 || recreateLinkedChains);
  const finalId = shouldReplaceId || !editingExistingId ? generateUuid() : editingExistingId;

  const subjectObj = {
    id: finalId,
    name: cleanName,
    shortCode: cleanCode,
    colorHex: Number(colorHex),
    cognitiveCategory,
    isSinglePaperOnly: Boolean(isSinglePaperOnly),
    baseSubject: 'ICT',
  };

  if (shouldReplaceId && linkedChains.length > 0 && recreateLinkedChains) {
    // Recreate linked chains + slices with fresh IDs pointing to finalId so Android replaces them cleanly
    const ops = [];
    const oldChainIds = [];
    const oldSliceIds = [];
    const newChainLinks = {};

    for (const oldChain of linkedChains) {
      const newChainId = generateUuid();
      oldChainIds.push(oldChain.chainId);
      const oldChainSlices = allSlices.filter((s) => s.chainId === oldChain.chainId);
      const paper = subjectObj.isSinglePaperOnly ? 'SINGLE' : oldChain.paper === 'SINGLE' ? 'FIRST_PAPER' : oldChain.paper;

      const clonedChain = {
        ...oldChain,
        chainId: newChainId,
        paper,
        lastUpdatedByDeviceId: deviceId,
        lastModifiedTimestamp: now,
      };
      ops.push({ type: 'set', ref: doc(db, 'users', uid, 'chains', newChainId), data: clonedChain });
      ops.push({ type: 'delete', ref: doc(db, 'users', uid, 'chains', oldChain.chainId) });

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
          lastUpdatedByDeviceId: deviceId,
          lastModifiedTimestamp: now,
        };
        ops.push({ type: 'set', ref: doc(db, 'users', uid, 'slices', newSliceId), data: clonedSlice });
        ops.push({ type: 'delete', ref: doc(db, 'users', uid, 'slices', s.sliceId) });
      }
    }

    await commitChunked(ops);

    await mutateSharedStores(uid, (stores) => {
      const nextSubs = stores.customSubjects.filter((s) => s.id !== editingExistingId);
      nextSubs.push(subjectObj);
      const nextLinks = { ...stores.chainLinks };
      for (const oc of oldChainIds) delete nextLinks[oc];
      Object.assign(nextLinks, newChainLinks);
      return {
        ...stores,
        customSubjects: nextSubs,
        chainLinks: nextLinks,
        deletedCustomSubjectIds: [...stores.deletedCustomSubjectIds, editingExistingId],
        deletedChainIds: [...stores.deletedChainIds, ...oldChainIds],
        deletedSliceIds: [...stores.deletedSliceIds, ...oldSliceIds],
      };
    });

    return subjectObj;
  }

  await mutateSharedStores(uid, (stores) => {
    const nextSubs = stores.customSubjects.filter((s) => s.id !== editingExistingId && s.id !== finalId);
    nextSubs.push(subjectObj);
    const nextLinks = { ...stores.chainLinks };
    if (!shouldReplaceId && editingExistingId) {
      for (const [cid, link] of Object.entries(nextLinks)) {
        if (link.customSubjectId === editingExistingId) {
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
        ? [...stores.deletedCustomSubjectIds, editingExistingId]
        : stores.deletedCustomSubjectIds,
    };
  });

  return subjectObj;
}

export async function deleteCustomSubject(uid, customSubjectId) {
  await mutateSharedStores(uid, (stores) => {
    const nextSubs = stores.customSubjects.filter((s) => s.id !== customSubjectId);
    const nextLinks = {};
    for (const [cid, link] of Object.entries(stores.chainLinks)) {
      if (link.customSubjectId !== customSubjectId) nextLinks[cid] = link;
    }
    return {
      ...stores,
      customSubjects: nextSubs,
      chainLinks: nextLinks,
      deletedCustomSubjectIds: [...stores.deletedCustomSubjectIds, customSubjectId],
    };
  });
}

// ============================================================================
// BATCH EXAMS (Android-safe edit via tombstone + fresh UUID)
// ============================================================================

export async function saveBatchExam(uid, input, editingOldExamId = null) {
  const today = todayEpochDay();
  const daysLeft = Math.max(0, Number(input.examDateEpochDay) - today);
  const evalResult = computeLocalBatchExamEvaluation({
    subjectName: input.subjectName,
    examFormatMode: input.examFormatMode,
    mcqCount: Number(input.mcqCount || 0),
    cqCount: Number(input.cqCount || 0),
    daysLeft,
  });

  // Always mint a fresh UUID when editing so Android's mergeBatchExams accepts all updated fields!
  const examId = generateUuid();
  const record = {
    examId,
    batchOrCoachingName: (input.batchOrCoachingName || 'Private Batch').trim(),
    subjectName: input.subjectName,
    paperName: input.paperName || '1st Paper',
    chapterNumbersAndTitles: (input.chapterNumbersAndTitles || 'Ch 1').trim(),
    examDateEpochDay: Number(input.examDateEpochDay),
    createdAtEpochDay: Number(input.createdAtEpochDay ?? today),
    examFormatMode: input.examFormatMode || 'MCQ_AND_CQ_BOTH',
    mcqCount: Number(input.mcqCount || 0),
    cqCount: Number(input.cqCount || 0),
    aiDifficultyScore: Number(input.aiDifficultyScore ?? evalResult.difficultyScore),
    aiDifficultyLabel: input.aiDifficultyLabel || evalResult.difficultyLabel,
    aiEstimatedTotalStudyHours: Number(input.aiEstimatedTotalStudyHours ?? evalResult.estimatedTotalStudyHours),
    aiImportanceScore: Number(input.aiImportanceScore ?? evalResult.importanceScore),
    aiPrepStrategyAdvice: input.aiPrepStrategyAdvice || evalResult.prepStrategyAdvice,
    studyHoursLogged: Number(input.studyHoursLogged || 0),
    isCompleted: Boolean(input.isCompleted || false),
  };

  await mutateSharedStores(uid, (stores) => {
    const filtered = stores.batchExams.filter((e) => e.examId !== editingOldExamId);
    return {
      ...stores,
      batchExams: [record, ...filtered],
      deletedBatchExamIds: editingOldExamId
        ? [...stores.deletedBatchExamIds, editingOldExamId]
        : stores.deletedBatchExamIds,
    };
  });

  return record;
}

export async function updateBatchExamProgress(uid, examId, { deltaHours = 0, isCompleted = undefined }) {
  await mutateSharedStores(uid, (stores) => {
    const existing = stores.batchExams.find((e) => e.examId === examId);
    if (!existing) return stores;
    const nextHours = Math.max(0, Number(existing.studyHoursLogged || 0) + deltaHours);
    const nextCompleted = isCompleted !== undefined ? Boolean(isCompleted) : Boolean(existing.isCompleted);
    const needsUuidRotation =
      nextHours < Number(existing.studyHoursLogged || 0) || (existing.isCompleted && !nextCompleted);

    if (needsUuidRotation) {
      const replacement = {
        ...existing,
        examId: generateUuid(),
        studyHoursLogged: nextHours,
        isCompleted: nextCompleted,
      };
      return {
        ...stores,
        batchExams: stores.batchExams.map((e) => (e.examId === examId ? replacement : e)),
        deletedBatchExamIds: [...stores.deletedBatchExamIds, examId],
      };
    }

    return {
      ...stores,
      batchExams: stores.batchExams.map((e) =>
        e.examId === examId ? { ...e, studyHoursLogged: nextHours, isCompleted: nextCompleted } : e
      ),
    };
  });
}

export async function deleteBatchExam(uid, examId) {
  await mutateSharedStores(uid, (stores) => ({
    ...stores,
    batchExams: stores.batchExams.filter((e) => e.examId !== examId),
    deletedBatchExamIds: [...stores.deletedBatchExamIds, examId],
  }));
}

export async function createPrepSlicesForBatchExam(uid, exam, customSubjects = []) {
  const today = todayEpochDay();
  const daysUntil = Number(exam.examDateEpochDay) - today;
  const totalDays = daysUntil <= 0 ? 1 : Math.max(1, Math.min(14, daysUntil));
  const match = String(exam.chapterNumbersAndTitles || '').match(/\b(\d+)\b/);
  const chapterNumber = match ? Number(match[1]) : 1;

  const customSub = customSubjects.find((cs) => cs.name.toLowerCase() === String(exam.subjectName || '').toLowerCase()) || null;
  const hscSub = customSub
    ? customSub.baseSubject || 'ICT'
    : Object.values(HSC_SUBJECTS).find(
        (s) =>
          s.fullName.toLowerCase() === String(exam.subjectName || '').toLowerCase() ||
          s.id.toLowerCase() === String(exam.subjectName || '').toLowerCase() ||
          s.shortCode.toLowerCase() === String(exam.subjectName || '').toLowerCase()
      )?.id || 'PHYSICS';

  const paperStr = String(exam.paperName || '').toLowerCase();
  const paper = paperStr.includes('2') ? 'SECOND_PAPER' : paperStr.includes('1') ? 'FIRST_PAPER' : 'SINGLE';
  const formatSummary =
    exam.examFormatMode === 'MCQ_ONLY'
      ? `${exam.mcqCount} MCQ`
      : exam.examFormatMode === 'CQ_ONLY'
        ? `${exam.cqCount} CQ`
        : `${exam.mcqCount} MCQ + ${exam.cqCount} CQ`;

  return createTopicChain(uid, {
    subject: hscSub,
    paper,
    chapterNumber,
    chapterName: `[🎯 EXAM PREP: ${formatSummary}] ${exam.chapterNumbersAndTitles}`,
    totalDays,
    startDateEpochDay: today,
    distributionCurve: 'CONCEPT_TO_PROBLEM',
    dailyProblemTarget: Math.max(5, Math.min(30, Math.floor((exam.mcqCount || 20) / totalDays))),
    energyLevel: 'HIGH_FOCUS',
    customSubject: customSub,
  });
}

// ============================================================================
// EXAM COUNTDOWNS (Android-safe edit via tombstone + fresh UUID)
// ============================================================================

export async function saveExamCountdown(uid, { examTitle, targetDateEpochDay, isPrimaryPinned = true }, editingOldExamId = null, existingExams = []) {
  const deviceId = getWebDeviceId();
  const now = Date.now();
  const newExamId = generateUuid();
  const newExam = {
    examId: newExamId,
    examTitle: (examTitle || 'HSC Exam').trim(),
    targetDateEpochDay: Number(targetDateEpochDay),
    createdAtEpochDay: todayEpochDay(),
    isPrimaryPinned: Boolean(isPrimaryPinned),
    lastUpdatedByDeviceId: deviceId,
    lastModifiedTimestamp: now,
  };

  const ops = [{ type: 'set', ref: doc(db, 'users', uid, 'exam_countdowns', newExamId), data: newExam }];

  if (editingOldExamId) {
    ops.push({ type: 'delete', ref: doc(db, 'users', uid, 'exam_countdowns', editingOldExamId) });
  }

  if (newExam.isPrimaryPinned) {
    for (const ex of existingExams) {
      if (ex.examId !== editingOldExamId && ex.isPrimaryPinned) {
        ops.push({
          type: 'set',
          ref: doc(db, 'users', uid, 'exam_countdowns', ex.examId),
          data: { ...ex, isPrimaryPinned: false, lastUpdatedByDeviceId: deviceId, lastModifiedTimestamp: now },
        });
      }
    }
  }

  await commitChunked(ops);

  if (editingOldExamId) {
    await mutateSharedStores(uid, (stores) => ({
      ...stores,
      deletedExamCountdownIds: [...stores.deletedExamCountdownIds, editingOldExamId],
    }));
  }

  return newExam;
}

export async function pinExamCountdown(uid, examId, existingExams) {
  const deviceId = getWebDeviceId();
  const now = Date.now();
  const ops = existingExams.map((ex) => ({
    type: 'set',
    ref: doc(db, 'users', uid, 'exam_countdowns', ex.examId),
    data: { ...ex, isPrimaryPinned: ex.examId === examId, lastUpdatedByDeviceId: deviceId, lastModifiedTimestamp: now },
  }));
  await commitChunked(ops);
}

export async function deleteExamCountdown(uid, examId) {
  await commitChunked([{ type: 'delete', ref: doc(db, 'users', uid, 'exam_countdowns', examId) }]);
  await mutateSharedStores(uid, (stores) => ({
    ...stores,
    deletedExamCountdownIds: [...stores.deletedExamCountdownIds, examId],
  }));
}

export async function exportFullBackupJson(uid, state) {
  return JSON.stringify(
    {
      backupVersion: 2,
      exportTimestamp: Date.now(),
      appVersion: 'pc-web-1.0.0',
      userStats: state.userStats,
      chains: state.chains,
      slices: state.slices,
      exams: state.exams,
      neuroSessions: state.neuroSessions,
      customSubjectsJson: JSON.stringify(state.sharedStores.customSubjects || []),
      chainLinksJson: JSON.stringify(state.sharedStores.chainLinks || {}),
      batchExamsJson: JSON.stringify(state.sharedStores.batchExams || []),
    },
    null,
    2
  );
}
