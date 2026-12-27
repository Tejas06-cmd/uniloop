'use client';

import { useState } from 'react';
import { apiClient, ApiError } from '@/lib/api-client';
import { CAMPUSES, CATS, CONDITIONS } from '@/lib/constants';
import { majorToMinor } from '@/lib/money';
import type { Campus, Category, Condition, Listing } from '@/lib/types';

function shrinkImage(file: File, done: (url: string) => void) {
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 700 / img.width);
      const canvas = document.createElement('canvas');
      canvas.width = img.width * k;
      canvas.height = img.height * k;
      canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
      done(canvas.toDataURL('image/jpeg', 0.72));
    };
    img.src = reader.result as string;
  };
  reader.readAsDataURL(file);
}

export function SellModal({
  defaultCampus,
  existing,
  close,
  onSaved,
}: {
  defaultCampus: Campus;
  existing?: Listing;
  close: () => void;
  onSaved: (listing: Listing, isEdit: boolean) => void;
}) {
  const [f, setF] = useState({
    title: existing?.title || '',
    price: existing ? String(existing.price_minor / 100) : '',
    original: existing?.original_price_minor ? String(existing.original_price_minor / 100) : '',
    category: (existing?.category || '') as string,
    condition: (existing?.condition || '') as string,
    description: existing?.description || '',
    location: existing?.pickup_location || '',
    campus: (existing?.campus || defaultCampus) as Campus,
    imageUrl: existing?.image_url || '',
  });
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const bad = (k: string) => {
    if (k === 'price') return !(Number(f.price) > 0);
    if (k === 'original') return f.original !== '' && !(Number(f.original) > 0);
    return !String((f as Record<string, string>)[k] || '').trim();
  };

  const upload = (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErr('Please choose an image file (JPEG, PNG, or WebP).');
      return;
    }
    shrinkImage(file, (url) => setF((prev) => ({ ...prev, imageUrl: url })));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    setErr('');
    if (['title', 'price', 'original', 'category', 'condition', 'description', 'location'].some(bad)) {
      return;
    }

    setBusy(true);
    try {
      const payload = {
        title: f.title.trim(),
        description: f.description.trim(),
        price_minor: majorToMinor(Number(f.price)),
        original_price_minor: f.original ? majorToMinor(Number(f.original)) : null,
        category: f.category as Category,
        condition: f.condition as Condition,
        pickup_location: f.location.trim(),
        campus: f.campus,
        image_url: f.imageUrl.trim() || null,
      };

      const res = existing
        ? await apiClient.updateListing(existing.id, payload)
        : await apiClient.createListing(payload);
      onSaved(res.listing, Boolean(existing));
    } catch (error) {
      setErr(error instanceof ApiError ? error.message : 'Could not save listing.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="overlay" onClick={(e) => e.target === e.currentTarget && close()}>
      <form className="modal" role="dialog" aria-label={existing ? 'Edit listing' : 'Sell an item'} onSubmit={submit}>
        <h2>{existing ? 'Edit listing' : 'Sell an item'}</h2>

        <label>
          Product title
          <input
            value={f.title}
            onChange={(e) => setF({ ...f, title: e.target.value })}
            placeholder="e.g. Casio Scientific Calculator"
          />
          {tried && bad('title') && <span className="err">Enter a valid title.</span>}
        </label>

        <div className="two">
          <label>
            Price (₹)
            <input
              type="number"
              min="1"
              step="0.01"
              value={f.price}
              onChange={(e) => setF({ ...f, price: e.target.value })}
            />
            {tried && bad('price') && <span className="err">Enter a valid price.</span>}
          </label>
          <label>
            Original price (optional)
            <input
              type="number"
              min="1"
              step="0.01"
              value={f.original}
              onChange={(e) => setF({ ...f, original: e.target.value })}
            />
            {tried && bad('original') && <span className="err">Enter a valid original price.</span>}
          </label>
          <label>
            Category
            <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
              <option value="">Choose</option>
              {CATS.map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
            {tried && bad('category') && <span className="err">Choose a category.</span>}
          </label>
          <label>
            Condition
            <select value={f.condition} onChange={(e) => setF({ ...f, condition: e.target.value })}>
              <option value="">Choose</option>
              {CONDITIONS.map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
            {tried && bad('condition') && <span className="err">Choose a condition.</span>}
          </label>
        </div>

        <label>
          Description
          <textarea
            rows={3}
            value={f.description}
            onChange={(e) => setF({ ...f, description: e.target.value })}
            placeholder="Share condition, semester used, and what's included."
          />
          {tried && bad('description') && <span className="err">Enter at least 5 characters.</span>}
        </label>

        <div className="two">
          <label>
            Pickup location
            <input
              placeholder="e.g. Library entrance"
              value={f.location}
              onChange={(e) => setF({ ...f, location: e.target.value })}
            />
            {tried && bad('location') && <span className="err">Enter a pickup location.</span>}
          </label>
          <label>
            Campus
            <select value={f.campus} onChange={(e) => setF({ ...f, campus: e.target.value as Campus })}>
              {CAMPUSES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
        </div>

        <label>
          Photo URL (optional)
          <input
            type="url"
            placeholder="https://example.com/item.jpg"
            value={f.imageUrl.startsWith('data:') ? '' : f.imageUrl}
            onChange={(e) => setF({ ...f, imageUrl: e.target.value })}
          />
        </label>

        <label>
          Or upload a photo (auto-resized)
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => upload(e.target.files?.[0])} />
        </label>

        {f.imageUrl && (
          <div className="row">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={f.imageUrl}
              alt="Preview"
              style={{ maxHeight: 120, borderRadius: 12, objectFit: 'cover' }}
            />
            <button type="button" className="link" onClick={() => setF({ ...f, imageUrl: '' })}>
              Remove photo
            </button>
          </div>
        )}

        {err && <span className="err">{err}</span>}

        <div className="row">
          <button type="submit" className="btn" disabled={busy}>
            {busy ? 'Saving…' : existing ? 'Save changes' : 'Publish listing'}
          </button>
          <button type="button" className="btn alt" onClick={close} disabled={busy}>
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
