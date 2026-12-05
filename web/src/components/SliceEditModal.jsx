import React, { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { ENERGY_LEVELS, epochDayToIsoDate, isoDateToEpochDay } from '@shared/chronos-core.mjs';

export default function SliceEditModal({ slice, parentChain, onSave, onDeleteSingle, onClose }) {
  const [displayTitle, setDisplayTitle] = useState(slice.displayTitle || '');
  const [phaseTag, setPhaseTag] = useState(slice.phaseTag || '');
  const [dateIso, setDateIso] = useState(epochDayToIsoDate(slice.scheduledDateEpochDay));
  const [problemsCompleted, setProblemsCompleted] = useState(Number(slice.problemsCompleted || 0));
  const [problemsTarget, setProblemsTarget] = useState(Number(slice.problemsTarget || 5));
  const [isCompleted, setIsCompleted] = useState(Boolean(slice.isCompleted));
  const [sliceEnergyOverride, setSliceEnergyOverride] = useState(slice.sliceEnergyOverride || '');
  const [xpMultiplier, setXpMultiplier] = useState(Number(slice.xpMultiplier || 1));
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      await onSave({
        displayTitle: displayTitle.trim(),
        phaseTag: phaseTag.trim(),
        scheduledDateEpochDay: isoDateToEpochDay(dateIso),
        problemsCompleted: Number(problemsCompleted),
        problemsTarget: Number(problemsTarget),
        isCompleted,
        sliceEnergyOverride: sliceEnergyOverride || null,
        xpMultiplier: Number(xpMultiplier),
      });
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
      <form className="modal-panel" style={{ maxWidth: 540 }} onMouseDown={(e) => e.stopPropagation()} onSubmit={handleSubmit}>
        <div className="modal-header">
          <h2 className="modal-title">✏️ EDIT SLICE • {slice.shortBadge}</h2>
          <button type="button" className="btn btn-icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="form-grid">
          <div className="field">
            <label>Display Title</label>
            <input
              className="input"
              value={displayTitle}
              onChange={(e) => setDisplayTitle(e.target.value)}
              autoFocus
            />
          </div>

          <div className="form-row-2">
            <div className="field">
              <label>Scheduled Date</label>
              <input type="date" className="input" value={dateIso} onChange={(e) => setDateIso(e.target.value)} />
            </div>
            <div className="field">
              <label>Phase Tag</label>
              <input className="input" value={phaseTag} onChange={(e) => setPhaseTag(e.target.value)} />
            </div>
          </div>

          <div className="form-row-2">
            <div className="field">
              <label>Problems Completed</label>
              <input
                type="number"
                min={0}
                max={50}
                className="input"
                value={problemsCompleted}
                onChange={(e) => setProblemsCompleted(Math.max(0, Number(e.target.value) || 0))}
              />
            </div>
            <div className="field">
              <label>Problems Target</label>
              <input
                type="number"
                min={0}
                max={30}
                className="input"
                value={problemsTarget}
                onChange={(e) => setProblemsTarget(Math.max(0, Math.min(30, Number(e.target.value) || 0)))}
              />
            </div>
          </div>

          <div className="form-row-2">
            <div className="field">
              <label>Energy Override</label>
              <select
                className="select"
                value={sliceEnergyOverride}
                onChange={(e) => setSliceEnergyOverride(e.target.value)}
              >
                <option value="">Inherit Chain ({parentChain?.energyLevel || 'HIGH_FOCUS'})</option>
                {Object.values(ENERGY_LEVELS).map((lvl) => (
                  <option key={lvl.id} value={lvl.id}>
                    {lvl.emoji} {lvl.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>XP Multiplier</label>
              <select className="select" value={xpMultiplier} onChange={(e) => setXpMultiplier(Number(e.target.value))}>
                <option value={1}>1x Standard XP</option>
                <option value={2}>2x Roulette Micro-Sprint Bonus</option>
              </select>
            </div>
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
            <input type="checkbox" checked={isCompleted} onChange={(e) => setIsCompleted(e.target.checked)} />
            Marked as Completed (Slashed)
          </label>
        </div>

        <div className="modal-footer">
          <button
            type="button"
            className="btn btn-danger btn-sm"
            onClick={() => {
              onClose();
              onDeleteSingle();
            }}
          >
            <Trash2 size={14} /> Delete Slice & Re-Index
          </button>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save Slice'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
