import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { epochDayToIsoDate, isoDateToEpochDay, todayEpochDay } from '@shared/chronos-core.mjs';

const PRESETS = ['HSC Final', 'Test Exam', 'Semester Final', 'BUET / Admission'];

export default function ExamCountdownModal({ initialExam = null, onSave, onClose }) {
  const isEdit = Boolean(initialExam);
  const [examTitle, setExamTitle] = useState(initialExam?.examTitle || '');
  const [targetIso, setTargetIso] = useState(
    epochDayToIsoDate(initialExam?.targetDateEpochDay ?? todayEpochDay() + 90)
  );
  const [isPrimaryPinned, setIsPrimaryPinned] = useState(
    initialExam ? Boolean(initialExam.isPrimaryPinned) : true
  );
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      await onSave(
        {
          examTitle: examTitle.trim() || 'HSC Final',
          targetDateEpochDay: isoDateToEpochDay(targetIso),
          isPrimaryPinned,
        },
        initialExam?.examId || null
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
      <form className="modal-panel" style={{ maxWidth: 480 }} onMouseDown={(e) => e.stopPropagation()} onSubmit={handleSubmit}>
        <div className="modal-header">
          <h2 className="modal-title">⏳ {isEdit ? 'EDIT EXAM COUNTDOWN' : 'NEW EXAM COUNTDOWN'}</h2>
          <button type="button" className="btn btn-icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="form-grid">
          <div className="chip-group">
            {PRESETS.map((p) => (
              <button
                key={p}
                type="button"
                className={`chip-btn ${examTitle === p ? 'active' : ''}`}
                onClick={() => setExamTitle(p)}
              >
                {p}
              </button>
            ))}
          </div>

          <div className="field">
            <label>Exam Title</label>
            <input
              className="input"
              value={examTitle}
              onChange={(e) => setExamTitle(e.target.value)}
              placeholder="e.g. HSC Final 2027"
              autoFocus
            />
          </div>

          <div className="field">
            <label>Target Date</label>
            <input type="date" className="input" value={targetIso} onChange={(e) => setTargetIso(e.target.value)} />
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
            <input type="checkbox" checked={isPrimaryPinned} onChange={(e) => setIsPrimaryPinned(e.target.checked)} />
            Pin as primary countdown on Android FAB & PC sidebar
          </label>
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
              {saving ? 'Syncing...' : isEdit ? 'Update Countdown' : 'Save & Pin'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
