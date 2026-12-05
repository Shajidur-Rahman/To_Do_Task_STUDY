import React, { useEffect, useMemo, useState } from 'react';
import { X, Zap } from 'lucide-react';
import {
  DISTRIBUTION_CURVES,
  ENERGY_LEVELS,
  HSC_PAPERS,
  HSC_SUBJECTS,
  HSC_SUBJECT_LIST,
  colorHexToCss,
  epochDayToIsoDate,
  formatEpochDayShort,
  formatSliceDisplayTitle,
  getChapterNameBangla,
  getChaptersFor,
  isoDateToEpochDay,
  phaseTagForDay,
  toBanglaDigits,
  todayEpochDay,
} from '@shared/chronos-core.mjs';

export default function TopicModal({
  mode = 'create',
  initialChain = null,
  initialSlices = [],
  initialPreset = null,
  customSubjects = [],
  chainLinks = {},
  existingChains = [],
  defaultStartEpochDay = todayEpochDay(),
  onSave,
  onClose,
}) {
  const isEdit = mode === 'edit' && Boolean(initialChain);
  const existingLink = isEdit ? chainLinks[initialChain.chainId] || null : null;

  const [selectedCustomId, setSelectedCustomId] = useState(
    isEdit ? existingLink?.customSubjectId || '' : initialPreset?.customSubjectId || ''
  );
  const [subject, setSubject] = useState(
    isEdit ? initialChain.subject : initialPreset?.subject || 'PHYSICS'
  );
  const [paper, setPaper] = useState(
    isEdit ? initialChain.paper : initialPreset?.paper || 'FIRST_PAPER'
  );
  const [chapterNumber, setChapterNumber] = useState(
    isEdit ? Number(initialChain.chapterNumber) : Number(initialPreset?.chapterNumber || 1)
  );
  const [chapterName, setChapterName] = useState(
    isEdit
      ? initialChain.chapterName
      : initialPreset?.chapterName || getChapterNameBangla(initialPreset?.subject || 'PHYSICS', initialPreset?.paper || 'FIRST_PAPER', initialPreset?.chapterNumber || 1)
  );
  const [totalDays, setTotalDays] = useState(isEdit ? Number(initialChain.totalDays) : 4);
  const [startDateIso, setStartDateIso] = useState(() => {
    if (isEdit) {
      const core = initialSlices.filter((s) => !s.isRetentionEcho).sort((a, b) => a.sliceNumber - b.sliceNumber);
      return epochDayToIsoDate(core[0]?.scheduledDateEpochDay ?? defaultStartEpochDay);
    }
    return epochDayToIsoDate(defaultStartEpochDay);
  });
  const [rescheduleFromStartDate, setRescheduleFromStartDate] = useState(false);
  const [distributionCurve, setDistributionCurve] = useState(
    isEdit ? initialChain.distributionCurve : 'CONCEPT_TO_PROBLEM'
  );
  const [dailyProblemTarget, setDailyProblemTarget] = useState(
    isEdit ? Number(initialChain.dailyProblemTarget) : 5
  );
  const [applyProblemTargetToSlices, setApplyProblemTargetToSlices] = useState(false);
  const [energyLevel, setEnergyLevel] = useState(
    isEdit ? initialChain.energyLevel : 'HIGH_FOCUS'
  );
  const [linkedPreviousChainId, setLinkedPreviousChainId] = useState(
    isEdit ? initialChain.linkedPreviousChainId || '' : ''
  );
  const [saving, setSaving] = useState(false);

  const selectedCustom = useMemo(
    () => customSubjects.find((c) => c.id === selectedCustomId) || null,
    [customSubjects, selectedCustomId]
  );

  const isSinglePaper = selectedCustom
    ? Boolean(selectedCustom.isSinglePaperOnly)
    : Boolean(HSC_SUBJECTS[subject]?.isSinglePaperOnly);
  const effectivePaper = isSinglePaper ? 'SINGLE' : paper === 'SINGLE' ? 'FIRST_PAPER' : paper;

  const syllabusChapters = useMemo(() => {
    if (selectedCustom) {
      return Array.from({ length: 15 }, (_, i) => `অধ্যায় ${toBanglaDigits(i + 1)}`);
    }
    return getChaptersFor(subject, effectivePaper);
  }, [selectedCustom, subject, effectivePaper]);

  const linkableChains = useMemo(
    () =>
      existingChains.filter(
        (c) =>
          (!isEdit || c.chainId !== initialChain.chainId) &&
          (selectedCustom
            ? chainLinks[c.chainId]?.customSubjectId === selectedCustom.id
            : !chainLinks[c.chainId] && c.subject === subject && c.paper === effectivePaper)
      ),
    [existingChains, isEdit, initialChain, selectedCustom, chainLinks, subject, effectivePaper]
  );

  const handleSelectStandard = (subId) => {
    if (isEdit && existingLink) return; // Keep existing link intact when editing
    setSelectedCustomId('');
    setSubject(subId);
    const nextPaper = HSC_SUBJECTS[subId].isSinglePaperOnly ? 'SINGLE' : paper === 'SINGLE' ? 'FIRST_PAPER' : paper;
    setPaper(nextPaper);
    const chapters = getChaptersFor(subId, nextPaper);
    const nextCh = chapterNumber > chapters.length ? 1 : chapterNumber;
    setChapterNumber(nextCh);
    if (!isEdit) setChapterName(getChapterNameBangla(subId, nextPaper, nextCh));
  };

  const handleSelectCustom = (cs) => {
    if (isEdit) return;
    setSelectedCustomId(cs.id);
    setSubject(cs.baseSubject || 'ICT');
    setPaper(cs.isSinglePaperOnly ? 'SINGLE' : 'FIRST_PAPER');
    setChapterNumber(1);
    setChapterName(`অধ্যায় ১`);
  };

  const handleSelectPaper = (pId) => {
    setPaper(pId);
    if (!selectedCustom) {
      const chapters = getChaptersFor(subject, pId);
      const nextCh = chapterNumber > chapters.length ? 1 : chapterNumber;
      setChapterNumber(nextCh);
      if (!isEdit) setChapterName(getChapterNameBangla(subject, pId, nextCh));
    }
  };

  const handleSelectChapter = (chNum) => {
    setChapterNumber(chNum);
    if (!selectedCustom) {
      setChapterName(getChapterNameBangla(subject, effectivePaper, chNum));
    } else if (!chapterName.trim() || chapterName.startsWith('অধ্যায় ')) {
      setChapterName(`অধ্যায় ${toBanglaDigits(chNum)}`);
    }
  };

  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      await onSave({
        subject: selectedCustom ? selectedCustom.baseSubject || 'ICT' : subject,
        paper: effectivePaper,
        chapterNumber: Number(chapterNumber),
        chapterName: chapterName.trim(),
        totalDays: Number(totalDays),
        startDateEpochDay: isoDateToEpochDay(startDateIso),
        rescheduleFromStartDate,
        distributionCurve,
        dailyProblemTarget: Number(dailyProblemTarget),
        applyProblemTargetToSlices,
        energyLevel,
        linkedPreviousChainId: linkedPreviousChainId || null,
        customSubject: selectedCustom,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  // Ctrl+Enter submits the modal cleanly from anywhere
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        handleSubmit();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const startEpoch = isoDateToEpochDay(startDateIso);

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <form className="modal-panel" onMouseDown={(e) => e.stopPropagation()} onSubmit={handleSubmit}>
        <div className="modal-header">
          <h2 className="modal-title">
            {isEdit ? '✏️ EDIT STUDY TOPIC CHAIN' : '⚡ NEW STUDY TOPIC CHAIN'}
          </h2>
          <button type="button" className="btn btn-icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="form-grid">
          {/* Subject Picker */}
          <div className="field">
            <label>1. Subject {isEdit && existingLink ? '(Custom Subject Linked)' : ''}</label>
            <div className="chip-group">
              {HSC_SUBJECT_LIST.map((sub) => {
                const active = !selectedCustomId && subject === sub.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    className={`chip-btn ${active ? 'active' : ''}`}
                    style={active ? { borderColor: sub.hexCss, background: `${sub.hexCss}22` } : undefined}
                    disabled={isEdit && Boolean(existingLink)}
                    onClick={() => handleSelectStandard(sub.id)}
                  >
                    <span style={{ color: sub.hexCss, fontFamily: 'var(--mono)', fontWeight: 800 }}>
                      {sub.shortCode}
                    </span>
                    {sub.fullName}
                  </button>
                );
              })}
              {customSubjects.map((cs) => {
                const active = selectedCustomId === cs.id;
                const css = colorHexToCss(cs.colorHex);
                return (
                  <button
                    key={cs.id}
                    type="button"
                    className={`chip-btn ${active ? 'active' : ''}`}
                    style={active ? { borderColor: css, background: `${css}22` } : undefined}
                    disabled={isEdit}
                    onClick={() => handleSelectCustom(cs)}
                  >
                    <span style={{ color: css, fontFamily: 'var(--mono)', fontWeight: 800 }}>
                      ★ {cs.shortCode}
                    </span>
                    {cs.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Paper + Chapter */}
          <div className="form-row-2">
            <div className="field">
              <label>2. Paper</label>
              {isSinglePaper ? (
                <div className="input" style={{ color: 'var(--text-2)' }}>Single Paper (Automatic)</div>
              ) : (
                <div className="chip-group">
                  {['FIRST_PAPER', 'SECOND_PAPER'].map((pId) => (
                    <button
                      key={pId}
                      type="button"
                      className={`chip-btn ${effectivePaper === pId ? 'active' : ''}`}
                      style={{ flex: 1, justifyContent: 'center' }}
                      onClick={() => handleSelectPaper(pId)}
                    >
                      {HSC_PAPERS[pId].fullName}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="field">
              <label>3. Chapter (HSC Bangla Catalog)</label>
              <select
                className="select"
                value={chapterNumber}
                onChange={(e) => handleSelectChapter(Number(e.target.value))}
              >
                {syllabusChapters.map((name, idx) => (
                  <option key={idx + 1} value={idx + 1}>
                    Ch {idx + 1} (অধ্যায় {toBanglaDigits(idx + 1)}): {name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Chapter Name + Quick Suffix Tags */}
          <div className="field">
            <label>Chapter Title / Specific Topic</label>
            <input
              className="input"
              value={chapterName}
              onChange={(e) => setChapterName(e.target.value)}
              placeholder="e.g. ভেক্টর, জৈব রসায়ন, টেস্ট পেপার সমাধান..."
              autoFocus
            />
            <div className="chip-group" style={{ marginTop: 4 }}>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() =>
                  setChapterName((v) => (v.includes('টেস্ট পেপার') ? v : `${v.trim()} (টেস্ট পেপার সমাধান)`))
                }
              >
                + টেস্ট পেপার সমাধান
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() =>
                  setChapterName((v) => (v.includes('বোর্ড') ? v : `${v.trim()} [বোর্ড CQ/MCQ]`))
                }
              >
                + বোর্ড CQ/MCQ
              </button>
            </div>
          </div>

          {/* Days + Start Date */}
          <div className="form-row-2">
            <div className="field">
              <label>4. Days / Slices (1–15)</label>
              <input
                type="number"
                min={1}
                max={15}
                className="input"
                value={totalDays}
                onChange={(e) => setTotalDays(Math.max(1, Math.min(15, Number(e.target.value) || 1)))}
              />
            </div>

            <div className="field">
              <label>5. Start Date</label>
              <input
                type="date"
                className="input"
                value={startDateIso}
                onChange={(e) => {
                  setStartDateIso(e.target.value);
                  if (isEdit) setRescheduleFromStartDate(true);
                }}
              />
            </div>
          </div>

          {isEdit && (
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: 'var(--text-2)', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={rescheduleFromStartDate}
                onChange={(e) => setRescheduleFromStartDate(e.target.checked)}
              />
              Re-schedule all {totalDays} slices consecutively from {startDateIso} (clears lag)
            </label>
          )}

          {/* Problems + Energy */}
          <div className="form-row-2">
            <div className="field">
              <label>6. Daily Problems Target (0–30)</label>
              <input
                type="number"
                min={0}
                max={30}
                className="input"
                value={dailyProblemTarget}
                onChange={(e) => {
                  setDailyProblemTarget(Math.max(0, Math.min(30, Number(e.target.value) || 0)));
                  if (isEdit) setApplyProblemTargetToSlices(true);
                }}
              />
            </div>

            <div className="field">
              <label>7. Mental Battery Level</label>
              <select className="select" value={energyLevel} onChange={(e) => setEnergyLevel(e.target.value)}>
                {Object.values(ENERGY_LEVELS).map((lvl) => (
                  <option key={lvl.id} value={lvl.id}>
                    {lvl.emoji} {lvl.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {isEdit && (
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: 'var(--text-2)', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={applyProblemTargetToSlices}
                onChange={(e) => setApplyProblemTargetToSlices(e.target.checked)}
              />
              Also apply new problem target ({dailyProblemTarget}) to existing slices in this chain
            </label>
          )}

          {/* Curve + Optional Sequential Link */}
          <div className="form-row-2">
            <div className="field">
              <label>8. Distribution Curve</label>
              <select
                className="select"
                value={distributionCurve}
                onChange={(e) => setDistributionCurve(e.target.value)}
              >
                {Object.values(DISTRIBUTION_CURVES).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label>Link After Previous Chain (Optional)</label>
              <select
                className="select"
                value={linkedPreviousChainId}
                onChange={(e) => setLinkedPreviousChainId(e.target.value)}
              >
                <option value="">None (Standalone)</option>
                {linkableChains.map((c) => (
                  <option key={c.chainId} value={c.chainId}>
                    Ch {c.chapterNumber}: {c.chapterName} ({c.totalDays}d)
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Live Slice Preview */}
          <div
            style={{
              background: 'var(--bg)',
              border: '1px solid var(--border)',
              borderRadius: 12,
              padding: 12,
              fontSize: 12,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, fontFamily: 'var(--mono)', fontSize: 11 }}>
              <span style={{ color: 'var(--cyan)', fontWeight: 700 }}>AUTO-SLICE PREVIEW ({totalDays} SLICES)</span>
              <span style={{ color: 'var(--emerald)', fontWeight: 700 }}>⚔️ BOSS HP: {totalDays * 100}</span>
            </div>
            {Array.from({ length: Math.min(4, totalDays) }, (_, idx) => {
              const d = idx + 1;
              const title = formatSliceDisplayTitle({
                subjectId: selectedCustom ? selectedCustom.baseSubject || 'ICT' : subject,
                paperId: effectivePaper,
                chapterNumber,
                sliceNumber: d,
                chapterName,
                customSubject: selectedCustom,
              });
              return (
                <div key={d} style={{ color: 'var(--text-2)', padding: '2px 0' }}>
                  • [{formatEpochDayShort(startEpoch + idx)}] {title} ({phaseTagForDay(distributionCurve, d, totalDays)})
                </div>
              );
            })}
            {totalDays > 4 && (
              <div style={{ color: 'var(--text-3)', paddingTop: 2 }}>... +{totalDays - 4} more daily slices</div>
            )}
          </div>
        </div>

        <div className="modal-footer">
          <span style={{ fontSize: 12, color: 'var(--text-3)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <kbd>Ctrl</kbd>+<kbd>Enter</kbd> to save
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <Zap size={15} />
              {saving ? 'Syncing...' : isEdit ? 'Save Chain Changes' : `Create Chain (${totalDays} Slices)`}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
