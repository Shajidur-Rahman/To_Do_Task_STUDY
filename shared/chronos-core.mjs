/**
 * Chronos HSC: Shared Core Engine (ESM)
 * 100% schema-compatible with Android app (Entities.kt, Enums.kt, HscSyllabusCatalog.kt,
 * StudyRepository.kt, CustomSubjectAndAiStore.kt, BatchExamStore.kt, FirebaseSyncManager.kt).
 */

export const FIREBASE_CONFIG = {
  projectId: 'to-do-task-842bb',
  appId: '1:180920389048:web:72d238b203496e90fdd34d',
  storageBucket: 'to-do-task-842bb.firebasestorage.app',
  apiKey: 'AIzaSyAfE8xJn4AwI_rOa7Hvk84kVuBBUGqO37Q',
  authDomain: 'to-do-task-842bb.firebaseapp.com',
  messagingSenderId: '180920389048',
  measurementId: 'G-2SNT794WFK',
};

export const MAX_TOMBSTONES = 1500;

export const HSC_SUBJECTS = {
  PHYSICS: { id: 'PHYSICS', fullName: 'Physics', shortCode: 'P', colorHex: 0xFF00E5FF, hexCss: '#00E5FF', isSinglePaperOnly: false },
  CHEMISTRY: { id: 'CHEMISTRY', fullName: 'Chemistry', shortCode: 'C', colorHex: 0xFFFF6D00, hexCss: '#FF6D00', isSinglePaperOnly: false },
  HIGHER_MATH: { id: 'HIGHER_MATH', fullName: 'Higher Math', shortCode: 'H', colorHex: 0xFFD500F9, hexCss: '#D500F9', isSinglePaperOnly: false },
  BIOLOGY: { id: 'BIOLOGY', fullName: 'Biology', shortCode: 'B', colorHex: 0xFF00E676, hexCss: '#00E676', isSinglePaperOnly: false },
  ICT: { id: 'ICT', fullName: 'ICT', shortCode: 'ICT', colorHex: 0xFFFFEA00, hexCss: '#FFEA00', isSinglePaperOnly: true },
  BANGLA: { id: 'BANGLA', fullName: 'Bangla', shortCode: 'BN', colorHex: 0xFFFF4081, hexCss: '#FF4081', isSinglePaperOnly: false },
  ENGLISH: { id: 'ENGLISH', fullName: 'English', shortCode: 'EN', colorHex: 0xFF536DFE, hexCss: '#536DFE', isSinglePaperOnly: false },
};

export const HSC_SUBJECT_LIST = [
  HSC_SUBJECTS.PHYSICS,
  HSC_SUBJECTS.CHEMISTRY,
  HSC_SUBJECTS.HIGHER_MATH,
  HSC_SUBJECTS.BIOLOGY,
  HSC_SUBJECTS.ICT,
  HSC_SUBJECTS.BANGLA,
  HSC_SUBJECTS.ENGLISH,
];

export const HSC_PAPERS = {
  FIRST_PAPER: { id: 'FIRST_PAPER', fullName: '1st Paper', shortCode: 'F', compactTitleLabel: '1st' },
  SECOND_PAPER: { id: 'SECOND_PAPER', fullName: '2nd Paper', shortCode: 'S', compactTitleLabel: '2nd' },
  SINGLE: { id: 'SINGLE', fullName: 'Single Paper', shortCode: '', compactTitleLabel: '' },
};

export const DISTRIBUTION_CURVES = {
  CONCEPT_TO_PROBLEM: {
    id: 'CONCEPT_TO_PROBLEM',
    title: 'Concept-to-Problem Curve',
    subtitle: 'Day 1: Theory/Lecture -> Middle: Textbook -> Final: Question Bank',
  },
  FLAT: {
    id: 'FLAT',
    title: 'Flat Distribution',
    subtitle: 'Equal daily workload across all slices',
  },
};

export const ENERGY_LEVELS = {
  HIGH_FOCUS: { id: 'HIGH_FOCUS', label: '100% High Focus', batteryPercent: 100, emoji: '⚡', sortWeight: 3 },
  MEDIUM: { id: 'MEDIUM', label: '50% Medium', batteryPercent: 50, emoji: '🔋', sortWeight: 2 },
  ZOMBIE_MODE: { id: 'ZOMBIE_MODE', label: '15% Zombie Mode', batteryPercent: 15, emoji: '🧟', sortWeight: 1 },
};

export const COGNITIVE_CATEGORIES = {
  HEAVY_ANALYTICAL: { id: 'HEAVY_ANALYTICAL', label: 'Heavy Analytical / Math-Like', icon: '🧠', shortDesc: 'Calculation, derivations, logic' },
  BALANCED_CONCEPTUAL: { id: 'BALANCED_CONCEPTUAL', label: 'Balanced / Conceptual', icon: '⚖️', shortDesc: 'Mixed theory and application' },
  SOFT_MEMORIZATION: { id: 'SOFT_MEMORIZATION', label: 'Soft / Memorization & Verbal', icon: '📖', shortDesc: 'Reading, vocabulary, memorization, light review' },
};

export const EXAM_FORMAT_MODES = {
  MCQ_ONLY: { id: 'MCQ_ONLY', label: 'MCQ Only', icon: '⚡' },
  CQ_ONLY: { id: 'CQ_ONLY', label: 'CQ Only', icon: '✍️' },
  MCQ_AND_CQ_BOTH: { id: 'MCQ_AND_CQ_BOTH', label: 'MCQ + CQ Both', icon: '🔥' },
};

export const CONFIDENCE_RATINGS = {
  BRUTAL: { id: 'BRUTAL', title: 'Brutal (Hard)', intervalsInDays: [2, 5, 14] },
  MEDIUM: { id: 'MEDIUM', title: 'Medium (Good)', intervalsInDays: [3, 7, 21] },
  EASY: { id: 'EASY', title: 'Easy (Mastered)', intervalsInDays: [5, 14, 30] },
};

