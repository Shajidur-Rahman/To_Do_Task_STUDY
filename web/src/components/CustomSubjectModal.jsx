import React, { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import {
  COGNITIVE_CATEGORIES,
  CUSTOM_COLOR_PRESETS,
  colorHexToCss,
} from '@shared/chronos-core.mjs';

export default function CustomSubjectModal({
  initialSubject = null,
  linkedChainsCount = 0,
  onSave,
  onClose,
}) {
  const isEdit = Boolean(initialSubject);
  const [name, setName] = useState(initialSubject?.name || '');
  const [shortCode, setShortCode] = useState(initialSubject?.shortCode || '');
  const [cognitiveCategory, setCognitiveCategory] = useState(
    initialSubject?.cognitiveCategory || 'BALANCED_CONCEPTUAL'
  );
  const [isSinglePaperOnly, setIsSinglePaperOnly] = useState(
    initialSubject ? Boolean(initialSubject.isSinglePaperOnly) : true
  );
  const [colorHex, setColorHex] = useState(
    Number(initialSubject?.colorHex || CUSTOM_COLOR_PRESETS[0].colorHex)
  );
  const [recreateLinkedChains, setRecreateLinkedChains] = useState(true);
  const [saving, setSaving] = useState(false);

  const handleNameChange = (val) => {
    setName(val);
    if (!isEdit && (!shortCode || shortCode.length <= 4)) {
      const words = val.trim().split(/\s+/).filter(Boolean);
      const auto =
        words.length >= 2
          ? words.slice(0, 4).map((w) => w[0].toUpperCase()).join('')
          : val.trim().slice(0, 4).toUpperCase();
      setShortCode(auto.replace(/[^A-Z0-9]/g, ''));
    }
  };

  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (!name.trim() || saving) return;
    setSaving(true);
    try {
      await onSave(
        { name: name.trim(), shortCode: shortCode.trim(), colorHex, cognitiveCategory, isSinglePaperOnly },
        initialSubject?.id || null,
        recreateLinkedChains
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

  const activeCss = colorHexToCss(colorHex);

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <form className="modal-panel" style={{ maxWidth: 520 }} onMouseDown={(e) => e.stopPropagation()} onSubmit={handleSubmit}>
        <div className="modal-header">
          <h2 className="modal-title" style={{ color: activeCss }}>
            {isEdit ? '✏️ EDIT CUSTOM SUBJECT' : '➕ NEW CUSTOM SUBJECT'}
          </h2>
          <button type="button" className="btn btn-icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="form-grid">
          <div className="form-row-2">
            <div className="field">
              <label>Subject Name</label>
              <input
                className="input"
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="e.g. Admission GK, Programming"
                autoFocus
                required
              />
            </div>
            <div className="field">
              <label>Short Badge (2–5 chars)</label>
              <input
                className="input"
                maxLength={5}
                value={shortCode}
                onChange={(e) => setShortCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                placeholder="e.g. GK, PROG"
              />
            </div>
          </div>

          <div className="field">
            <label>Cognitive Load Category (for AI Roulette)</label>
            <div style={{ display: 'grid', gap: 6 }}>
              {Object.values(COGNITIVE_CATEGORIES).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  className={`chip-btn ${cognitiveCategory === cat.id ? 'active' : ''}`}
                  style={{ justifyContent: 'space-between', padding: '10px 12px' }}
                  onClick={() => setCognitiveCategory(cat.id)}
                >
                  <span>
                    {cat.icon} {cat.label}
                  </span>
                  <span style={{ fontSize: 11, color: 'var(--text-3)' }}>{cat.shortDesc}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <label>Paper Structure</label>
            <div className="chip-group">
              <button
                type="button"
                className={`chip-btn ${isSinglePaperOnly ? 'active' : ''}`}
                style={{ flex: 1, justifyContent: 'center' }}
                onClick={() => setIsSinglePaperOnly(true)}
              >
                Single Paper Only
              </button>
              <button
                type="button"
                className={`chip-btn ${!isSinglePaperOnly ? 'active' : ''}`}
                style={{ flex: 1, justifyContent: 'center' }}
                onClick={() => setIsSinglePaperOnly(false)}
              >
                Has 1st & 2nd Paper
              </button>
            </div>
          </div>

          <div className="field">
            <label>Accent Color</label>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {CUSTOM_COLOR_PRESETS.map((p) => {
                const selected = Number(colorHex) === p.colorHex;
                return (
                  <button
                    key={p.colorHex}
                    type="button"
                    onClick={() => setColorHex(p.colorHex)}
                    title={p.name}
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: '50%',
                      background: p.hexCss,
                      border: selected ? '3px solid #fff' : '1px solid var(--border)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                    }}
                  >
                    {selected && <Check size={16} color="#060608" strokeWidth={3} />}
                  </button>
                );
              })}
            </div>
          </div>

          {isEdit && linkedChainsCount > 0 && (
            <div
              style={{
                padding: 11,
                borderRadius: 10,
                background: 'rgba(245, 158, 11, 0.1)',
                border: '1px solid rgba(245, 158, 11, 0.4)',
                fontSize: 12,
                color: '#fde68a',
              }}
            >
              <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={recreateLinkedChains}
                  onChange={(e) => setRecreateLinkedChains(e.target.checked)}
                  style={{ marginTop: 2 }}
                />
                <span>
                  Sync rename/recolor to Android cleanly by updating all {linkedChainsCount} linked chapter chain(s)
                  (preserves all progress, slices & dates).
                </span>
              </label>
            </div>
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
            <button type="submit" className="btn btn-primary" disabled={saving || !name.trim()}>
              {saving ? 'Saving...' : isEdit ? 'Save Subject' : 'Create Subject'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
