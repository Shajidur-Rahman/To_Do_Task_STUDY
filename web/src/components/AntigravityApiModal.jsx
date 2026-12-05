import React, { useState } from 'react';
import { Check, Copy, Link2, Terminal, X } from 'lucide-react';

export default function AntigravityApiModal({ user, onClose }) {
  const [copied, setCopied] = useState('');
  const [connectState, setConnectState] = useState(null);

  const refreshToken = user?.refreshToken || '';
  const cliAuthCmd = `node api/chronos-cli.mjs auth --uid "${user?.uid || ''}" --email "${user?.email || ''}" --refresh-token "${refreshToken}"`;

  const copyText = async (label, text) => {
    await navigator.clipboard.writeText(text);
    setCopied(label);
    setTimeout(() => setCopied(''), 2000);
  };

  const connectLocalServer = async () => {
    setConnectState({ status: 'loading', msg: 'Connecting to http://127.0.0.1:4789 ...' });
    try {
      const res = await fetch('http://127.0.0.1:4789/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uid: user.uid,
          email: user.email,
          refreshToken,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setConnectState({ status: 'ok', msg: `Connected! Antigravity Local API is now authorized for ${user.email}.` });
    } catch (err) {
      setConnectState({
        status: 'err',
        msg: `Local API server not running on port 4789 (${err.message}). Either run "npm start" inside api/ or copy the CLI auth command below.`,
      });
    }
  };

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal-panel" style={{ maxWidth: 640 }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">🤖 ANTIGRAVITY LOCAL API & CLI BRIDGE</h2>
          <button className="btn btn-icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div style={{ display: 'grid', gap: 14, fontSize: 13, color: 'var(--text-2)' }}>
          <p style={{ margin: 0, lineHeight: 1.55 }}>
            Link your signed-in Google account (<strong style={{ color: 'var(--text)' }}>{user?.email}</strong>) to the local
            Antigravity CLI & REST API (<code style={{ color: 'var(--cyan)' }}>api/chronos-cli.mjs</code> and{' '}
            <code style={{ color: 'var(--cyan)' }}>http://127.0.0.1:4789</code>) so Antigravity can add, edit, or delete
            subjects, chapters, slices, and exams on your behalf — syncing straight to your phone.
          </p>

          <div className="card" style={{ background: 'var(--surface-2)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span className="section-title">Option 1: 1-Click Local API Pair (Port 4789)</span>
              <button className="btn btn-primary btn-sm" onClick={connectLocalServer}>
                <Link2 size={14} /> Connect Local Server
              </button>
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-3)' }}>
              Sends your Firebase refresh token strictly to <code>127.0.0.1:4789</code> on your PC (stored in gitignored{' '}
              <code>api/.chronos-auth.json</code>).
            </div>
            {connectState && (
              <div
                style={{
                  marginTop: 10,
                  padding: '8px 10px',
                  borderRadius: 8,
                  fontSize: 12,
                  background: connectState.status === 'ok' ? 'rgba(16,185,129,0.15)' : 'rgba(244,63,94,0.12)',
                  color: connectState.status === 'ok' ? '#34d399' : '#fda4af',
                }}
              >
                {connectState.msg}
              </div>
            )}
          </div>

          <div className="card" style={{ background: 'var(--surface-2)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span className="section-title">Option 2: Copy One-Time CLI Auth Command</span>
              <button className="btn btn-sm" onClick={() => copyText('cmd', cliAuthCmd)}>
                {copied === 'cmd' ? <Check size={14} /> : <Copy size={14} />}
                {copied === 'cmd' ? 'Copied!' : 'Copy Command'}
              </button>
            </div>
            <div className="code-block">{cliAuthCmd}</div>
          </div>

          <div className="card" style={{ background: 'var(--surface-2)' }}>
            <div className="section-title" style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Terminal size={13} /> Example Antigravity CLI Commands
            </div>
            <div className="code-block">{`# List all chains & today's slices
node api/chronos-cli.mjs summary

# Add a 5-day Physics 1st Paper Ch 2 chain starting today
node api/chronos-cli.mjs add-chain --subject PHYSICS --paper FIRST_PAPER --chapter 2 --days 5 --problems 6

# Add a Custom Subject
node api/chronos-cli.mjs add-subject --name "Engineering Math" --code EMATH --color "#00E5FF"

# Start local REST API server for Antigravity / scripts
node api/server.mjs`}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