export const CUSTOM_COLOR_PRESETS = [
  { hexCss: '#00E5FF', colorHex: 4278255615, name: 'Cyan' },
  { hexCss: '#FF6D00', colorHex: 4294929664, name: 'Orange' },
  { hexCss: '#D500F9', colorHex: 4292149497, name: 'Magenta' },
  { hexCss: '#00E676', colorHex: 4278255222, name: 'Emerald' },
  { hexCss: '#FFEA00', colorHex: 4294961664, name: 'Yellow' },
  { hexCss: '#FF1744', colorHex: 4294907716, name: 'Crimson' },
  { hexCss: '#3D5AFE', colorHex: 4282211070, name: 'Indigo' },
  { hexCss: '#1DE9B6', colorHex: 4280150454, name: 'Teal' },
];

export const HSC_SYLLABUS_CATALOG = {
  PHYSICS: {
    FIRST_PAPER: [
      'ভৌত জগৎ ও পরিমাপ',
      'ভেক্টর',
      'গতিবিদ্যা',
      'নিউটনিয়ান বলবিদ্যা',
      'কাজ, শক্তি ও ক্ষমতা',
      'মহাকর্ষ ও অভিকর্ষ',
      'পদার্থের গাঠনিক ধর্ম',
      'পর্যাবৃত্ত গতি',
      'তরঙ্গ',
      'আদর্শ গ্যাস ও গ্যাসের গতিতত্ত্ব',
    ],
    SECOND_PAPER: [
      'তাপগতিবিদ্যা',
      'স্থির তড়িৎ',
      'চল তড়িৎ',
      'তড়িৎ প্রবাহের চৌম্বক ক্রিয়া ও চুম্বকত্ব',
      'তাড়িতচৌম্বক আবেশ ও পরিবর্তী প্রবাহ',
      'জ্যামিতিক আলোকবিজ্ঞান',
      'ভৌত আলোকবিজ্ঞান',
      'আধুনিক পদার্থবিজ্ঞানের সূচনা',
      'পরমাণুর মডেল এবং নিউক্লিয়ার পদার্থবিজ্ঞান',
      'সেমিকন্ডাক্টর ও ইলেকট্রনিক্স',
      'জ্যোতির্বিজ্ঞান',
    ],
  },
  CHEMISTRY: {
    FIRST_PAPER: [
      'ল্যাবরেটরির নিরাপদ ব্যবহার',
      'গুণগত রসায়ন',
      'মৌলের পর্যায়বৃত্ত ধর্ম ও রাসায়নিক বন্ধন',
      'রাসায়নিক পরিবর্তন',
      'কর্মমুখী রসায়ন',
    ],
    SECOND_PAPER: [
      'পরিবেশ রসায়ন',
      'জৈব রসায়ন',
      'পরিমাণগত রসায়ন',
      'তড়িৎ রসায়ন',
      'অর্থনৈতিক রসায়ন',
    ],
  },
  HIGHER_MATH: {
    FIRST_PAPER: [
      'ম্যাট্রিক্স ও নির্ণায়ক',
      'ভেক্টর',
      'সরলরেখা',
      'বৃত্ত',
      'বিন্যাস ও সমাবেশ',
      'ত্রিকোণমিতিক অনুপাত',
      'সংযুক্ত কোণের ত্রিকোণমিতিক অনুপাত',
      'ফাংশন ও ফাংশনের লেখচিত্র',
      'অন্তরীকরণ',
      'যোগজীকরণ',
    ],
    SECOND_PAPER: [
      'বাস্তব সংখ্যা ও অসমতা',
      'যোগাশ্রয়ী প্রোগ্রাম',
      'জটিল সংখ্যা',
      'বহুপদী ও বহুপদী সমীকরণ',
      'দ্বিপদী বিস্তৃতি',
      'কনিক',
      'বিপরীত ত্রিকোণমিতিক ফাংশন ও ত্রিকোণমিতিক সমীকরণ',
      'স্থিতিবিদ্যা',
      'সমতলে বস্তুকণার গতি',
      'বিস্তার পরিমাপ ও সম্ভাবনা',
    ],
  },
  BIOLOGY: {
    FIRST_PAPER: [
      'কোষ ও এর গঠন',
      'কোষ বিভাজন',
      'কোষ রসায়ন',
      'অণুজীব',
      'শৈবাল ও ছত্রাক',
      'ব্রায়োফাইটা ও টেরিডোফাইটা',
      'নগ্নবীজী ও আবৃতবীজী উদ্ভিদ',
      'টিস্যু ও টিস্যুতন্ত্র',
      'উদ্ভিদ শারীরতত্ত্ব',
      'উদ্ভিদ প্রজনন',
      'জীবপ্রযুক্তি',
      'জীবের পরিবেশ, বিস্তার ও সংরক্ষণ',
    ],
    SECOND_PAPER: [
      'প্রাণীর বিভিন্নতা ও শ্রেণিবিন্যাস',
      'প্রাণীর পরিচিতি (হাইড্রা, ঘাসফড়িং, রুই মাছ)',
      'মানব শারীরতত্ত্ব: পরিপাক ও শোষণ',
      'মানব শারীরতত্ত্ব: রক্ত ও সঞ্চালন',
      'মানব শারীরতত্ত্ব: শ্বসন ও শ্বাসক্রিয়া',
      'মানব শারীরতত্ত্ব: বর্জ্য ও নিষ্কাশন',
      'মানব শারীরতত্ত্ব: চলন ও অঙ্গচালনা',
      'মানব শারীরতত্ত্ব: সমন্বয় ও নিয়ন্ত্রণ',
      'মানব জীবনের ধারাবাহিকতা',
      'মানবদেহের প্রতিরক্ষা',
      'জিনতত্ত্ব ও বিবর্তন',
      'প্রাণীর আচরণ',
    ],
  },
  ICT: {
    SINGLE: [
      'তথ্য ও যোগাযোগ প্রযুক্তি: বিশ্ব ও বাংলাদেশ প্রেক্ষিত',
      'কমিউনিকেশন সিস্টেমস ও নেটওয়ার্কিং',
      'সংখ্যা পদ্ধতি ও ডিজিটাল ডিভাইস',
      'ওয়েব ডিজাইন পরিচিতি এবং HTML',
      'প্রোগ্রামিং ভাষা',
      'ডেটাবেজ ম্যানেজমেন্ট সিস্টেম',
    ],
  },
  BANGLA: {
    FIRST_PAPER: [
      'অপরিচিতা (গদ্য)',
      'বিলাসী (গদ্য)',
      'আমার পথ (গদ্য)',
      'মানব-কল্যাণ (গদ্য)',
      'মাসি-পিসি (গদ্য)',
      'বায়ান্নর দিনগুলো (গদ্য)',
      'রেইনকোট (গদ্য)',
      'সোনার তরী (কবিতা)',
      'বিদ্রোহী (কবিতা)',
      'প্রতিদান (কবিতা)',
      'তাহারেই পড়ে মনে (কবিতা)',
      'আঠারো বছর বয়স (কবিতা)',
      'ফেব্রুয়ারি ১৯৬৯ (কবিতা)',
      'লালসালু (উপন্যাস)',
      'সিরাজউদ্দৌলা (নাটক)',
    ],
    SECOND_PAPER: [
      'বাংলা উচ্চারণের নিয়ম',
      'বাংলা বানানের নিয়ম',
      'বাংলা ভাষার ব্যাকরণিক শব্দশ্রেণি',
      'বাংলা শব্দ গঠন (উপসর্গ ও প্রত্যয়)',
      'সমাস',
      'বাক্যতত্ত্ব',
      'বাংলা ভাষার অপপ্রয়োগ ও শুদ্ধ প্রয়োগ',
      'পারিভাষিক শব্দ ও অনুবাদ',
      'দিনলিপি, অভিজ্ঞতা, ভাষণ ও প্রতিবেদন',
      'বৈদ্যুতিন চিঠি ও আবেদনপত্র',
      'সারাংশ, সারমর্ম ও ভাবসম্প্রসারণ',
      'সংলাপ, খুদে গল্প ও প্রবন্ধ রচনা',
    ],
  },
  ENGLISH: {
    FIRST_PAPER: [
      'ইতিহাস গড়ার মানুষ ও প্রতিষ্ঠান (People Making History)',
      'শিক্ষা ও জীবন (Education & Life)',
      'স্বপ্ন ও তারুণ্য (Dreams & Youth)',
      'মানবিক সম্পর্ক ও বয়ঃসন্ধিকাল (Adolescence)',
      'মানবাধিকার ও শান্তি (Human Rights & Peace)',
      'পরিবেশ ও প্রকৃতি (Environment & Nature)',
      'শিল্পকলা, সংগীত ও লোকশিল্প (Art & Craft)',
      'পুরাণ ও সাহিত্য (Myths & Literature)',
      'প্যাসেজ, ফ্লো-চার্ট ও সামারি (Comprehension & Summary)',
      'শূন্যস্থান পূরণ ও রি-অ্যারেঞ্জ (Cloze Test & Rearranging)',
      'প্যারাগ্রাফ, স্টোরি ও চিঠি (Paragraph, Story & Letter)',
      'গ্রাফ-চার্ট ও থিম রাইটিং (Graph/Chart & Theme)',
    ],
    SECOND_PAPER: [
      'আর্টিকেল ও প্রিপোজিশন (Articles & Prepositions)',
      'বিশেষ শব্দ ও ফ্রেজের ব্যবহার (Words & Phrases)',
      'অসম্পূর্ণ বাক্য সম্পূর্ণকরণ (Completing Sentences)',
      'ভার্বের সঠিক রূপ (Right Form of Verbs)',
      'ন্যারেশন / উক্তি পরিবর্তন (Narrative Style)',
      'মডিফায়ার (Modifiers)',
      'সেনটেন্স কানেক্টর (Sentence Connectors)',
      'সমার্থক ও বিপরীতার্থক শব্দ (Synonym & Antonym)',
      'বিরামচিহ্ন (Punctuation)',
      'আবেদনপত্র ও ইমেইল (Formal Letter & Email)',
      'প্রতিবেদন ও অনুচ্ছেদ রচনা (Report & Paragraph)',
      'রচনা লিখন (Composition / Essay)',
    ],
  },
};

