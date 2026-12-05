import React from 'react';
import { X } from 'lucide-react';

const GROUPS = [
  {
    title: 'Global & Navigation',
    items: [
      ['Ctrl + K', 'Open Command Palette'],
      ['?', 'Show / hide this Keyboard Shortcuts guide'],
      ['/', 'Focus search bar'],
      ['1 – 5', 'Switch tabs (Battleground, Chains, Subjects, Batch Exams, Countdowns)'],
      ['Esc', 'Close modal or clear focus'],
    ],
  },
  {
    title: 'Quick Creation',
    items: [
      ['N', 'New Study Topic Chain (HSC or Custom)'],
      ['Shift + S', 'New Custom Subject'],
      ['Shift + B', 'New Coaching / Batch Exam'],
      ['Shift + E', 'New Exam Countdown'],
      ['Ctrl + Enter', 'Save & submit inside any modal'],
    ],
  },
  {
    title: 'List & Battleground Power Controls',
    items: [
      ['J / ↓   K / ↑', 'Move selection down / up'],
      ['Space / Enter', 'Toggle complete on selected slice (or edit chain)'],
      ['E', 'Edit selected slice or topic chain'],
      ['+ / -', 'Increment / decrement problem counter'],
      ['P', 'Push selected slice +1 Day (Domino)'],
      ['Del / Backspace', 'Delete selected slice or chain'],
      ['[ / ]', 'Previous day / Next day'],
      ['T', 'Jump back to Today'],
      ['D', 'Execute 1-Tap Global Domino Shift'],
      ['U', 'Execute Instant Catch-Up All'],
    ],
  },
];

export default function ShortcutsModal({ onClose }) {
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal-panel" style={{ maxWidth: 680 }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">⌨️ PC KEYBOARD SHORTCUTS</h2>
          <button className="btn btn-icon" onClick={onClose} title="Close (Esc)">
            <X size={16} />
          </button>
        </div>

        <div style={{ display: 'grid', gap: 18 }}>
          {GROUPS.map((g) => (
            <div key={g.title}>
              <div className="section-title" style={{ marginBottom: 8 }}>
                {g.title}
              </div>
              <div style={{ display: 'grid', gap: 6 }}>
                {g.items.map(([keys, desc]) => (
                  <div
                    key={keys}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '7px 10px',
                      borderRadius: 8,
                      background: 'var(--surface-2)',
                      fontSize: 13,
                    }}
                  >
                    <span style={{ color: 'var(--text-2)' }}>{desc}</span>
                    <kbd>{keys}</kbd>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
