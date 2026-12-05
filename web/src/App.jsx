import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  Check,
  Command,
  Download,
  Edit3,
  FastForward,
  Flame,
  GraduationCap,
  Keyboard,
  Layers,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Terminal,
  Trash2,
  Zap,
} from 'lucide-react';
import { auth, googleProvider } from './firebase';
import {
  HSC_PAPERS,
  HSC_SUBJECTS,
  HSC_SUBJECT_LIST,
  colorHexToCss,
  computeBossHp,
  computeEffectiveLagDays,
  epochDayToIsoDate,
  formatEpochDayShort,
  getChaptersFor,
  resolveChainSubjectDisplay,
  toBanglaDigits,
  todayEpochDay,
} from '@shared/chronos-core.mjs';
import {
  adjustProblemCounter,
  createPrepSlicesForBatchExam,
  createTopicChain,
  deleteBatchExam,
  deleteCustomSubject,
  deleteEntireChain,
  deleteExamCountdown,
  deleteSingleSliceAndReindex,
  executeGlobalDominoShift,
  executeInstantCatchUpAll,
  exportFullBackupJson,
  pinExamCountdown,
  pushSlicePlusOneDay,
  saveBatchExam,
  saveCustomSubject,
  saveExamCountdown,
  spawnEbbinghausEchoes,
  subscribeToUserData,
  toggleSliceCompletion,
  updateBatchExamProgress,
  updateSingleSlice,
  updateTopicChain,
} from './services/firestoreService';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import CommandPalette from './components/CommandPalette';
import ShortcutsModal from './components/ShortcutsModal';
import TopicModal from './components/TopicModal';
import SliceEditModal from './components/SliceEditModal';
import CustomSubjectModal from './components/CustomSubjectModal';
import BatchExamModal from './components/BatchExamModal';
import ExamCountdownModal from './components/ExamCountdownModal';
import AntigravityApiModal from './components/AntigravityApiModal';

const TABS = [
  { id: 'battleground', label: 'Battleground', key: '1', icon: Zap },
  { id: 'chains', label: 'Topic Chains', key: '2', icon: Layers },
  { id: 'subjects', label: 'Subjects Studio', key: '3', icon: BookOpen },
  { id: 'batchExams', label: 'Batch Exams', key: '4', icon: GraduationCap },
  { id: 'analytics', label: 'Countdowns & Stats', key: '5', icon: BarChart3 },
];