const BANGLA_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function toBanglaDigits(num) {
  return String(num)
    .split('')
    .map((ch) => (ch >= '0' && ch <= '9' ? BANGLA_DIGITS[Number(ch)] : ch))
    .join('');
}

export function generateUuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function colorHexToCss(colorHex) {
  if (typeof colorHex === 'string' && colorHex.startsWith('#')) return colorHex;
  const num = Number(colorHex) >>> 0;
  return '#' + (num & 0xffffff).toString(16).padStart(6, '0').toUpperCase();
}

export function cssHexToColorLong(hexCss) {
  const clean = String(hexCss || '#00E5FF').replace('#', '').trim().slice(0, 6);
  const rgb = parseInt(clean.padStart(6, '0'), 16);
  if (Number.isNaN(rgb)) return 4278255615;
  return 0xff000000 + rgb;
}

export function todayEpochDay() {
  const now = new Date();
  return Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000);
}

export function isoDateToEpochDay(isoStr) {
  if (!isoStr) return todayEpochDay();
  const [y, m, d] = String(isoStr).split('-').map(Number);
  if (!y || !m || !d) return todayEpochDay();
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
}

export function epochDayToIsoDate(epochDay) {
  const dt = new Date(Number(epochDay) * 86400000);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatEpochDayShort(epochDay) {
  const dt = new Date(Number(epochDay) * 86400000);
  return dt.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export function getChaptersFor(subjectId, paperId) {
  const sub = HSC_SUBJECTS[subjectId] || HSC_SUBJECTS.PHYSICS;
  const effPaper = sub.isSinglePaperOnly ? 'SINGLE' : paperId === 'SECOND_PAPER' ? 'SECOND_PAPER' : 'FIRST_PAPER';
  return HSC_SYLLABUS_CATALOG[sub.id]?.[effPaper] || [];
}

export function getChapterNameBangla(subjectId, paperId, chapterNumber) {
  const chapters = getChaptersFor(subjectId, paperId);
  return chapters[chapterNumber - 1] || `অধ্যায় ${toBanglaDigits(chapterNumber)}`;
}

export function phaseTagForDay(distributionCurve, dayIndexOneBased, totalDays) {
  if (distributionCurve === 'FLAT') return 'Standard Slice';
  if (totalDays === 1) return 'Full Chapter Mastery';
  if (dayIndexOneBased === 1) return 'Theory & Lecture';
  if (dayIndexOneBased === totalDays) return 'Question Bank & Timed Test';
  return 'Textbook & Examples';
}

export function formatSliceDisplayTitle({
  subjectId,
  paperId,
  chapterNumber,
  sliceNumber,
  chapterName,
  customSubject = null,
}) {
  const bnCh = toBanglaDigits(chapterNumber);
  const bnSlice = toBanglaDigits(sliceNumber);
  if (customSubject) {
    const hasSecond = !customSubject.isSinglePaperOnly;
    const paperMeta = HSC_PAPERS[paperId] || HSC_PAPERS.SINGLE;
    const paperSuffix = hasSecond && paperId !== 'SINGLE' ? ` ${paperMeta.compactTitleLabel}` : '';
    const cleanTopic = (chapterName || '').trim() || `অধ্যায় ${bnCh}`;
    return `${customSubject.name}${paperSuffix} • অধ্যায় ${bnCh} (${bnSlice}): ${cleanTopic}`;
  }
  const sub = HSC_SUBJECTS[subjectId] || HSC_SUBJECTS.PHYSICS;
  const paperMeta = HSC_PAPERS[paperId] || HSC_PAPERS.FIRST_PAPER;
  const subjectAndPaper =
    sub.isSinglePaperOnly || paperId === 'SINGLE'
      ? sub.fullName
      : `${sub.fullName} ${paperMeta.compactTitleLabel}`;
  const cleanTopic = (chapterName || '').trim() || getChapterNameBangla(subjectId, paperId, chapterNumber);
  return `${subjectAndPaper} • অধ্যায় ${bnCh} (${bnSlice}): ${cleanTopic}`;
}

export function formatShortBadge({ subjectId, paperId, chapterNumber, sliceNumber, customSubject = null }) {
  if (customSubject) {
    const hasSecond = !customSubject.isSinglePaperOnly;
    const paperMeta = HSC_PAPERS[paperId] || HSC_PAPERS.SINGLE;
    const paperCode = hasSecond && paperId !== 'SINGLE' ? paperMeta.shortCode : '';
    return `${customSubject.shortCode}${paperCode} Ch ${chapterNumber}-${sliceNumber}`;
  }
  const sub = HSC_SUBJECTS[subjectId] || HSC_SUBJECTS.PHYSICS;
  const paperMeta = HSC_PAPERS[paperId] || HSC_PAPERS.FIRST_PAPER;
  const prefix = sub.isSinglePaperOnly || paperId === 'SINGLE' ? sub.shortCode : `${sub.shortCode}${paperMeta.shortCode}`;
  return `${prefix} Ch ${chapterNumber}-${sliceNumber}`;
}

export function buildStructuredTopicChain({
  subject = 'PHYSICS',
  paper = 'FIRST_PAPER',
  chapterNumber = 1,
  chapterName = '',
  totalDays = 4,
  startDateEpochDay = todayEpochDay(),
  distributionCurve = 'CONCEPT_TO_PROBLEM',
  dailyProblemTarget = 5,
  energyLevel = 'HIGH_FOCUS',
  linkedPreviousChainId = null,
  customSubject = null,
  deviceId = 'web-pc',
  now = Date.now(),
}) {
  const safeSubject = HSC_SUBJECTS[subject] ? subject : 'ICT';
  const isSinglePaper = customSubject ? Boolean(customSubject.isSinglePaperOnly) : HSC_SUBJECTS[safeSubject].isSinglePaperOnly;
  const effectivePaper = isSinglePaper ? 'SINGLE' : paper === 'SECOND_PAPER' ? 'SECOND_PAPER' : 'FIRST_PAPER';
  const safeTotalDays = Math.max(1, Math.min(15, Number(totalDays) || 1));
  const safeChapterNo = Math.max(1, Math.min(15, Number(chapterNumber) || 1));
  const safeProblems = Math.max(0, Math.min(30, Number(dailyProblemTarget ?? 5)));
  const cleanChapterName =
    (chapterName || '').trim() ||
    (customSubject
      ? `অধ্যায় ${toBanglaDigits(safeChapterNo)}`
      : getChapterNameBangla(safeSubject, effectivePaper, safeChapterNo));

  const chainId = generateUuid();
  const bossMaxHp = safeTotalDays * 100;

  const chain = {
    chainId,
    subject: customSubject ? customSubject.baseSubject || 'ICT' : safeSubject,
    paper: effectivePaper,
    chapterNumber: safeChapterNo,
    chapterName: cleanChapterName,
    totalDays: safeTotalDays,
    distributionCurve: DISTRIBUTION_CURVES[distributionCurve] ? distributionCurve : 'CONCEPT_TO_PROBLEM',
    energyLevel: ENERGY_LEVELS[energyLevel] ? energyLevel : 'HIGH_FOCUS',
    dailyProblemTarget: safeProblems,
    createdAtEpochDay: todayEpochDay(),
    bossMaxHp,
    bossBonusShieldHp: 0,
    isChainCompleted: false,
    linkedPreviousChainId: linkedPreviousChainId || null,
    lastUpdatedByDeviceId: deviceId,
    lastModifiedTimestamp: now,
  };

  const slices = [];
  for (let dayIndex = 1; dayIndex <= safeTotalDays; dayIndex++) {
    const sliceDateEpoch = Number(startDateEpochDay) + (dayIndex - 1);
    slices.push({
      sliceId: generateUuid(),
      chainId,
      sliceNumber: dayIndex,
      totalSlicesInChain: safeTotalDays,
      displayTitle: formatSliceDisplayTitle({
        subjectId: chain.subject,
        paperId: effectivePaper,
        chapterNumber: safeChapterNo,
        sliceNumber: dayIndex,
        chapterName: cleanChapterName,
        customSubject,
      }),
      shortBadge: formatShortBadge({
        subjectId: chain.subject,
        paperId: effectivePaper,
        chapterNumber: safeChapterNo,
        sliceNumber: dayIndex,
        customSubject,
      }),
      phaseTag: phaseTagForDay(chain.distributionCurve, dayIndex, safeTotalDays),
      scheduledDateEpochDay: sliceDateEpoch,
      problemsCompleted: 0,
      problemsTarget: safeProblems,
      isCompleted: false,
      completedAtTimestamp: null,
      isRetentionEcho: false,
      echoIntervalDays: null,
      sliceEnergyOverride: null,
      xpMultiplier: 1,
      originalScheduledEpochDay: sliceDateEpoch,
      shiftLagCount: 0,
      lastUpdatedByDeviceId: deviceId,
      lastModifiedTimestamp: now,
    });
  }

  const customSubjectLink = customSubject
    ? {
        customSubjectId: customSubject.id,
        customSubjectName: customSubject.name,
        customShortCode: customSubject.shortCode,
        customColorHex: Number(customSubject.colorHex),
        cognitiveCategory: customSubject.cognitiveCategory || 'BALANCED_CONCEPTUAL',
        isSinglePaperOnly: Boolean(customSubject.isSinglePaperOnly),
      }
    : null;

  return { chain, slices, customSubjectLink };
}

export function buildEbbinghausEchoSlices({
  chain,
  confidenceRating = 'MEDIUM',
  fromEpochDay = todayEpochDay(),
  customSubjectLink = null,
  deviceId = 'web-pc',
  now = Date.now(),
}) {
  const rating = CONFIDENCE_RATINGS[confidenceRating] || CONFIDENCE_RATINGS.MEDIUM;
  const sub = HSC_SUBJECTS[chain.subject] || HSC_SUBJECTS.PHYSICS;
  const paperMeta = HSC_PAPERS[chain.paper] || HSC_PAPERS.FIRST_PAPER;
  const isSinglePaper = customSubjectLink ? Boolean(customSubjectLink.isSinglePaperOnly) : sub.isSinglePaperOnly;
  const subjectFullName = customSubjectLink?.customSubjectName || sub.fullName;
  const subjectShortCode = customSubjectLink?.customShortCode || sub.shortCode;
  const paperPrefix = isSinglePaper || chain.paper === 'SINGLE' ? subjectFullName : `${subjectFullName} ${paperMeta.compactTitleLabel}`;
  const shortPaperCode = isSinglePaper || chain.paper === 'SINGLE' ? '' : paperMeta.shortCode;
  const bnCh = toBanglaDigits(chain.chapterNumber);
  const resolvedTopic = (chain.chapterName || '').trim() || `অধ্যায় ${bnCh}`;

  return rating.intervalsInDays.map((intervalDays, idx) => {
    const echoDate = Number(fromEpochDay) + intervalDays;
    return {
      sliceId: generateUuid(),
      chainId: chain.chainId,
      sliceNumber: chain.totalDays + idx + 1,
      totalSlicesInChain: chain.totalDays,
      displayTitle: `${paperPrefix} • অধ্যায় ${bnCh}: ${resolvedTopic} (Echo +${intervalDays}d)`,
      shortBadge: `${subjectShortCode}${shortPaperCode} Ch ${chain.chapterNumber} ⟳+${intervalDays}d`,
      phaseTag: `Retention Echo (+${intervalDays}d • 15m)`,
      scheduledDateEpochDay: echoDate,
      problemsCompleted: 0,
      problemsTarget: 3,
      isCompleted: false,
      completedAtTimestamp: null,
      isRetentionEcho: true,
      echoIntervalDays: intervalDays,
      sliceEnergyOverride: 'ZOMBIE_MODE',
      xpMultiplier: 1,
      originalScheduledEpochDay: echoDate,
      shiftLagCount: 0,
      lastUpdatedByDeviceId: deviceId,
      lastModifiedTimestamp: now,
    };
  });
}

export function computeBossHp(chain, slices) {
  const core = (slices || []).filter((s) => !s.isRetentionEcho).sort((a, b) => a.sliceNumber - b.sliceNumber);
  if (core.length === 0) return 0;
  const hpPerSlice = chain.bossMaxHp / Math.max(1, chain.totalDays);
  let damageDealt = 0;
  for (const s of core) {
    if (s.isCompleted) {
      damageDealt += hpPerSlice;
    } else if (s.problemsTarget > 0) {
      const frac = Math.max(0, Math.min(1, s.problemsCompleted / s.problemsTarget));
      damageDealt += hpPerSlice * 0.75 * frac;
    }
  }
  return Math.max(0, Math.min(chain.bossMaxHp, Math.round(chain.bossMaxHp - damageDealt)));
}

export function computeEffectiveLagDays(slice) {
  const shiftDiff = Math.max(0, Number(slice.scheduledDateEpochDay) - Number(slice.originalScheduledEpochDay ?? slice.scheduledDateEpochDay));
  return Math.max(Number(slice.shiftLagCount || 0), shiftDiff);
}

export function computeRequiredBossShield(chain, slices, today = todayEpochDay()) {
  const overdueCount = (slices || []).filter((s) => !s.isCompleted && Number(s.scheduledDateEpochDay) < today).length;
  if (overdueCount <= 0) return 0;
  return Math.max(Math.floor(chain.bossMaxHp / 10), Math.round(chain.bossMaxHp * 0.1 * overdueCount));
}

export function computeLocalBatchExamEvaluation({
  subjectName,
  examFormatMode = 'MCQ_AND_CQ_BOTH',
  mcqCount = 0,
  cqCount = 0,
  daysLeft = 3,
}) {
  const s = String(subjectName || '').toLowerCase();
  const isHeavy = s.includes('physics') || s.includes('math') || s.includes('chemistry');
  const isSoft = s.includes('bangla') || s.includes('english') || s.includes('biology');
  const baseDiff = isHeavy ? 8 : isSoft ? 5 : 6;
  const difficultyScore = Math.max(1, Math.min(10, baseDiff + (cqCount >= 3 ? 1 : 0)));
  const difficultyLabel =
    difficultyScore >= 8
      ? `🔥 Heavy Analytical & Formula Dense (${difficultyScore}/10)`
      : difficultyScore >= 6
        ? `⚖️ Balanced Analytical & Conceptual (${difficultyScore}/10)`
        : `📖 Conceptual & Memory Intensive (${difficultyScore}/10)`;

  const rawHours = (isHeavy ? 2.5 : 1.5) + mcqCount * 0.05 + cqCount * 0.75;
  const estimatedTotalStudyHours = Math.max(1.5, Math.min(25.0, Math.round(rawHours * 10) / 10));
  const urgencyBonus = daysLeft <= 1 ? 25 : daysLeft <= 3 ? 15 : 5;
  const importanceScore = Math.max(10, Math.min(100, Math.floor(40 + mcqCount * 0.4 + cqCount * 6 + urgencyBonus)));

  let prepStrategyAdvice = `Split study time: 50% on speed drills for the ${mcqCount} MCQs and 50% writing out ${cqCount} CQ problem stems.`;
  if (examFormatMode === 'MCQ_ONLY') {
    prepStrategyAdvice = 'Master formula shortcuts and time yourself at ~45s per MCQ. Focus on Board & Top College question patterns.';
  } else if (examFormatMode === 'CQ_ONLY') {
    prepStrategyAdvice = 'Practice writing full (c) Application & (d) Higher Ability steps cleanly. Emphasize standard chapter derivations.';
  }

  return {
    difficultyScore,
    difficultyLabel,
    estimatedTotalStudyHours,
    importanceScore,
    prepStrategyAdvice,
  };
}

export function normalizeSharedStores(raw = {}) {
  const parseArr = (str) => {
    if (!str) return [];
    try {
      const parsed = JSON.parse(str);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };
  const parseObj = (str) => {
    if (!str) return {};
    try {
      const parsed = JSON.parse(str);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  };
  const asStrArr = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);

  return {
    batchExams: parseArr(raw.batchExamsJson),
    customSubjects: parseArr(raw.customSubjectsJson),
    chainLinks: parseObj(raw.chainLinksJson),
    deletedChainIds: asStrArr(raw.deletedChainIds),
    deletedSliceIds: asStrArr(raw.deletedSliceIds),
    deletedExamCountdownIds: asStrArr(raw.deletedExamCountdownIds),
    deletedBatchExamIds: asStrArr(raw.deletedBatchExamIds),
    deletedCustomSubjectIds: asStrArr(raw.deletedCustomSubjectIds),
  };
}

export function serializeSharedStores(stores, deviceId, now = Date.now()) {
  const dedupeTrim = (arr) => Array.from(new Set((arr || []).filter(Boolean))).slice(-MAX_TOMBSTONES);
  return {
    batchExamsJson: JSON.stringify(stores.batchExams || []),
    customSubjectsJson: JSON.stringify(stores.customSubjects || []),
    chainLinksJson: JSON.stringify(stores.chainLinks || {}),
    deletedChainIds: dedupeTrim(stores.deletedChainIds),
    deletedSliceIds: dedupeTrim(stores.deletedSliceIds),
    deletedExamCountdownIds: dedupeTrim(stores.deletedExamCountdownIds),
    deletedBatchExamIds: dedupeTrim(stores.deletedBatchExamIds),
    deletedCustomSubjectIds: dedupeTrim(stores.deletedCustomSubjectIds),
    lastUpdatedByDeviceId: deviceId,
    lastModifiedTimestamp: now,
  };
}

export function resolveChainSubjectDisplay(chain, chainLinksMap = {}) {
  const link = chainLinksMap[chain.chainId];
  if (link) {
    return {
      name: link.customSubjectName,
      shortCode: link.customShortCode,
      colorCss: colorHexToCss(link.customColorHex),
      isCustom: true,
      customSubjectId: link.customSubjectId,
      isSinglePaperOnly: Boolean(link.isSinglePaperOnly),
    };
  }
  const sub = HSC_SUBJECTS[chain.subject] || HSC_SUBJECTS.PHYSICS;
  return {
    name: sub.fullName,
    shortCode: sub.shortCode,
    colorCss: sub.hexCss,
    isCustom: false,
    customSubjectId: null,
    isSinglePaperOnly: sub.isSinglePaperOnly,
  };
}

export function sortChainIdsTopologically(chainIds, chainsById) {
  const affectedSet = new Set(chainIds);
  const ordered = [];
  const remaining = [...chainIds];
  const visited = new Set();

  while (remaining.length > 0) {
    let progressed = false;
    for (let i = 0; i < remaining.length; ) {
      const id = remaining[i];
      const prevId = chainsById[id]?.linkedPreviousChainId;
      if (!prevId || !affectedSet.has(prevId) || visited.has(prevId)) {
        ordered.push(id);
        visited.add(id);
        remaining.splice(i, 1);
        progressed = true;
      } else {
        i++;
      }
    }
    if (!progressed) {
      const fallback = remaining.shift();
      ordered.push(fallback);
      visited.add(fallback);
    }
  }
  return ordered;
}

/**
 * Pure Domino Shift calculator matching StudyRepository.executeDominoShift()
 */
export function computeDominoShiftUpdates(chains, slices, today = todayEpochDay(), deviceId = 'web-pc', now = Date.now()) {
  const overdueSlices = slices.filter((s) => !s.isCompleted && Number(s.scheduledDateEpochDay) < today);
  if (overdueSlices.length === 0) return { updatedSlices: [], updatedChains: [], shiftedChainsCount: 0 };

  const chainsById = Object.fromEntries(chains.map((c) => [c.chainId, c]));
  const slicesByChain = {};
  for (const s of slices) {
    (slicesByChain[s.chainId] ||= []).push(s);
  }
  const childrenByParent = {};
  for (const c of chains) {
    if (c.linkedPreviousChainId) {
      (childrenByParent[c.linkedPreviousChainId] ||= []).push(c);
    }
  }

  const rawAffectedIds = Array.from(new Set(overdueSlices.map((s) => s.chainId)));
  const orderedIds = sortChainIdsTopologically(rawAffectedIds, chainsById);
  const affectedSet = new Set(orderedIds);
  const updatedSliceMap = new Map();
  const chainFinishDates = new Map();

  const getIncompleteForChain = (chainId) =>
    (slicesByChain[chainId] || []).map((s) => updatedSliceMap.get(s.sliceId) || s).filter((s) => !s.isCompleted);

  const shiftDownstream = (parentId, deltaDays) => {
    if (deltaDays <= 0) return;
    for (const child of childrenByParent[parentId] || []) {
      const inc = getIncompleteForChain(child.chainId);
      for (const s of inc) {
        const newDate = Number(s.scheduledDateEpochDay) + deltaDays;
        updatedSliceMap.set(s.sliceId, {
          ...s,
          scheduledDateEpochDay: newDate,
          originalScheduledEpochDay: newDate,
          shiftLagCount: 0,
          lastUpdatedByDeviceId: deviceId,
          lastModifiedTimestamp: now,
        });
      }
      shiftDownstream(child.chainId, deltaDays);
    }
  };

  for (const chainId of orderedIds) {
    const inc = getIncompleteForChain(chainId);
    if (inc.length === 0) continue;

    const coreInc = inc.filter((s) => !s.isRetentionEcho).sort((a, b) => a.sliceNumber - b.sliceNumber);
    const prevId = chainsById[chainId]?.linkedPreviousChainId;
    let parentFinish = null;
    if (prevId) {
      if (chainFinishDates.has(prevId)) {
        parentFinish = chainFinishDates.get(prevId);
      } else {
        const pCore = getIncompleteForChain(prevId).filter((s) => !s.isRetentionEcho);
        if (pCore.length > 0) parentFinish = Math.max(...pCore.map((s) => Number(s.scheduledDateEpochDay)));
      }
    }

    if (coreInc.length > 0) {
      const earliestOverdue = coreInc.find((s) => Number(s.scheduledDateEpochDay) < today);
      const minStartDate = parentFinish !== null ? Math.max(today, parentFinish + 1) : today;
      const firstDate = Number(coreInc[0].scheduledDateEpochDay);
      let delta = 0;
      if (earliestOverdue) delta = Math.max(0, today - Number(earliestOverdue.scheduledDateEpochDay));
      else if (firstDate < minStartDate) delta = minStartDate - firstDate;

      if (delta > 0 || firstDate < minStartDate) {
        let prevDate = minStartDate - 1;
        for (const s of coreInc) {
          const resolvedDate = Math.max(Number(s.scheduledDateEpochDay) + delta, prevDate + 1);
          prevDate = resolvedDate;
          updatedSliceMap.set(s.sliceId, {
            ...s,
            scheduledDateEpochDay: resolvedDate,
            originalScheduledEpochDay: resolvedDate,
            shiftLagCount: 0,
            lastUpdatedByDeviceId: deviceId,
            lastModifiedTimestamp: now,
          });
        }
        chainFinishDates.set(chainId, prevDate);

        for (const child of (childrenByParent[chainId] || []).filter((c) => !affectedSet.has(c.chainId))) {
          const childInc = getIncompleteForChain(child.chainId).sort((a, b) => a.sliceNumber - b.sliceNumber);
          if (childInc.length > 0) {
            const childStart = Number(childInc[0].scheduledDateEpochDay);
            if (delta > 0 || childStart <= prevDate) {
              const dShift = Math.max(delta, prevDate + 1 - childStart);
              if (dShift > 0) {
                for (const cs of childInc) {
                  const newDate = Number(cs.scheduledDateEpochDay) + dShift;
                  updatedSliceMap.set(cs.sliceId, {
                    ...cs,
                    scheduledDateEpochDay: newDate,
                    originalScheduledEpochDay: newDate,
                    shiftLagCount: 0,
                    lastUpdatedByDeviceId: deviceId,
                    lastModifiedTimestamp: now,
                  });
                }
                shiftDownstream(child.chainId, dShift);
              }
            }
          }
        }
      } else {
        chainFinishDates.set(chainId, Math.max(...coreInc.map((s) => Number(s.scheduledDateEpochDay))));
      }
    }

    for (const echo of inc.filter((s) => s.isRetentionEcho && Number(s.scheduledDateEpochDay) < today)) {
      updatedSliceMap.set(echo.sliceId, {
        ...echo,
        scheduledDateEpochDay: today,
        originalScheduledEpochDay: today,
        shiftLagCount: 0,
        lastUpdatedByDeviceId: deviceId,
        lastModifiedTimestamp: now,
      });
    }
  }

  // Recompute boss shields cleanly
  const updatedChains = [];
  for (const chain of chains) {
    const chainSlices = (slicesByChain[chain.chainId] || []).map((s) => updatedSliceMap.get(s.sliceId) || s);
    const reqShield = computeRequiredBossShield(chain, chainSlices, today);
    if (chain.bossBonusShieldHp !== reqShield) {
      updatedChains.push({
        ...chain,
        bossBonusShieldHp: reqShield,
        lastUpdatedByDeviceId: deviceId,
        lastModifiedTimestamp: now,
      });
    }
  }

  return {
    updatedSlices: Array.from(updatedSliceMap.values()),
    updatedChains,
    shiftedChainsCount: rawAffectedIds.length,
  };
}

/**
 * Pure Instant Catch-Up All calculator matching StudyRepository.instantCatchUpAllLaggingChains()
 */
export function computeInstantCatchUpUpdates(chains, slices, today = todayEpochDay(), deviceId = 'web-pc', now = Date.now()) {
  const incomplete = slices.filter((s) => !s.isCompleted);
  const lagging = incomplete.filter((s) => Number(s.scheduledDateEpochDay) < today || computeEffectiveLagDays(s) > 0);
  if (lagging.length === 0) return { updatedSlices: [], updatedChains: [] };

  const chainsById = Object.fromEntries(chains.map((c) => [c.chainId, c]));
  const childrenByParent = {};
  for (const c of chains) {
    if (c.linkedPreviousChainId) (childrenByParent[c.linkedPreviousChainId] ||= []).push(c);
  }
  const slicesByChain = {};
  for (const s of slices) (slicesByChain[s.chainId] ||= []).push(s);

  const affectedSet = new Set();
  const queue = [];
  for (const s of lagging) {
    if (!affectedSet.has(s.chainId)) {
      affectedSet.add(s.chainId);
      queue.push(s.chainId);
    }
  }
  while (queue.length > 0) {
    const cur = queue.shift();
    for (const child of childrenByParent[cur] || []) {
      if (!affectedSet.has(child.chainId)) {
        affectedSet.add(child.chainId);
        queue.push(child.chainId);
      }
    }
  }

  const orderedIds = sortChainIdsTopologically(Array.from(affectedSet), chainsById);
  const updatedSliceMap = new Map();
  const chainFinishDates = new Map();

  for (const chainId of orderedIds) {
    const chainInc = (slicesByChain[chainId] || []).filter((s) => !s.isCompleted);
    if (chainInc.length === 0) continue;

    const coreInc = chainInc.filter((s) => !s.isRetentionEcho).sort((a, b) => a.sliceNumber - b.sliceNumber);
    const laggingEchoes = chainInc.filter(
      (s) => s.isRetentionEcho && (Number(s.scheduledDateEpochDay) < today || computeEffectiveLagDays(s) > 0)
    );

    const prevId = chainsById[chainId]?.linkedPreviousChainId;
    let parentFinish = null;
    if (prevId) {
      if (chainFinishDates.has(prevId)) parentFinish = chainFinishDates.get(prevId);
      else {
        const pCore = (slicesByChain[prevId] || []).filter((s) => !s.isCompleted && !s.isRetentionEcho);
        if (pCore.length > 0) parentFinish = Math.max(...pCore.map((s) => Number(s.scheduledDateEpochDay)));
      }
    }

    const shouldRescheduleCore =
      coreInc.length > 0 &&
      (coreInc.some((s) => Number(s.scheduledDateEpochDay) < today || computeEffectiveLagDays(s) > 0) ||
        (parentFinish !== null && Number(coreInc[0].scheduledDateEpochDay) <= parentFinish));

    if (shouldRescheduleCore) {
      let curDate = parentFinish !== null ? Math.max(today, parentFinish + 1) : today;
      for (const s of coreInc) {
        updatedSliceMap.set(s.sliceId, {
          ...s,
          scheduledDateEpochDay: curDate,
          originalScheduledEpochDay: curDate,
          shiftLagCount: 0,
          lastUpdatedByDeviceId: deviceId,
          lastModifiedTimestamp: now,
        });
        curDate += 1;
      }
      chainFinishDates.set(chainId, curDate - 1);
    } else if (coreInc.length > 0) {
      chainFinishDates.set(chainId, Math.max(...coreInc.map((s) => Number(s.scheduledDateEpochDay))));
    }

    for (const echo of laggingEchoes) {
      const resolvedDate = Math.max(today, Number(echo.scheduledDateEpochDay));
      updatedSliceMap.set(echo.sliceId, {
        ...echo,
        scheduledDateEpochDay: resolvedDate,
        originalScheduledEpochDay: resolvedDate,
        shiftLagCount: 0,
        lastUpdatedByDeviceId: deviceId,
        lastModifiedTimestamp: now,
      });
    }
  }

  const updatedChains = [];
  for (const chain of chains) {
    const chainSlices = (slicesByChain[chain.chainId] || []).map((s) => updatedSliceMap.get(s.sliceId) || s);
    const reqShield = computeRequiredBossShield(chain, chainSlices, today);
    if (chain.bossBonusShieldHp !== reqShield) {
      updatedChains.push({
        ...chain,
        bossBonusShieldHp: reqShield,
        lastUpdatedByDeviceId: deviceId,
        lastModifiedTimestamp: now,
      });
    }
  }

  return {
    updatedSlices: Array.from(updatedSliceMap.values()),
    updatedChains,
  };
}
