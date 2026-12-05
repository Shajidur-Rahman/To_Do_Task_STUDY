import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  EXAM_FORMAT_MODES,
  HSC_SUBJECT_LIST,
  epochDayToIsoDate,
  isoDateToEpochDay,
  todayEpochDay,
} from '@shared/chronos-core.mjs';

export default function BatchExamModal({
  initialExam = null,
  customSubjects = [],
  onSave,
  onClose,
}) {
  const isEdit = Boolean(initialExam);
  const [subjectName, setSubjectName] = useState(initialExam?.subjectName || 'Physics');
  const [paperName, setPaperName] = useState(initialExam?.paperName || '1st Paper');
  const [chapterNumbersAndTitles, setChapterNumbersAndTitles] = useState(
    initialExam?.chapterNumbersAndTitles || 'Ch 1'
  );
  const [batchOrCoachingName, setBatchOrCoachingName] = useState(
    initialExam?.batchOrCoachingName || 'Private Batch'
  );
  const [examDateIso, setExamDateIso] = useState(
    epochDayToIsoDate(initialExam?.examDateEpochDay ?? todayEpochDay() + 3)
  );
  const [examFormatMode, setExamFormatMode] = useState(
    initialExam?.examFormatMode || 'MCQ_AND_CQ_BOTH'
  );
  const [mcqCount, setMcqCount] = useState(Number(initialExam?.mcqCount ?? 30));
  const [cqCount, setCqCount] = useState(Number(initialExam?.cqCount ?? 2));
  const [autoCreateSlices, setAutoCreateSlices] = useState(!isEdit);
  const [saving, setSaving] = useState(false);

  const allSubjectNames = [
    ...HSC_SUBJECT_LIST.map((s) => s.fullName),
    ...customSubjects.map((c) => c.name),
  ];

  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const effectiveMcq = examFormatMode === 'CQ_ONLY' ? 0 : Math.max(0, Number(mcqCount) || 0);
      const effectiveCq = examFormatMode === 'MCQ_ONLY' ? 0 : Math.max(0, Number(cqCount) || 0);
      await onSave(
        {
          subjectName,
          paperName,
          chapterNumbersAndTitles: chapterNumbersAndTitles.trim() || 'Ch 1',
          batchOrCoachingName: batchOrCoachingName.trim() || 'Private Batch',
          examDateEpochDay: isoDateToEpochDay(examDateIso),
          examFormatMode,
          mcqCount: effectiveMcq,
          cqCount: effectiveCq,
          studyHoursLogged: initialExam?.studyHoursLogged || 0,
          isCompleted: initialExam?.isCompleted || false,
        },
        initialExam?.examId || null,
        !isEdit && autoCreateSlices
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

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

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <form className="modal-panel" style={{ maxWidth: 560 }} onMouseDown={(e) => e.stopPropagation()} onSubmit={handleSubmit}>
        <div className="modal-header">
          <h2 className="modal-title" style={{ color: 'var(--magenta)' }}>
            {isEdit ? '✏️ EDIT BATCH EXAM' : '📝 SCHEDULE BATCH / COACHING EXAM'}
          </h2>
          <button type="button" className="btn btn-icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="form-grid">
          <div className="form-row-2">
            <div className="field">
              <label>Subject</label>
              <select className="select" value={subjectName} onChange={(e) => setSubjectName(e.target.value)}>
                {allSubjectNames.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Paper</label>
              <select className="select" value={paperName} onChange={(e) => setPaperName(e.target.value)}>
                <option value="1st Paper">1st Paper</option>
                <option value="2nd Paper">2nd Paper</option>
                <option value="Single Paper">Single Paper</option>
              </select>
            </div>
          </div>

          <div className="form-row-2">
            <div className="field">
              <label>Chapters & Topic</label>
              <input
                className="input"
                value={chapterNumbersAndTitles}
                onChange={(e) => setChapterNumbersAndTitles(e.target.value)}
                placeholder="e.g. Ch 2, 3 (Vector & Dynamics)"
                autoFocus
              />
            </div>
            <div className="field">
              <label>Coaching / Batch Name</label>
              <input
                className="input"
                value={batchOrCoachingName}
                onChange={(e) => setBatchOrCoachingName(e.target.value)}
                placeholder="Udvash, Private Batch, College Test"
              />
            </div>
          </div>

          <div className="form-row-2">
            <div className="field">
              <label>Exam Date</label>
              <input type="date" className="input" value={examDateIso} onChange={(e) => setExamDateIso(e.target.value)} />
            </div>
            <div className="field">
              <label>Format</label>
              <select className="select" value={examFormatMode} onChange={(e) => setExamFormatMode(e.target.value)}>
                {Object.values(EXAM_FORMAT_MODES).map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.icon} {m.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-row-2">
            {examFormatMode !== 'CQ_ONLY' && (
              <div className="field">
                <label>MCQ Count</label>
                <input
                  type="number"
                  min={0}
                  max={200}
                  className="input"
                  value={mcqCount}
                  onChange={(e) => setMcqCount(Number(e.target.value) || 0)}
                />
              </div>
            )}
            {examFormatMode !== 'MCQ_ONLY' && (
              <div className="field">
                <label>CQ Count</label>
                <input
                  type="number"
                  min={0}
                  max={20}
                  className="input"
                  value={cqCount}
                  onChange={(e) => setCqCount(Number(e.target.value) || 0)}
                />
              </div>
            )}
          </div>

          {!isEdit && (
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: 'var(--text-2)', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={autoCreateSlices}
                onChange={(e) => setAutoCreateSlices(e.target.checked)}
              />
              Auto-create daily Exam Prep slices on Battleground until exam day
            </label>
          )}
        </div>

        <div className="modal-footer">
          <span style={{ fontSize: 12, color: 'var(--text-3)' }}>
            <kbd>Ctrl</kbd>+<kbd>Enter</kbd> to save
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Syncing...' : isEdit ? 'Update Exam' : 'Save Batch Exam'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