export default function App() {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState('');
  const [syncError, setSyncError] = useState('');

  // Live synced data
  const [chains, setChains] = useState([]);
  const [slices, setSlices] = useState([]);
  const [exams, setExams] = useState([]);
  const [neuroSessions, setNeuroSessions] = useState([]);
  const [userStats, setUserStats] = useState({ id: 1, totalXp: 0, currentLevel: 1, streakDays: 0, lastStudyEpochDay: null });
  const [sharedStores, setSharedStores] = useState({
    batchExams: [],
    customSubjects: [],
    chainLinks: {},
    deletedChainIds: [],
    deletedSliceIds: [],
    deletedExamCountdownIds: [],
    deletedBatchExamIds: [],
    deletedCustomSubjectIds: [],
  });

  // UI workspace state
  const [activeTab, setActiveTab] = useState('battleground');
  const [today] = useState(() => todayEpochDay());
  const [selectedDate, setSelectedDate] = useState(() => todayEpochDay());
  const [showOverdueFilter, setShowOverdueFilter] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('ALL');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [studioSubjectKey, setStudioSubjectKey] = useState('STD:PHYSICS');
  const [studioPaper, setStudioPaper] = useState('FIRST_PAPER');
  const [toast, setToast] = useState('');

  // Modals
  const [showPalette, setShowPalette] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showApiModal, setShowApiModal] = useState(false);
  const [topicModal, setTopicModal] = useState(null); // { mode: 'create'|'edit', chain?, slices?, preset? }
  const [sliceModal, setSliceModal] = useState(null); // slice
  const [customSubModal, setCustomSubModal] = useState(null); // { subject? }
  const [batchExamModal, setBatchExamModal] = useState(null); // { exam? }
  const [countdownModal, setCountdownModal] = useState(null); // { exam? }

  const searchInputRef = useRef(null);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 3200);
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!user) return;
    setSyncError('');
    const unsub = subscribeToUserData(user.uid, {
      onChains: setChains,
      onSlices: setSlices,
      onExams: setExams,
      onNeuroSessions: setNeuroSessions,
      onUserStats: setUserStats,
      onSharedStores: setSharedStores,
      onError: (err) => setSyncError(err?.message || 'Firestore sync error'),
    });
    return () => unsub();
  }, [user]);

  // Filter out tombstoned items cleanly (matches Android's local filter)
  const deletedChainSet = useMemo(() => new Set(sharedStores.deletedChainIds || []), [sharedStores.deletedChainIds]);
  const deletedSliceSet = useMemo(() => new Set(sharedStores.deletedSliceIds || []), [sharedStores.deletedSliceIds]);
  const deletedExamSet = useMemo(() => new Set(sharedStores.deletedExamCountdownIds || []), [sharedStores.deletedExamCountdownIds]);

  const liveChains = useMemo(
    () =>
      chains
        .filter((c) => !deletedChainSet.has(c.chainId))
        .sort((a, b) => Number(a.isChainCompleted) - Number(b.isChainCompleted) || Number(b.createdAtEpochDay) - Number(a.createdAtEpochDay)),
    [chains, deletedChainSet]
  );

  const chainsById = useMemo(() => Object.fromEntries(liveChains.map((c) => [c.chainId, c])), [liveChains]);

  const liveSlices = useMemo(
    () =>
      slices
        .filter((s) => !deletedSliceSet.has(s.sliceId) && !deletedChainSet.has(s.chainId) && Boolean(chainsById[s.chainId]))
        .sort((a, b) => Number(a.scheduledDateEpochDay) - Number(b.scheduledDateEpochDay) || Number(a.sliceNumber) - Number(b.sliceNumber)),
    [slices, deletedSliceSet, deletedChainSet, chainsById]
  );

  const slicesByChain = useMemo(() => {
    const map = {};
    for (const s of liveSlices) {
      (map[s.chainId] ||= []).push(s);
    }
    return map;
  }, [liveSlices]);

  const liveExams = useMemo(
    () =>
      exams
        .filter((e) => !deletedExamSet.has(e.examId))
        .sort((a, b) => Number(b.isPrimaryPinned) - Number(a.isPrimaryPinned) || Number(a.targetDateEpochDay) - Number(b.targetDateEpochDay)),
    [exams, deletedExamSet]
  );

  const pinnedExam = useMemo(() => liveExams.find((e) => e.isPrimaryPinned) || liveExams[0] || null, [liveExams]);

  const overdueSlices = useMemo(
    () => liveSlices.filter((s) => !s.isCompleted && Number(s.scheduledDateEpochDay) < today),
    [liveSlices, today]
  );

  const activeBatchExams = useMemo(
    () =>
      (sharedStores.batchExams || [])
        .filter((e) => !e.isCompleted)
        .sort((a, b) => Number(a.examDateEpochDay) - Number(b.examDateEpochDay)),
    [sharedStores.batchExams]
  );

  // Scrubber dates: all past dates with overdue tasks + rolling -2..+21 window
  const scrubberDates = useMemo(() => {
    const set = new Set();
    for (const s of overdueSlices) set.add(Number(s.scheduledDateEpochDay));
    for (let d = -2; d <= 21; d++) set.add(today + d);
    if (!showOverdueFilter) set.add(selectedDate);
    return Array.from(set).sort((a, b) => a - b);
  }, [overdueSlices, today, selectedDate, showOverdueFilter]);

  const matchesSearchAndSubject = (chain, slice = null) => {
    const subInfo = resolveChainSubjectDisplay(chain, sharedStores.chainLinks);
    if (subjectFilter !== 'ALL') {
      if (subjectFilter.startsWith('CUSTOM:')) {
        if (subInfo.customSubjectId !== subjectFilter.slice(7)) return false;
      } else if (subInfo.isCustom || chain.subject !== subjectFilter) {
        return false;
      }
    }
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    const hay = [
      subInfo.name,
      subInfo.shortCode,
      chain.chapterName,
      `ch ${chain.chapterNumber}`,
      slice?.displayTitle,
      slice?.shortBadge,
      slice?.phaseTag,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return hay.includes(q);
  };

  // Filtered battleground slices
  const battlegroundSlices = useMemo(() => {
    let base;
    if (showOverdueFilter) {
      base = overdueSlices;
    } else if (selectedDate === today) {
      base = liveSlices.filter(
        (s) => Number(s.scheduledDateEpochDay) === today || (Number(s.scheduledDateEpochDay) < today && !s.isCompleted)
      );
    } else {
      base = liveSlices.filter((s) => Number(s.scheduledDateEpochDay) === selectedDate);
    }
    return base
      .filter((s) => matchesSearchAndSubject(chainsById[s.chainId], s))
      .sort(
        (a, b) =>
          Number(a.isCompleted) - Number(b.isCompleted) ||
          Number(a.scheduledDateEpochDay) - Number(b.scheduledDateEpochDay) ||
          Number(a.sliceNumber) - Number(b.sliceNumber)
      );
  }, [showOverdueFilter, overdueSlices, selectedDate, today, liveSlices, chainsById, searchQuery, subjectFilter, sharedStores.chainLinks]);

  const filteredChains = useMemo(
    () => liveChains.filter((c) => matchesSearchAndSubject(c)),
    [liveChains, searchQuery, subjectFilter, sharedStores.chainLinks]
  );

  // Keep selectedIndex within bounds
  const activeListLength = activeTab === 'battleground' ? battlegroundSlices.length : activeTab === 'chains' ? filteredChains.length : 0;
  useEffect(() => {
    if (selectedIndex >= activeListLength) {
      setSelectedIndex(Math.max(0, activeListLength - 1));
    }
  }, [activeListLength, selectedIndex]);

  const hasOpenModal = Boolean(
    showPalette || showShortcuts || showApiModal || topicModal || sliceModal || customSubModal || batchExamModal || countdownModal
  );

  const closeAllModals = () => {
    setShowPalette(false);
    setShowShortcuts(false);
    setShowApiModal(false);
    setTopicModal(null);
    setSliceModal(null);
    setCustomSubModal(null);
    setBatchExamModal(null);
    setCountdownModal(null);
  };

  // Actions
  const handleSignIn = async () => {
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err?.message || 'Google Sign-In failed');
    }
  };

  const handleToggleSlice = async (slice) => {
    if (!user || !slice) return;
    const chain = chainsById[slice.chainId];
    const res = await toggleSliceCompletion(user.uid, slice, chain, slicesByChain[slice.chainId] || []);
    showToast(
      res.completed
        ? `✅ Slashed ${slice.shortBadge} (+${res.xpDelta} XP)`
        : `↩️ Restored ${slice.shortBadge} to active`
    );
  };

  const handleAdjustProb = async (slice, delta) => {
    if (!user || !slice) return;
    await adjustProblemCounter(user.uid, slice, delta, chainsById[slice.chainId], slicesByChain[slice.chainId] || []);
  };

  const handlePushPlusOne = async (slice) => {
    if (!user || !slice) return;
    const n = await pushSlicePlusOneDay(user.uid, slice, liveChains, liveSlices);
    showToast(`⏩ Pushed ${slice.shortBadge} (+${n} slice${n > 1 ? 's' : ''} shifted +1d)`);
  };

  const handleDeleteSlice = async (slice) => {
    if (!user || !slice) return;
    const chain = chainsById[slice.chainId];
    if (!window.confirm(`Delete single slice "${slice.shortBadge}" and re-index subsequent slices?`)) return;
    await deleteSingleSliceAndReindex(user.uid, slice, chain, slicesByChain[slice.chainId] || [], sharedStores.chainLinks[slice.chainId]);
    showToast(`🗑️ Deleted slice ${slice.shortBadge}`);
  };

  const handleDeleteChain = async (chain) => {
    if (!user || !chain) return;
    const cSlices = slicesByChain[chain.chainId] || [];
    if (!window.confirm(`Cascade delete "${chain.chapterName}" and all ${cSlices.length} slices across all dates?`)) return;
    await deleteEntireChain(user.uid, chain.chainId, cSlices);
    showToast(`🔥 Cascade deleted ${chain.chapterName} (${cSlices.length} slices)`);
  };

  const handleDominoShift = async () => {
    if (!user) return;
    const res = await executeGlobalDominoShift(user.uid, liveChains, liveSlices);
    if (res.shiftedSlicesCount > 0) {
      setShowOverdueFilter(false);
      setSelectedDate(today);
      showToast(`⚡ Domino Shift: moved ${res.shiftedSlicesCount} slices across ${res.shiftedChainsCount} chain(s)`);
    } else {
      showToast('No overdue slices to shift.');
    }
  };

  const handleCatchUpAll = async () => {
    if (!user) return;
    const count = await executeInstantCatchUpAll(user.uid, liveChains, liveSlices);
    setShowOverdueFilter(false);
    setSelectedDate(today);
    showToast(count > 0 ? `🚀 Instant Catch-Up: re-baselined ${count} slices to Today!` : 'All caught up — zero lag!');
  };

  const handleExportBackup = async () => {
    const json = await exportFullBackupJson(user.uid, {
      userStats,
      chains: liveChains,
      slices: liveSlices,
      exams: liveExams,
      neuroSessions,
      sharedStores,
    });
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Chronos_HSC_Backup_${epochDayToIsoDate(today)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('💾 Downloaded full Android-compatible JSON backup');
  };

  // Global Keyboard Shortcuts
  useKeyboardShortcuts(
    {
      hasOpenModal,
      onCommandPalette: () => setShowPalette((v) => !v),
      onCloseModal: closeAllModals,
      onEscape: () => {
        if (searchQuery) setSearchQuery('');
      },
      onHelp: () => setShowShortcuts((v) => !v),
      onFocusSearch: () => searchInputRef.current?.focus(),
      onSelectTab: (idx) => {
        if (TABS[idx]) {
          setActiveTab(TABS[idx].id);
          setSelectedIndex(0);
        }
      },
      onNewTopic: () => setTopicModal({ mode: 'create' }),
      onNewCustomSubject: () => setCustomSubModal({}),
      onNewBatchExam: () => setBatchExamModal({}),
      onNewCountdown: () => setCountdownModal({}),
      onMoveSelection: (delta) => {
        if (activeListLength === 0) return;
        setSelectedIndex((i) => (i + delta + activeListLength) % activeListLength);
      },
      onPrimaryAction: () => {
        if (activeTab === 'battleground' && battlegroundSlices[selectedIndex]) {
          handleToggleSlice(battlegroundSlices[selectedIndex]);
        } else if (activeTab === 'chains' && filteredChains[selectedIndex]) {
          const c = filteredChains[selectedIndex];
          setTopicModal({ mode: 'edit', chain: c, slices: slicesByChain[c.chainId] || [] });
        }
      },
      onEditSelected: () => {
        if (activeTab === 'battleground' && battlegroundSlices[selectedIndex]) {
          setSliceModal(battlegroundSlices[selectedIndex]);
        } else if (activeTab === 'chains' && filteredChains[selectedIndex]) {
          const c = filteredChains[selectedIndex];
          setTopicModal({ mode: 'edit', chain: c, slices: slicesByChain[c.chainId] || [] });
        }
      },
      onIncrementProblem: () => {
        if (activeTab === 'battleground' && battlegroundSlices[selectedIndex]) {
          handleAdjustProb(battlegroundSlices[selectedIndex], 1);
        }
      },
      onDecrementProblem: () => {
        if (activeTab === 'battleground' && battlegroundSlices[selectedIndex]) {
          handleAdjustProb(battlegroundSlices[selectedIndex], -1);
        }
      },
      onPushPlusOneDay: () => {
        if (activeTab === 'battleground' && battlegroundSlices[selectedIndex]) {
          handlePushPlusOne(battlegroundSlices[selectedIndex]);
        }
      },
      onDeleteSelected: () => {
        if (activeTab === 'battleground' && battlegroundSlices[selectedIndex]) {
          handleDeleteSlice(battlegroundSlices[selectedIndex]);
        } else if (activeTab === 'chains' && filteredChains[selectedIndex]) {
          handleDeleteChain(filteredChains[selectedIndex]);
        }
      },
      onStepDate: (delta) => {
        setShowOverdueFilter(false);
        setSelectedDate((d) => d + delta);
      },
      onJumpToday: () => {
        setShowOverdueFilter(false);
        setSelectedDate(today);
      },
      onDominoShift: handleDominoShift,
      onCatchUpAll: handleCatchUpAll,
    },
    Boolean(user)
  );

  const commandActions = useMemo(
    () => [
      { id: 'new-topic', category: 'CREATE', label: 'New Study Topic Chain', shortcut: 'N', run: () => setTopicModal({ mode: 'create' }) },
      { id: 'new-sub', category: 'CREATE', label: 'New Custom Subject', shortcut: 'Shift+S', run: () => setCustomSubModal({}) },
      { id: 'new-batch', category: 'CREATE', label: 'New Batch / Coaching Exam', shortcut: 'Shift+B', run: () => setBatchExamModal({}) },
      { id: 'new-countdown', category: 'CREATE', label: 'New Exam Countdown', shortcut: 'Shift+E', run: () => setCountdownModal({}) },
      { id: 'domino', category: 'SYNC', label: 'Execute 1-Tap Global Domino Shift', shortcut: 'D', run: handleDominoShift },
      { id: 'catchup', category: 'SYNC', label: 'Execute Instant Catch-Up All Lagging Chains', shortcut: 'U', run: handleCatchUpAll },
      { id: 'api', category: 'TOOLS', label: 'Connect Antigravity Local API / CLI', run: () => setShowApiModal(true) },
      { id: 'backup', category: 'TOOLS', label: 'Export Full JSON Backup', run: handleExportBackup },
      { id: 'shortcuts', category: 'HELP', label: 'Keyboard Shortcuts Cheat Sheet', shortcut: '?', run: () => setShowShortcuts(true) },
      ...TABS.map((t) => ({
        id: `tab-${t.id}`,
        category: 'VIEW',
        label: `Go to ${t.label}`,
        shortcut: t.key,
        run: () => setActiveTab(t.id),
      })),
    ],
    [liveChains, liveSlices]
  );

  // 12-week heatmap cells (84 days)
  const heatmapWeeks = useMemo(() => {
    const byDay = {};
    for (const s of liveSlices) {
      const d = Number(s.scheduledDateEpochDay);
      if (!byDay[d]) byDay[d] = { completed: 0, problems: 0 };
      if (s.isCompleted) byDay[d].completed += 1;
      byDay[d].problems += Number(s.problemsCompleted || 0);
    }
    const cells = [];
    for (let i = 83; i >= 0; i--) {
      const epoch = today - i;
      const stats = byDay[epoch] || { completed: 0, problems: 0 };
      const score = stats.completed * 25 + stats.problems * 5;
      const level = score <= 0 ? 0 : score < 35 ? 1 : score < 75 ? 2 : score < 125 ? 3 : 4;
      cells.push({ epoch, ...stats, score, level });
    }
    const cols = [];
    for (let c = 0; c < 12; c++) cols.push(cells.slice(c * 7, c * 7 + 7));
    return cols;
  }, [liveSlices, today]);

  if (!authReady) {
    return (
      <div className="login-shell">
        <div style={{ fontFamily: 'var(--mono)', color: 'var(--cyan)' }}>⚡ Initializing Chronos HSC Studio...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="login-shell">
        <div className="login-card">
          <span className="brand-pill">⚡ CHRONOS HSC • PC STUDIO</span>
          <h1 className="login-title">Desktop Study Command Center</h1>
          <p className="login-sub">
            Add subjects, edit HSC chapters, adjust slices, and manage exams effortlessly with keyboard shortcuts —
            synced live with your Chronos HSC Android app via your Google Account.
          </p>
          <div className="login-features">
            <div className="login-feature">
              <Zap size={16} color="#00e5ff" />
              <span>Real-time 2-way Firebase sync with your phone</span>
            </div>
            <div className="login-feature">
              <Keyboard size={16} color="#10b981" />
              <span>Full keyboard navigation (<kbd>Ctrl+K</kbd>, <kbd>N</kbd>, <kbd>J</kbd>/<kbd>K</kbd>, <kbd>E</kbd>, <kbd>Space</kbd>)</span>
            </div>
            <div className="login-feature">
              <Terminal size={16} color="#d946ef" />
              <span>Built-in Antigravity Local API & CLI bridge</span>
            </div>
          </div>
          {authError && (
            <div style={{ marginBottom: 14, color: 'var(--crimson)', fontSize: 13 }}>{authError}</div>
          )}
          <button className="btn btn-primary" style={{ width: '100%', padding: '12px 16px', fontSize: 14 }} onClick={handleSignIn}>
            🔐 Sign in with Google (Same account as Android app)
          </button>
        </div>
      </div>
    );
  }

  const xpIntoLevel = Number(userStats.totalXp || 0) % 500;
  const pinnedDaysLeft = pinnedExam ? Number(pinnedExam.targetDateEpochDay) - today : null;

  return (
    <div className="app-shell">
      {/* LEFT SIDEBAR */}
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="sidebar-logo">
            <Zap size={18} color="#00e5ff" />
            <span>CHRONOS PC</span>
          </div>
          <span
            className={`live-dot ${syncError ? 'error' : ''}`}
            title={syncError ? `Sync error: ${syncError}` : 'Live Firestore Sync Connected'}
          />
        </div>

        <div className="stats-box">
          <div className="stats-row">
            <span style={{ color: 'var(--cyan)', fontWeight: 800 }}>LVL {userStats.currentLevel || 1}</span>
            <span style={{ color: 'var(--amber)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <Flame size={13} /> {userStats.streakDays || 0}d
            </span>
          </div>
          <div className="xp-bar">
            <div className="xp-bar-fill" style={{ width: `${Math.min(100, (xpIntoLevel / 500) * 100)}%` }} />
          </div>
          <div className="stats-row" style={{ color: 'var(--text-3)', fontSize: 11 }}>
            <span>{userStats.totalXp || 0} XP</span>
            <span>{xpIntoLevel}/500</span>
          </div>
        </div>

        {pinnedExam && (
          <div
            className="stats-box"
            style={{
              cursor: 'pointer',
              borderColor:
                pinnedDaysLeft <= 15
                  ? 'rgba(244,63,94,0.6)'
                  : pinnedDaysLeft <= 60
                    ? 'rgba(245,158,11,0.5)'
                    : 'rgba(0,229,255,0.4)',
            }}
            onClick={() => setActiveTab('analytics')}
          >
            <div style={{ fontFamily: 'var(--mono)', fontSize: 10, color: 'var(--text-3)' }}>📌 PINNED EXAM</div>
            <div style={{ fontWeight: 800, fontSize: 13 }}>{pinnedExam.examTitle}</div>
            <div
              style={{
                fontFamily: 'var(--mono)',
                fontWeight: 800,
                fontSize: 14,
                color: pinnedDaysLeft <= 15 ? 'var(--crimson)' : pinnedDaysLeft <= 60 ? 'var(--amber)' : 'var(--cyan)',
              }}
            >
              {pinnedDaysLeft > 0 ? `⏳ ${pinnedDaysLeft} Days Left` : pinnedDaysLeft === 0 ? '🎯 EXAM TODAY' : '✅ Completed'}
            </div>
          </div>
        )}

        <nav className="nav-list">
          {TABS.map((t) => {
            const Icon = t.icon;
            const badge =
              t.id === 'battleground' && overdueSlices.length > 0
                ? { text: `${overdueSlices.length}!`, danger: true }
                : t.id === 'chains'
                  ? { text: String(liveChains.length), danger: false }
                  : t.id === 'batchExams' && activeBatchExams.length > 0
                    ? { text: String(activeBatchExams.length), danger: false }
                    : null;
            return (
              <button
                key={t.id}
                className={`nav-item ${activeTab === t.id ? 'active' : ''}`}
                onClick={() => {
                  setActiveTab(t.id);
                  setSelectedIndex(0);
                }}
              >
                <span className="nav-item-left">
                  <Icon size={16} />
                  <span>{t.label}</span>
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  {badge && <span className={`nav-badge ${badge.danger ? 'danger' : ''}`}>{badge.text}</span>}
                  <kbd>{t.key}</kbd>
                </span>
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <button className="btn btn-sm" style={{ width: '100%', justifyContent: 'space-between' }} onClick={() => setShowApiModal(true)}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Terminal size={14} color="#d946ef" /> Antigravity API
            </span>
            <span style={{ fontSize: 10, color: 'var(--text-3)', fontFamily: 'var(--mono)' }}>CLI/REST</span>
          </button>

          <button className="btn btn-sm" style={{ width: '100%', justifyContent: 'space-between' }} onClick={() => setShowShortcuts(true)}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Keyboard size={14} color="#00e5ff" /> Shortcuts
            </span>
            <kbd>?</kbd>
          </button>

          <button className="btn btn-sm" style={{ width: '100%', justifyContent: 'flex-start' }} onClick={handleExportBackup}>
            <Download size={14} /> Export JSON Backup
          </button>

          <div className="user-chip">
            <div className="user-email" title={user.email}>
              {user.email}
            </div>
            <button
              className="btn btn-sm"
              style={{ marginTop: 8, width: '100%', justifyContent: 'center' }}
              onClick={() => signOut(auth)}
            >
              <LogOut size={13} /> Sign Out
            </button>
          </div>
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <main className="main-area">
        <header className="topbar">
          <div className="search-wrap">
            <Search size={15} className="search-icon" />
            <input
              ref={searchInputRef}
              className="search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search subjects, Bangla chapters, badges..."
            />
            <span className="search-kbd">
              <kbd>/</kbd>
            </span>
          </div>

          <div className="topbar-actions">
            <select
              className="select"
              style={{ width: 'auto', padding: '7px 10px', fontSize: 12.5 }}
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
            >
              <option value="ALL">All Subjects</option>
              {HSC_SUBJECT_LIST.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName}
                </option>
              ))}
              {sharedStores.customSubjects.map((cs) => (
                <option key={cs.id} value={`CUSTOM:${cs.id}`}>
                  ★ {cs.name}
                </option>
              ))}
            </select>

            <button className="btn" onClick={() => setShowPalette(true)} title="Command Palette (Ctrl+K)">
              <Command size={14} />
              <span>Commands</span>
              <kbd>Ctrl+K</kbd>
            </button>

            <button className="btn btn-primary" onClick={() => setTopicModal({ mode: 'create' })}>
              <Plus size={15} />
              <span>Add Topic</span>
              <kbd style={{ background: 'rgba(0,0,0,0.2)', borderColor: 'rgba(0,0,0,0.35)', color: '#031317' }}>N</kbd>
            </button>
          </div>
        </header>

        <div className="workspace-content">
          {syncError && (
            <div className="alert-banner">
              <span style={{ color: '#fda4af', fontSize: 13 }}>⚠️ Firestore Error: {syncError}</span>
            </div>
          )}

          {/* OVERDUE / DOMINO BANNER */}
          {overdueSlices.length > 0 && (activeTab === 'battleground' || activeTab === 'chains') && (
            <div className="alert-banner">
              <div>
                <div style={{ fontFamily: 'var(--mono)', fontWeight: 800, fontSize: 12, color: 'var(--crimson)' }}>
                  🚨 {overdueSlices.length} OVERDUE SLICE{overdueSlices.length > 1 ? 'S' : ''} DETECTED
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--text-2)', marginTop: 3 }}>
                  Cascade overdue slices cleanly forward or catch up all lagging chains to Today.
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button className="btn btn-danger btn-sm" onClick={handleDominoShift}>
                  <FastForward size={14} /> 1-Tap Domino Shift <kbd>D</kbd>
                </button>
                <button className="btn btn-amber btn-sm" onClick={handleCatchUpAll}>
                  <RefreshCw size={14} /> Catch Up All <kbd>U</kbd>
                </button>
              </div>
            </div>
          )}

          {/* TAB 1: BATTLEGROUND */}
          {activeTab === 'battleground' && (
            <>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                <div className="date-strip" style={{ flex: 1 }}>
                  {overdueSlices.length > 0 && (
                    <button
                      className={`date-pill overdue ${showOverdueFilter ? 'active' : ''}`}
                      onClick={() => {
                        setShowOverdueFilter((v) => !v);
                        setSelectedIndex(0);
                      }}
                    >
                      <span className="date-pill-dow" style={{ color: 'var(--crimson)' }}>🔥 ALL</span>
                      <span className="date-pill-num" style={{ fontSize: 13 }}>OVERDUE</span>
                      <span className="date-pill-meta" style={{ color: 'var(--crimson)' }}>({overdueSlices.length})</span>
                    </button>
                  )}

                  {scrubberDates.map((ep) => {
                    const dt = new Date(ep * 86400000);
                    const dow = ep === today ? 'TODAY' : dt.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }).toUpperCase();
                    const dayNum = dt.getUTCDate();
                    const daySlices = liveSlices.filter((s) => Number(s.scheduledDateEpochDay) === ep);
                    const hasOverdue = ep < today && daySlices.some((s) => !s.isCompleted);
                    const isSelected = !showOverdueFilter && selectedDate === ep;
                    return (
                      <button
                        key={ep}
                        className={`date-pill ${isSelected ? 'active' : ''} ${hasOverdue ? 'overdue' : ''}`}
                        onClick={() => {
                          setShowOverdueFilter(false);
                          setSelectedDate(ep);
                          setSelectedIndex(0);
                        }}
                      >
                        <span className="date-pill-dow" style={ep === today ? { color: 'var(--cyan)' } : undefined}>
                          {dow}
                        </span>
                        <span className="date-pill-num">{dayNum}</span>
                        <span className="date-pill-meta">
                          {daySlices.length > 0 ? `${daySlices.length} sl` : '—'}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {(!showOverdueFilter && selectedDate !== today) || showOverdueFilter ? (
                  <button
                    className="btn btn-sm"
                    onClick={() => {
                      setShowOverdueFilter(false);
                      setSelectedDate(today);
                    }}
                  >
                    <CalendarDays size={14} /> Today <kbd>T</kbd>
                  </button>
                ) : null}
              </div>

              <div className="card-header" style={{ marginBottom: 0 }}>
                <h2 className="section-title">
                  {showOverdueFilter
                    ? `🔥 ALL OVERDUE SLICES (${battlegroundSlices.length})`
                    : selectedDate === today
                      ? `⚔️ TODAY'S BATTLEGROUND + OVERDUE (${battlegroundSlices.length})`
                      : `📅 ${formatEpochDayShort(selectedDate).toUpperCase()} SLICES (${battlegroundSlices.length})`}
                </h2>
                <span style={{ fontFamily: 'var(--mono)', fontSize: 12, color: 'var(--text-2)' }}>
                  {battlegroundSlices.filter((s) => s.isCompleted).length}/{battlegroundSlices.length} Done
                </span>
              </div>

              {battlegroundSlices.length === 0 ? (
                <div className="card" style={{ textAlign: 'center', padding: 42 }}>
                  <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 6 }}>No slices scheduled for this view</div>
                  <div style={{ fontSize: 13, color: 'var(--text-2)', marginBottom: 16 }}>
                    Press <kbd>N</kbd> to auto-slice any HSC or custom subject chapter across 1–15 days.
                  </div>
                  <button className="btn btn-primary" onClick={() => setTopicModal({ mode: 'create' })}>
                    <Plus size={15} /> Create Study Topic Chain
                  </button>
                </div>
              ) : (
                <div className="slice-list">
                  {battlegroundSlices.map((slice, idx) => {
                    const chain = chainsById[slice.chainId];
                    if (!chain) return null;
                    const sub = resolveChainSubjectDisplay(chain, sharedStores.chainLinks);
                    const isOverdue = !slice.isCompleted && Number(slice.scheduledDateEpochDay) < today;
                    const lag = computeEffectiveLagDays(slice);
                    const isSelected = idx === selectedIndex;

                    return (
                      <div
                        key={slice.sliceId}
                        className={`slice-row ${isSelected ? 'selected' : ''} ${slice.isCompleted ? 'completed' : ''}`}
                        style={{ borderLeftColor: slice.isCompleted ? 'var(--emerald)' : sub.colorCss }}
                        onClick={() => setSelectedIndex(idx)}
                        onDoubleClick={() => setSliceModal(slice)}
                      >
                        <button
                          className={`slice-check ${slice.isCompleted ? 'checked' : ''}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleSlice(slice);
                          }}
                          title="Toggle Complete (Space)"
                        >
                          <Check size={16} strokeWidth={3} />
                        </button>

                        <div>
                          <div className="slice-eyebrow">
                            <span className="tag" style={{ color: sub.colorCss, borderColor: `${sub.colorCss}55` }}>
                              {sub.name.toUpperCase()}
                              {!sub.isSinglePaperOnly && chain.paper !== 'SINGLE'
                                ? ` • ${HSC_PAPERS[chain.paper]?.compactTitleLabel || ''}`
                                : ''}
                            </span>
                            <span className="tag">
                              CH {chain.chapterNumber} • অধ্যায় {toBanglaDigits(chain.chapterNumber)}
                            </span>
                            <span className={`tag ${slice.isRetentionEcho ? 'tag-echo' : ''}`}>
                              {slice.phaseTag}
                            </span>
                            {isOverdue && (
                              <span className="tag tag-overdue">
                                🚨 {today - Number(slice.scheduledDateEpochDay)}d OVERDUE
                              </span>
                            )}
                            {!isOverdue && !slice.isCompleted && lag > 0 && (
                              <span className="tag tag-overdue">⚠️ +{lag}d LAG</span>
                            )}
                            {Number(slice.xpMultiplier || 1) > 1 && (
                              <span className="tag tag-xp">⚡ {slice.xpMultiplier}x XP</span>
                            )}
                          </div>

                          <div className="slice-title">{chain.chapterName || slice.displayTitle}</div>

                          <div className="slice-sub">
                            <span style={{ fontFamily: 'var(--mono)' }}>{slice.shortBadge}</span>
                            <span>
                              Day {slice.sliceNumber}/{slice.totalSlicesInChain}
                            </span>
                            <span>📅 {formatEpochDayShort(slice.scheduledDateEpochDay)}</span>
                          </div>
                        </div>

                        <div className="slice-actions" onClick={(e) => e.stopPropagation()}>
                          {Number(slice.problemsTarget || 0) > 0 && (
                            <div className="problem-stepper" title="Adjust problems (+ / -)">
                              <button
                                disabled={slice.isCompleted || slice.problemsCompleted <= 0}
                                onClick={() => handleAdjustProb(slice, -1)}
                              >
                                −
                              </button>
                              <span>
                                {slice.problemsCompleted}/{slice.problemsTarget}
                              </span>
                              <button
                                disabled={slice.isCompleted || slice.problemsCompleted >= slice.problemsTarget}
                                onClick={() => handleAdjustProb(slice, 1)}
                              >
                                +
                              </button>
                            </div>
                          )}

                          {!slice.isCompleted && (
                            <button
                              className="btn btn-sm"
                              title="Push +1 Day Domino (P)"
                              onClick={() => handlePushPlusOne(slice)}
                            >
                              +1d
                            </button>
                          )}

                          <button
                            className="btn btn-icon"
                            title="Edit Slice (E)"
                            onClick={() => setSliceModal(slice)}
                          >
                            <Edit3 size={14} />
                          </button>

                          <button
                            className="btn btn-icon btn-danger"
                            title="Delete Slice (Del)"
                            onClick={() => handleDeleteSlice(slice)}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* TAB 2: TOPIC CHAINS & BOSSES */}
          {activeTab === 'chains' && (
            <>
              <div className="card-header" style={{ marginBottom: 0 }}>
                <h2 className="section-title">⚔️ ALL STUDY TOPIC CHAINS & SYLLABUS BOSSES ({filteredChains.length})</h2>
                <button className="btn btn-primary btn-sm" onClick={() => setTopicModal({ mode: 'create' })}>
                  <Plus size={14} /> New Topic Chain <kbd>N</kbd>
                </button>
              </div>

              {filteredChains.length === 0 ? (
                <div className="card" style={{ textAlign: 'center', padding: 40, color: 'var(--text-2)' }}>
                  No topic chains match your filter. Press <kbd>N</kbd> to add one.
                </div>
              ) : (
                <div className="chains-grid">
                  {filteredChains.map((chain, idx) => {
                    const cSlices = slicesByChain[chain.chainId] || [];
                    const core = cSlices.filter((s) => !s.isRetentionEcho).sort((a, b) => a.sliceNumber - b.sliceNumber);
                    const echoes = cSlices.filter((s) => s.isRetentionEcho);
                    const sub = resolveChainSubjectDisplay(chain, sharedStores.chainLinks);
                    const bossHp = computeBossHp(chain, cSlices);
                    const isSelected = idx === selectedIndex;

                    return (
                      <div
                        key={chain.chainId}
                        className={`chain-card ${isSelected ? 'selected' : ''}`}
                        onClick={() => setSelectedIndex(idx)}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                          <div>
                            <div className="slice-eyebrow">
                              <span className="tag" style={{ color: sub.colorCss, borderColor: `${sub.colorCss}55` }}>
                                {sub.name}
                                {!sub.isSinglePaperOnly && chain.paper !== 'SINGLE'
                                  ? ` • ${HSC_PAPERS[chain.paper]?.fullName || ''}`
                                  : ''}
                              </span>
                              <span className="tag">
                                Ch {chain.chapterNumber} • অধ্যায় {toBanglaDigits(chain.chapterNumber)}
                              </span>
                              {chain.isChainCompleted && (
                                <span className="tag" style={{ color: 'var(--emerald)', borderColor: 'rgba(16,185,129,0.5)' }}>
                                  ✅ SLAIN
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: 16, fontWeight: 800, marginTop: 4 }}>{chain.chapterName}</div>
                          </div>

                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              className="btn btn-icon"
                              title="Edit Chain (E)"
                              onClick={(e) => {
                                e.stopPropagation();
                                setTopicModal({ mode: 'edit', chain, slices: cSlices });
                              }}
                            >
                              <Edit3 size={14} />
                            </button>
                            <button
                              className="btn btn-icon btn-danger"
                              title="Cascade Delete Entire Chain (Del)"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteChain(chain);
                              }}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>

                        {/* Boss HP Bar */}
                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'var(--mono)', fontSize: 11, marginBottom: 4 }}>
                            <span style={{ color: 'var(--text-2)' }}>
                              ⚔️ BOSS HP: {bossHp}/{chain.bossMaxHp}
                              {chain.bossBonusShieldHp > 0 ? ` (+${chain.bossBonusShieldHp} SHIELD)` : ''}
                            </span>
                            <span style={{ color: 'var(--text-3)' }}>
                              {core.filter((s) => s.isCompleted).length}/{core.length} slices
                            </span>
                          </div>
                          <div className="boss-segments" style={{ gridTemplateColumns: `repeat(${Math.max(1, core.length)}, 1fr)` }}>
                            {core.map((s) => {
                              const rem = s.isCompleted
                                ? 0
                                : s.problemsTarget > 0
                                  ? Math.max(0.25, 1 - 0.75 * (s.problemsCompleted / s.problemsTarget))
                                  : 1;
                              return (
                                <div key={s.sliceId} className="boss-seg">
                                  <div
                                    className="boss-seg-fill"
                                    style={{ width: `${rem * 100}%`, background: sub.colorCss }}
                                  />
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* Clickable slice chips (click to edit individual slice!) */}
                        <div className="slice-chip-row">
                          {core.map((s) => {
                            const isOv = !s.isCompleted && Number(s.scheduledDateEpochDay) < today;
                            return (
                              <button
                                key={s.sliceId}
                                className={`slice-mini-chip ${s.isCompleted ? 'done' : isOv ? 'overdue' : ''}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSliceModal(s);
                                }}
                                title="Click to edit this slice"
                              >
                                <span>
                                  {chain.chapterNumber}-{s.sliceNumber}
                                </span>
                                <span>{formatEpochDayShort(s.scheduledDateEpochDay).split(', ')[1]}</span>
                                <span>{s.isCompleted ? '✅' : isOv ? '⚠️' : '⏳'}</span>
                              </button>
                            );
                          })}
                        </div>

                        {/* Ebbinghaus echoes or Spawn Echo CTA */}
                        {echoes.length > 0 ? (
                          <div className="slice-chip-row">
                            <span style={{ fontSize: 11, color: '#e879f9', fontFamily: 'var(--mono)', fontWeight: 700 }}>
                              🧠 Echoes:
                            </span>
                            {echoes.map((ec) => (
                              <button
                                key={ec.sliceId}
                                className="slice-mini-chip"
                                style={{ borderColor: 'rgba(217,70,239,0.5)', color: '#f0abfc' }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSliceModal(ec);
                                }}
                              >
                                +{ec.echoIntervalDays || 3}d ({formatEpochDayShort(ec.scheduledDateEpochDay).split(', ')[1]}){' '}
                                {ec.isCompleted ? '✅' : '⏳'}
                              </button>
                            ))}
                          </div>
                        ) : chain.isChainCompleted ? (
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            <button
                              className="btn btn-sm"
                              onClick={async (e) => {
                                e.stopPropagation();
                                await spawnEbbinghausEchoes(user.uid, chain, 'MEDIUM', sharedStores.chainLinks[chain.chainId]);
                                showToast('🧠 Spawned 3 Ebbinghaus Retention Echoes (+3d, +7d, +21d)');
                              }}
                            >
                              <Sparkles size={13} color="#d946ef" /> Spawn Ebbinghaus Echoes (+3/+7/+21d)
                            </button>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* TAB 3: SUBJECTS STUDIO (Standard HSC Bangla Syllabus + Custom Subjects CRUD) */}
          {activeTab === 'subjects' && (
            <div className="subjects-layout">
              <div className="card" style={{ display: 'grid', gap: 12 }}>
                <div className="card-header" style={{ marginBottom: 0 }}>
                  <h2 className="section-title">📚 SUBJECTS</h2>
                  <button className="btn btn-primary btn-sm" onClick={() => setCustomSubModal({})}>
                    <Plus size={13} /> Custom
                  </button>
                </div>

                <div style={{ fontSize: 11, fontFamily: 'var(--mono)', color: 'var(--text-3)' }}>HSC CORE SUBJECTS</div>
                <div style={{ display: 'grid', gap: 4 }}>
                  {HSC_SUBJECT_LIST.map((sub) => {
                    const key = `STD:${sub.id}`;
                    const count = liveChains.filter((c) => !sharedStores.chainLinks[c.chainId] && c.subject === sub.id).length;
                    return (
                      <button
                        key={sub.id}
                        className={`nav-item ${studioSubjectKey === key ? 'active' : ''}`}
                        onClick={() => {
                          setStudioSubjectKey(key);
                          setStudioPaper(sub.isSinglePaperOnly ? 'SINGLE' : 'FIRST_PAPER');
                        }}
                      >
                        <span className="nav-item-left">
                          <span style={{ width: 9, height: 9, borderRadius: '50%', background: sub.hexCss }} />
                          <span>{sub.fullName}</span>
                        </span>
                        <span className="nav-badge">{count}</span>
                      </button>
                    );
                  })}
                </div>

                <div style={{ fontSize: 11, fontFamily: 'var(--mono)', color: 'var(--text-3)', marginTop: 6 }}>
                  CUSTOM SUBJECTS ({sharedStores.customSubjects.length})
                </div>
                {sharedStores.customSubjects.length === 0 ? (
                  <div style={{ fontSize: 12.5, color: 'var(--text-3)', padding: '6px 4px' }}>
                    No custom subjects yet. Press <kbd>Shift+S</kbd> to create one.
                  </div>
                ) : (
                  <div style={{ display: 'grid', gap: 5 }}>
                    {sharedStores.customSubjects.map((cs) => {
                      const key = `CUSTOM:${cs.id}`;
                      const css = colorHexToCss(cs.colorHex);
                      const linked = liveChains.filter((c) => sharedStores.chainLinks[c.chainId]?.customSubjectId === cs.id);
                      return (
                        <div
                          key={cs.id}
                          className={`nav-item ${studioSubjectKey === key ? 'active' : ''}`}
                          style={{ paddingRight: 6 }}
                          onClick={() => {
                            setStudioSubjectKey(key);
                            setStudioPaper(cs.isSinglePaperOnly ? 'SINGLE' : 'FIRST_PAPER');
                          }}
                        >
                          <span className="nav-item-left">
                            <span style={{ width: 9, height: 9, borderRadius: '50%', background: css }} />
                            <span>{cs.name}</span>
                          </span>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <span className="nav-badge">{linked.length}</span>
                            <button
                              className="btn btn-icon"
                              style={{ width: 26, height: 26 }}
                              title="Edit Custom Subject"
                              onClick={(e) => {
                                e.stopPropagation();
                                setCustomSubModal({ subject: cs, linkedChains: linked });
                              }}
                            >
                              <Edit3 size={12} />
                            </button>
                            <button
                              className="btn btn-icon btn-danger"
                              style={{ width: 26, height: 26 }}
                              title="Delete Custom Subject"
                              onClick={async (e) => {
                                e.stopPropagation();
                                if (!window.confirm(`Delete custom subject "${cs.name}"? Scheduled chains stay intact.`)) return;
                                await deleteCustomSubject(user.uid, cs.id);
                                if (studioSubjectKey === key) setStudioSubjectKey('STD:PHYSICS');
                                showToast(`🗑️ Deleted custom subject ${cs.name}`);
                              }}
                            >
                              <Trash2 size={12} />
                            </button>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Right Pane: Syllabus Chapter Browser & 1-Click Scheduler */}
              <div className="card" style={{ display: 'grid', gap: 14 }}>
                {studioSubjectKey.startsWith('STD:') ? (
                  (() => {
                    const subId = studioSubjectKey.slice(4);
                    const sub = HSC_SUBJECTS[subId] || HSC_SUBJECTS.PHYSICS;
                    const effPaper = sub.isSinglePaperOnly ? 'SINGLE' : studioPaper === 'SECOND_PAPER' ? 'SECOND_PAPER' : 'FIRST_PAPER';
                    const chapters = getChaptersFor(subId, effPaper);
                    return (
                      <>
                        <div className="card-header" style={{ marginBottom: 0 }}>
                          <div>
                            <h2 className="section-title" style={{ color: sub.hexCss }}>
                              {sub.fullName.toUpperCase()} • NCTB BANGLA SYLLABUS
                            </h2>
                            <div style={{ fontSize: 12.5, color: 'var(--text-2)', marginTop: 4 }}>
                              Click any chapter to schedule or edit its multi-day study chain immediately.
                            </div>
                          </div>
                          {!sub.isSinglePaperOnly && (
                            <div className="chip-group">
                              {['FIRST_PAPER', 'SECOND_PAPER'].map((p) => (
                                <button
                                  key={p}
                                  className={`chip-btn ${effPaper === p ? 'active' : ''}`}
                                  onClick={() => setStudioPaper(p)}
                                >
                                  {HSC_PAPERS[p].fullName}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>

                        <div style={{ display: 'grid', gap: 8 }}>
                          {chapters.map((chName, idx) => {
                            const chNum = idx + 1;
                            const existing = liveChains.find(
                              (c) => !sharedStores.chainLinks[c.chainId] && c.subject === subId && c.paper === effPaper && c.chapterNumber === chNum
                            );
                            const exSlices = existing ? slicesByChain[existing.chainId] || [] : [];
                            const doneCount = exSlices.filter((s) => !s.isRetentionEcho && s.isCompleted).length;
                            const totalCount = exSlices.filter((s) => !s.isRetentionEcho).length;

                            return (
                              <div key={chNum} className="chapter-row">
                                <div>
                                  <div style={{ fontFamily: 'var(--mono)', fontSize: 11, color: sub.hexCss, fontWeight: 700 }}>
                                    CHAPTER {chNum} • অধ্যায় {toBanglaDigits(chNum)}
                                  </div>
                                  <div style={{ fontWeight: 700, fontSize: 14.5, marginTop: 2 }}>{chName}</div>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                  {existing ? (
                                    <>
                                      <span className="tag" style={{ color: existing.isChainCompleted ? 'var(--emerald)' : 'var(--cyan)' }}>
                                        {existing.isChainCompleted ? '✅ Conquered' : `${doneCount}/${totalCount} slices`}
                                      </span>
                                      <button
                                        className="btn btn-sm"
                                        onClick={() => setTopicModal({ mode: 'edit', chain: existing, slices: exSlices })}
                                      >
                                        <Edit3 size={13} /> Edit Chain
                                      </button>
                                    </>
                                  ) : (
                                    <button
                                      className="btn btn-primary btn-sm"
                                      onClick={() =>
                                        setTopicModal({
                                          mode: 'create',
                                          preset: { subject: subId, paper: effPaper, chapterNumber: chNum, chapterName: chName },
                                        })
                                      }
                                    >
                                      <Plus size={13} /> Schedule
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </>
                    );
                  })()
                ) : (
                  (() => {
                    const csId = studioSubjectKey.slice(7);
                    const cs = sharedStores.customSubjects.find((x) => x.id === csId);
                    if (!cs) return <div style={{ color: 'var(--text-3)' }}>Select a subject on the left.</div>;
                    const css = colorHexToCss(cs.colorHex);
                    const linkedChains = liveChains.filter((c) => sharedStores.chainLinks[c.chainId]?.customSubjectId === cs.id);
                    return (
                      <>
                        <div className="card-header" style={{ marginBottom: 0 }}>
                          <div>
                            <h2 className="section-title" style={{ color: css }}>
                              ★ {cs.name.toUpperCase()} ({cs.shortCode})
                            </h2>
                            <div style={{ fontSize: 12.5, color: 'var(--text-2)', marginTop: 4 }}>
                              {cs.isSinglePaperOnly ? 'Single Paper' : '1st & 2nd Paper'} • {cs.cognitiveCategory}
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: 8 }}>
                            <button
                              className="btn btn-sm"
                              onClick={() => setCustomSubModal({ subject: cs, linkedChains })}
                            >
                              <Edit3 size={13} /> Edit Subject
                            </button>
                            <button
                              className="btn btn-primary btn-sm"
                              onClick={() => setTopicModal({ mode: 'create', preset: { customSubjectId: cs.id } })}
                            >
                              <Plus size={13} /> Add Chapter
                            </button>
                          </div>
                        </div>

                        {linkedChains.length === 0 ? (
                          <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-3)' }}>
                            No chapters scheduled for {cs.name} yet.
                          </div>
                        ) : (
                          <div style={{ display: 'grid', gap: 8 }}>
                            {linkedChains.map((c) => {
                              const cSlices = slicesByChain[c.chainId] || [];
                              return (
                                <div key={c.chainId} className="chapter-row">
                                  <div>
                                    <div style={{ fontFamily: 'var(--mono)', fontSize: 11, color: css }}>
                                      Ch {c.chapterNumber} • {c.totalDays} days
                                    </div>
                                    <div style={{ fontWeight: 700 }}>{c.chapterName}</div>
                                  </div>
                                  <div style={{ display: 'flex', gap: 6 }}>
                                    <button
                                      className="btn btn-sm"
                                      onClick={() => setTopicModal({ mode: 'edit', chain: c, slices: cSlices })}
                                    >
                                      <Edit3 size={13} /> Edit
                                    </button>
                                    <button className="btn btn-danger btn-sm" onClick={() => handleDeleteChain(c)}>
                                      <Trash2 size={13} />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </>
                    );
                  })()
                )}
              </div>
            </div>
          )}

          {/* TAB 4: BATCH EXAMS */}
          {activeTab === 'batchExams' && (
            <>
              <div className="card-header" style={{ marginBottom: 0 }}>
                <h2 className="section-title" style={{ color: 'var(--magenta)' }}>
                  📝 PRIVATE / COACHING BATCH EXAM RADAR ({(sharedStores.batchExams || []).length})
                </h2>
                <button className="btn btn-primary btn-sm" onClick={() => setBatchExamModal({})}>
                  <Plus size={14} /> Schedule Batch Exam <kbd>Shift+B</kbd>
                </button>
              </div>

              {(sharedStores.batchExams || []).length === 0 ? (
                <div className="card" style={{ textAlign: 'center', padding: 40, color: 'var(--text-2)' }}>
                  No batch exams scheduled yet. Press <kbd>Shift+B</kbd> to add one.
                </div>
              ) : (
                <div className="chains-grid">
                  {(sharedStores.batchExams || []).map((ex) => {
                    const daysLeft = Number(ex.examDateEpochDay) - today;
                    const pct = Math.min(100, Math.round((Number(ex.studyHoursLogged || 0) / Math.max(0.1, Number(ex.aiEstimatedTotalStudyHours || 4))) * 100));
                    return (
                      <div key={ex.examId} className="chain-card" style={{ opacity: ex.isCompleted ? 0.65 : 1 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                          <div>
                            <div className="slice-eyebrow">
                              <span className="tag" style={{ color: '#e879f9', borderColor: 'rgba(217,70,239,0.5)' }}>
                                {ex.batchOrCoachingName}
                              </span>
                              <span className={`tag ${daysLeft <= 2 && !ex.isCompleted ? 'tag-overdue' : ''}`}>
                                {ex.isCompleted ? '✅ COMPLETED' : daysLeft === 0 ? '🎯 TODAY' : daysLeft < 0 ? `${-daysLeft}d ago` : `⏳ ${daysLeft}d left`}
                              </span>
                            </div>
                            <div style={{ fontSize: 16, fontWeight: 800, marginTop: 4 }}>
                              {ex.subjectName} {ex.paperName !== 'Single Paper' ? `(${ex.paperName})` : ''}
                            </div>
                            <div style={{ fontSize: 13, color: 'var(--text-2)' }}>{ex.chapterNumbersAndTitles}</div>
                          </div>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button className="btn btn-icon" onClick={() => setBatchExamModal({ exam: ex })} title="Edit Batch Exam">
                              <Edit3 size={14} />
                            </button>
                            <button
                              className="btn btn-icon btn-danger"
                              onClick={async () => {
                                if (!window.confirm(`Delete batch exam "${ex.subjectName} — ${ex.chapterNumbersAndTitles}"?`)) return;
                                await deleteBatchExam(user.uid, ex.examId);
                                showToast('🗑️ Deleted batch exam');
                              }}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>

                        <div style={{ fontSize: 12, fontFamily: 'var(--mono)', color: 'var(--amber)' }}>
                          {ex.aiDifficultyLabel} • {ex.mcqCount} MCQ / {ex.cqCount} CQ • {formatEpochDayShort(ex.examDateEpochDay)}
                        </div>

                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontFamily: 'var(--mono)', color: 'var(--text-2)', marginBottom: 4 }}>
                            <span>
                              Prepped: {Number(ex.studyHoursLogged || 0).toFixed(1)}h / {Number(ex.aiEstimatedTotalStudyHours || 4).toFixed(1)}h ({pct}%)
                            </span>
                            <span>Importance {ex.aiImportanceScore}/100</span>
                          </div>
                          <div className="xp-bar">
                            <div className="xp-bar-fill" style={{ width: `${pct}%`, background: 'var(--magenta)' }} />
                          </div>
                        </div>

                        {ex.aiPrepStrategyAdvice && (
                          <div style={{ fontSize: 12, color: 'var(--text-2)', background: 'var(--bg)', padding: 9, borderRadius: 8 }}>
                            💡 {ex.aiPrepStrategyAdvice}
                          </div>
                        )}

                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <button
                            className="btn btn-sm"
                            onClick={() => updateBatchExamProgress(user.uid, ex.examId, { deltaHours: 0.5 })}
                          >
                            +30m Studied
                          </button>
                          <button
                            className="btn btn-sm"
                            onClick={async () => {
                              await createPrepSlicesForBatchExam(user.uid, ex, sharedStores.customSubjects);
                              showToast(`🚀 Added Exam Prep slices for ${ex.subjectName}!`);
                            }}
                          >
                            🚀 Boost Prep Slices
                          </button>
                          <button
                            className="btn btn-emerald btn-sm"
                            onClick={() => updateBatchExamProgress(user.uid, ex.examId, { isCompleted: !ex.isCompleted })}
                          >
                            {ex.isCompleted ? 'Reopen' : 'Mark Done'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* TAB 5: COUNTDOWNS & ANALYTICS */}
          {activeTab === 'analytics' && (
            <>
              <div className="card">
                <div className="card-header">
                  <h2 className="section-title">⏳ EXAM COUNTDOWNS ({liveExams.length})</h2>
                  <button className="btn btn-primary btn-sm" onClick={() => setCountdownModal({})}>
                    <Plus size={14} /> Add Countdown <kbd>Shift+E</kbd>
                  </button>
                </div>

                {liveExams.length === 0 ? (
                  <div style={{ color: 'var(--text-3)', fontSize: 13 }}>No exam countdowns yet.</div>
                ) : (
                  <div style={{ display: 'grid', gap: 8 }}>
                    {liveExams.map((ex) => {
                      const dLeft = Number(ex.targetDateEpochDay) - today;
                      return (
                        <div key={ex.examId} className="chapter-row">
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <strong style={{ fontSize: 15 }}>{ex.examTitle}</strong>
                              {ex.isPrimaryPinned && <span className="tag" style={{ color: 'var(--cyan)' }}>📌 PINNED</span>}
                            </div>
                            <div style={{ fontFamily: 'var(--mono)', fontSize: 12, color: 'var(--text-2)', marginTop: 3 }}>
                              {formatEpochDayShort(ex.targetDateEpochDay)} ({epochDayToIsoDate(ex.targetDateEpochDay)}) •{' '}
                              {dLeft > 0 ? `${dLeft} Days Left` : dLeft === 0 ? 'EXAM TODAY!' : `${-dLeft}d ago`}
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: 6 }}>
                            {!ex.isPrimaryPinned && (
                              <button className="btn btn-sm" onClick={() => pinExamCountdown(user.uid, ex.examId, liveExams)}>
                                📌 Pin
                              </button>
                            )}
                            <button className="btn btn-icon" onClick={() => setCountdownModal({ exam: ex })}>
                              <Edit3 size={14} />
                            </button>
                            <button
                              className="btn btn-icon btn-danger"
                              onClick={async () => {
                                await deleteExamCountdown(user.uid, ex.examId);
                                showToast(`🗑️ Deleted countdown ${ex.examTitle}`);
                              }}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="card">
                <div className="card-header">
                  <div>
                    <h2 className="section-title" style={{ color: 'var(--emerald)' }}>
                      🔥 12-WEEK WEIGHTED EFFORT HEATMAP
                    </h2>
                    <div style={{ fontSize: 12, color: 'var(--text-2)', marginTop: 2 }}>
                      Formula: (Completed Slices × 25) + (Problems Solved × 5)
                    </div>
                  </div>
                  <span style={{ fontFamily: 'var(--mono)', fontSize: 12, color: 'var(--cyan)' }}>
                    🧠 {neuroSessions.length} Neuro-Gym Sessions Logged
                  </span>
                </div>
                <div className="heatmap-grid">
                  {heatmapWeeks.map((col, cIdx) => (
                    <div key={cIdx} className="heatmap-col">
                      {col.map((cell) => (
                        <div
                          key={cell.epoch}
                          className={`heatmap-cell ${cell.level > 0 ? `l${cell.level}` : ''}`}
                          title={`${formatEpochDayShort(cell.epoch)}: ${cell.score} pts (${cell.completed} slices, ${cell.problems} problems)`}
                        />
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>

        {/* PERSISTENT BOTTOM SHORTCUT BAR */}
        <footer className="shortcut-bar">
          <span className="shortcut-hint"><kbd>N</kbd> New Topic</span>
          <span className="shortcut-hint"><kbd>J</kbd>/<kbd>K</kbd> Navigate</span>
          <span className="shortcut-hint"><kbd>Space</kbd> Complete</span>
          <span className="shortcut-hint"><kbd>E</kbd> Edit</span>
          <span className="shortcut-hint"><kbd>+</kbd>/<kbd>-</kbd> Problems</span>
          <span className="shortcut-hint"><kbd>P</kbd> +1d Push</span>
          <span className="shortcut-hint"><kbd>[</kbd>/<kbd>]</kbd> Day</span>
          <span className="shortcut-hint"><kbd>Ctrl+K</kbd> Commands</span>
          <span className="shortcut-hint"><kbd>?</kbd> All Shortcuts</span>
        </footer>
      </main>

      {/* MODALS */}
      {showPalette && <CommandPalette actions={commandActions} onClose={() => setShowPalette(false)} />}
      {showShortcuts && <ShortcutsModal onClose={() => setShowShortcuts(false)} />}
      {showApiModal && <AntigravityApiModal user={user} onClose={() => setShowApiModal(false)} />}

      {topicModal && (
        <TopicModal
          mode={topicModal.mode}
          initialChain={topicModal.chain || null}
          initialSlices={topicModal.slices || []}
          initialPreset={topicModal.preset || null}
          customSubjects={sharedStores.customSubjects}
          chainLinks={sharedStores.chainLinks}
          existingChains={liveChains}
          defaultStartEpochDay={showOverdueFilter ? today : selectedDate}
          onClose={() => setTopicModal(null)}
          onSave={async (payload) => {
            if (topicModal.mode === 'edit' && topicModal.chain) {
              await updateTopicChain(
                user.uid,
                topicModal.chain,
                topicModal.slices || [],
                payload,
                sharedStores.chainLinks[topicModal.chain.chainId] || null
              );
              showToast(`✏️ Updated ${payload.chapterName} — synced live to phone!`);
            } else {
              await createTopicChain(user.uid, payload);
              setShowOverdueFilter(false);
              setSelectedDate(payload.startDateEpochDay);
              showToast(`⚡ Created ${payload.totalDays}-day chain — synced live to phone!`);
            }
          }}
        />
      )}

      {sliceModal && (
        <SliceEditModal
          slice={sliceModal}
          parentChain={chainsById[sliceModal.chainId]}
          onClose={() => setSliceModal(null)}
          onSave={async (edits) => {
            await updateSingleSlice(
              user.uid,
              sliceModal,
              edits,
              chainsById[sliceModal.chainId],
              slicesByChain[sliceModal.chainId] || []
            );
            showToast(`✏️ Updated ${sliceModal.shortBadge}`);
          }}
          onDeleteSingle={() => handleDeleteSlice(sliceModal)}
        />
      )}

      {customSubModal && (
        <CustomSubjectModal
          initialSubject={customSubModal.subject || null}
          linkedChainsCount={customSubModal.linkedChains?.length || 0}
          onClose={() => setCustomSubModal(null)}
          onSave={async (subInput, editingId, recreateLinked) => {
            await saveCustomSubject(
              user.uid,
              subInput,
              editingId,
              customSubModal.linkedChains || [],
              liveSlices,
              recreateLinked
            );
            showToast(editingId ? `✏️ Updated custom subject ${subInput.name}` : `★ Created custom subject ${subInput.name}`);
          }}
        />
      )}

      {batchExamModal && (
        <BatchExamModal
          initialExam={batchExamModal.exam || null}
          customSubjects={sharedStores.customSubjects}
          onClose={() => setBatchExamModal(null)}
          onSave={async (input, oldId, autoCreateSlices) => {
            const saved = await saveBatchExam(user.uid, input, oldId);
            if (autoCreateSlices) {
              await createPrepSlicesForBatchExam(user.uid, saved, sharedStores.customSubjects);
            }
            showToast(oldId ? `✏️ Updated ${saved.subjectName} Batch Exam` : `📝 Scheduled ${saved.subjectName} Batch Exam`);
          }}
        />
      )}

      {countdownModal && (
        <ExamCountdownModal
          initialExam={countdownModal.exam || null}
          onClose={() => setCountdownModal(null)}
          onSave={async (input, oldId) => {
            const saved = await saveExamCountdown(user.uid, input, oldId, liveExams);
            showToast(`⏳ Saved countdown "${saved.examTitle}"`);
          }}
        />
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
