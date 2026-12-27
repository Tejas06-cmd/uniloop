'use client';

import { computeDiscountPct, computeSavingsMinor, formatMinorMoney, isFreshDrop } from '@/lib/money';
import type { Listing } from '@/lib/types';

export function ListingPic({ listing }: { listing: Pick<Listing, 'title' | 'category' | 'image_url'> }) {
  return (
    <div className="tile">
      {listing.image_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={listing.image_url} alt={listing.title} />
      ) : (
        <span>
          {listing.category}
          <br />
          Photo not added yet
        </span>
      )}
    </div>
  );
}

export function ListingPrice({
  listing,
}: {
  listing: Pick<Listing, 'price_minor' | 'original_price_minor' | 'currency'>;
}) {
  const saved = computeSavingsMinor(listing.price_minor, listing.original_price_minor);
  return (
    <div className="price">
      {formatMinorMoney(listing.price_minor, listing.currency)}
      {saved > 0 && listing.original_price_minor && (
        <s>{formatMinorMoney(listing.original_price_minor, listing.currency)}</s>
      )}
    </div>
  );
}

export function ListingCard({
  listing,
  open,
  fav,
  onFav,
}: {
  listing: Listing;
  open: () => void;
  fav: boolean;
  onFav: () => void;
}) {
  const pct = computeDiscountPct(listing.price_minor, listing.original_price_minor);
  const fresh = isFreshDrop(listing.created_at);
  const statusLabel =
    listing.status === 'sold'
      ? 'Sold'
      : listing.status === 'reserved'
        ? 'Reserved'
        : listing.condition;

  return (
    <div className="wrapcard">
      <button
        type="button"
        className="heart"
        aria-pressed={fav}
        aria-label={`${fav ? 'Unsave' : 'Save'} ${listing.title}`}
        onClick={onFav}
      >
        {fav ? '♥' : '♡'}
      </button>
      <button type="button" className="card" onClick={open}>
        <div className="media">
          <ListingPic listing={listing} />
          <span className="pill">{statusLabel}</span>
          {(fresh || pct >= 30) && (
            <span className="flags">
              {fresh && <span>✦ Fresh Drop</span>}
              {pct >= 30 && <span>Great Deal</span>}
            </span>
          )}
          {pct > 0 && <span className="pill off">Save {pct}%</span>}
        </div>
        <div className="body">
          <h3>{listing.title}</h3>
          <ListingPrice listing={listing} />
          <span className="mute">
            {listing.pickup_location}, {listing.campus}
          </span>
          <span className="view">View details</span>
        </div>
      </button>
    </div>
  );
}
