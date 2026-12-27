'use client';

import { useState } from 'react';
import { apiClient, ApiError } from '@/lib/api-client';
import { formatMinorMoney } from '@/lib/money';
import type { Listing } from '@/lib/types';

export function CheckoutModal({
  listing,
  close,
  onRefresh,
}: {
  listing: Listing;
  close: () => void;
  onRefresh: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const startStripeCheckout = async () => {
    setBusy(true);
    setErr('');
    try {
      const { url } = await apiClient.startCheckout(listing.id);
      if (!url) throw new Error('No Stripe Checkout URL returned.');
      window.location.assign(url);
    } catch (error) {
      setErr(error instanceof ApiError ? error.message : 'Could not start Stripe Checkout.');
      setBusy(false);
      onRefresh();
    }
  };

  return (
    <div className="overlay" onClick={(e) => !busy && e.target === e.currentTarget && close()}>
      <div className="modal" role="dialog" aria-label="Stripe Checkout">
        <h2>Order summary</h2>
        <span className="badge">Stripe Checkout (test mode) — price verified on server</span>
        <div className="item">
          <span>{listing.title}</span>
          <b>{formatMinorMoney(listing.price_minor, listing.currency)}</b>
        </div>
        <div className="item">
          <span>Campus pickup</span>
          <b>
            {listing.pickup_location}, {listing.campus}
          </b>
        </div>
        <div className="item">
          <span>Total</span>
          <b className="price">{formatMinorMoney(listing.price_minor, listing.currency)}</b>
        </div>
        <p className="mute" style={{ fontSize: 13 }}>
          Your item is reserved atomically while you pay on Stripe. The order is marked paid only
          after Stripe delivers a verified webhook.
        </p>
        {err && <span className="err">{err}</span>}
        <button type="button" className="btn" onClick={startStripeCheckout} disabled={busy}>
          {busy ? 'Reserving & redirecting to Stripe…' : 'Continue to Stripe Checkout'}
        </button>
        <button type="button" className="btn alt" onClick={close} disabled={busy}>
          Cancel
        </button>
      </div>
    </div>
  );
}
