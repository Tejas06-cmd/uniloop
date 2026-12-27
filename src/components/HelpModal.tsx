'use client';

import { useState } from 'react';
import { apiClient, ApiError } from '@/lib/api-client';
import { FAQ } from '@/lib/constants';

export function HelpModal({ close }: { close: () => void }) {
  const [topic, setTopic] = useState('An order');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState('');
  const [isErr, setIsErr] = useState(false);

  const send = async () => {
    setState('');
    setIsErr(false);
    if (msg.trim().length < 5) {
      setIsErr(true);
      setState('Write a short message first (at least 5 characters).');
      return;
    }
    setBusy(true);
    try {
      const res = await apiClient.sendSupport(topic, msg.trim());
      setMsg('');
      setState(res.message);
    } catch (error) {
      setIsErr(true);
      setState(error instanceof ApiError ? error.message : 'Could not send your message.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="overlay" onClick={(e) => e.target === e.currentTarget && close()}>
      <div className="modal" role="dialog" aria-label="Help and support">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h2>Help and support</h2>
          <button type="button" className="link" onClick={close}>
            Close
          </button>
        </div>
        {FAQ.map(([q, a]) => (
          <details key={q}>
            <summary>{q}</summary>
            <p className="mute">{a}</p>
          </details>
        ))}
        <h3>Contact support</h3>
        <label>
          Topic
          <select value={topic} onChange={(e) => setTopic(e.target.value)}>
            {['An order', 'A listing', 'Safety concern', 'Something else'].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label>
          Message
          <textarea rows={3} value={msg} onChange={(e) => setMsg(e.target.value)} />
        </label>
        <button type="button" className="btn" onClick={send} disabled={busy}>
          {busy ? 'Sending…' : 'Send message'}
        </button>
        {state && (
          <p role="status" className={isErr ? 'err' : 'mute'}>
            {state}
          </p>
        )}
      </div>
    </div>
  );
}
