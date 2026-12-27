'use client';

import { useState } from 'react';
import { apiClient, ApiError } from '@/lib/api-client';
import type { Order } from '@/lib/types';

export function ScheduleModal({
  order,
  places,
  onSaved,
  close,
}: {
  order: Order;
  places: string[];
  onSaved: (updated: Order) => void;
  close: () => void;
}) {
  const today = new Date().toLocaleDateString('en-CA');
  const existingDate = order.pickup_time ? new Date(order.pickup_time) : null;
  const [place, setPlace] = useState(order.pickup_location || places[0] || 'Library entrance');
  const [date, setDate] = useState(
    existingDate ? existingDate.toLocaleDateString('en-CA') : ''
  );
  const [time, setTime] = useState(
    existingDate
      ? `${String(existingDate.getHours()).padStart(2, '0')}:${String(existingDate.getMinutes()).padStart(2, '0')}`
      : ''
  );
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const save = async () => {
    setErr('');
    if (!date || !time) {
      setErr('Choose a date and time in the future.');
      return;
    }
    const candidate = new Date(`${date}T${time}`);
    if (Number.isNaN(candidate.getTime()) || candidate <= new Date()) {
      setErr('Choose a date and time in the future.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiClient.updatePickup(order.id, {
        action: 'schedule',
        pickupLocation: place,
        pickupTime: candidate.toISOString(),
      });
      onSaved(res.order);
    } catch (error) {
      setErr(error instanceof ApiError ? error.message : 'Could not schedule pickup.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="overlay" onClick={(e) => e.target === e.currentTarget && close()}>
      <div className="modal" role="dialog" aria-label="Schedule pickup">
        <h2>Schedule pickup</h2>
        <p className="mute">
          {order.listing?.title || 'Campus order'}, {order.listing?.campus || 'Campus'}
        </p>
        <label>
          Location
          <select value={place} onChange={(e) => setPlace(e.target.value)}>
            {places.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          Date
          <input type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label>
          Time
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </label>
        {err && <span className="err">{err}</span>}
        <button type="button" className="btn" onClick={save} disabled={busy}>
          {busy ? 'Saving…' : 'Save pickup'}
        </button>
        <button type="button" className="btn alt" onClick={close} disabled={busy}>
          Later
        </button>
      </div>
    </div>
  );
}
