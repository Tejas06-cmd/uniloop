import 'server-only';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { CATS, DEMO_USERS } from './constants';
import { computeSavingsMinor } from './money';
import { getSeedImage } from './seed-images';
import type {
  Campus,
  Category,
  Condition,
  ImpactMetrics,
  Listing,
  NotificationItem,
  Order,
  Profile,
} from './types';

interface StoredListing {
  id: string;
  seller_id: string;
  title: string;
  description: string;
  price_minor: number;
  original_price_minor: number | null;
  currency: string;
  category: Category;
  condition: Condition;
  image_url: string | null;
  pickup_location: string;
  campus: Campus;
  status: 'available' | 'reserved' | 'sold';
  reserved_by: string | null;
  reserved_until: string | null;
  created_at: string;
}

interface StoredWishlist {
  id: string;
  user_id: string;
  listing_id: string;
  created_at: string;
}

interface StoredWebhookEvent {
  event_id: string;
  event_type: string;
  status: 'processed' | 'ignored';
  payload_summary?: Record<string, unknown>;
  processed_at: string;
}

interface StoredSupport {
  id: string;
  user_id: string | null;
  topic: string;
  message: string;
  created_at: string;
}

interface DemoDB {
  seedImagesVersion?: number;
  profiles: Profile[];
  listings: StoredListing[];
  orders: Order[];
  wishlist: StoredWishlist[];
  webhookEvents: StoredWebhookEvent[];
  notifications: NotificationItem[];
  support: StoredSupport[];
}

function getDataFilePath(): string {
  const baseDir = process.env.DATA_DIR?.trim() || path.join(process.cwd(), '.data');
  return path.join(baseDir, 'uniloop-demo-db.json');
}

function daysAgo(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString();
}

function createInitialDb(): DemoDB {
  const now = new Date().toISOString();
  return {
    seedImagesVersion: 1,
    profiles: [
      {
        id: DEMO_USERS.seller.id,
        name: DEMO_USERS.seller.name,
        campus: DEMO_USERS.seller.campus,
        avatar_url: null,
        created_at: now,
      },
      {
        id: DEMO_USERS.buyer.id,
        name: DEMO_USERS.buyer.name,
        campus: DEMO_USERS.buyer.campus,
        avatar_url: null,
        created_at: now,
      },
    ],
    listings: [
      {
        id: '22222222-2222-4222-8222-222222222201',
        seller_id: DEMO_USERS.seller.id,
        title: 'Casio Scientific Calculator',
        description: 'Used for one semester. All keys work, slide cover included.',
        price_minor: 60000,
        original_price_minor: 110000,
        currency: 'INR',
        category: 'Electronics',
        condition: 'Like new',
        image_url: '/images/calculator.jpg',
        pickup_location: 'Library entrance',
        campus: 'North Campus',
        status: 'available',
        reserved_by: null,
        reserved_until: null,
        created_at: daysAgo(1),
      },
      {
        id: '22222222-2222-4222-8222-222222222202',
        seller_id: DEMO_USERS.seller.id,
        title: 'Engineering Mathematics Book',
        description: 'Some pencil notes in the margins. No torn pages.',
        price_minor: 25000,
        original_price_minor: 65000,
        currency: 'INR',
        category: 'Books',
        condition: 'Good',
        image_url: '/images/engineering-mathematics.jpg',
        pickup_location: 'Academic Block A',
        campus: 'City Campus',
        status: 'available',
        reserved_by: null,
        reserved_until: null,
        created_at: daysAgo(2),
      },
      {
        id: '22222222-2222-4222-8222-222222222203',
        seller_id: DEMO_USERS.seller.id,
        title: 'Wireless Headphones',
        description: 'Clear sound and a battery that lasts through a study day.',
        price_minor: 90000,
        original_price_minor: 199900,
        currency: 'INR',
        category: 'Electronics',
        condition: 'Good',
        image_url: '/images/headphones.jpg',
        pickup_location: 'Student Centre',
        campus: 'Lakeside Campus',
        status: 'available',
        reserved_by: null,
        reserved_until: null,
        created_at: daysAgo(3),
      },
      {
        id: '22222222-2222-4222-8222-222222222204',
        seller_id: DEMO_USERS.seller.id,
        title: 'Study Lamp',
        description: 'Adjustable neck with warm light. Barely used.',
        price_minor: 35000,
        original_price_minor: 69900,
        currency: 'INR',
        category: 'Hostel',
        condition: 'Like new',
        image_url: '/images/study-lamp.jpg',
        pickup_location: 'Hostel B lobby',
        campus: 'North Campus',
        status: 'available',
        reserved_by: null,
        reserved_until: null,
        created_at: daysAgo(4),
      },
      {
        id: '22222222-2222-4222-8222-222222222205',
        seller_id: DEMO_USERS.seller.id,
        title: 'Laptop Stand',
        description: 'Foldable aluminium stand for laptops up to 15.6 inches.',
        price_minor: 45000,
        original_price_minor: 89900,
        currency: 'INR',
        category: 'Electronics',
        condition: 'Good',
        image_url: null,
        pickup_location: 'Main canteen',
        campus: 'City Campus',
        status: 'available',
        reserved_by: null,
        reserved_until: null,
        created_at: daysAgo(5),
      },
      {
        id: '22222222-2222-4222-8222-222222222206',
        seller_id: DEMO_USERS.seller.id,
        title: 'Hostel Kettle',
        description: '1.5 litre electric kettle, descaled and clean.',
        price_minor: 50000,
        original_price_minor: 95000,
        currency: 'INR',
        category: 'Hostel',
        condition: 'Good',
        image_url: '/images/kettle.jpg',
        pickup_location: 'Hostel C gate',
        campus: 'Lakeside Campus',
        status: 'available',
        reserved_by: null,
        reserved_until: null,
        created_at: daysAgo(6),
      },
      {
        id: '22222222-2222-4222-8222-222222222207',
        seller_id: DEMO_USERS.seller.id,
        title: 'College Backpack',
        description: 'Roomy, with a padded laptop sleeve. Slight wear at the base.',
        price_minor: 70000,
        original_price_minor: 150000,
        currency: 'INR',
        category: 'Clothing',
        condition: 'Fair',
        image_url: '/images/backpack.jpg',
        pickup_location: 'Sports complex',
        campus: 'North Campus',
        status: 'available',
        reserved_by: null,
        reserved_until: null,
        created_at: daysAgo(8),
      },
      {
        id: '22222222-2222-4222-8222-222222222208',
        seller_id: DEMO_USERS.seller.id,
        title: 'Mechanical Keyboard',
        description: 'Tactile switches, white backlight, original box.',
        price_minor: 120000,
        original_price_minor: 250000,
        currency: 'INR',
        category: 'Electronics',
        condition: 'Like new',
        image_url: null,
        pickup_location: 'Computer lab block',
        campus: 'City Campus',
        status: 'available',
        reserved_by: null,
        reserved_until: null,
        created_at: daysAgo(10),
      },
    ],
    orders: [],
    wishlist: [],
    webhookEvents: [],
    notifications: [],
    support: [],
  };
}

let memoryDb: DemoDB | null = null;

function loadDb(): DemoDB {
  if (memoryDb) return memoryDb;
  const filePath = getDataFilePath();
  try {
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as DemoDB;
      if (parsed && Array.isArray(parsed.listings)) {
        if (!parsed.seedImagesVersion) {
          for (const listing of parsed.listings) {
            if (!listing.image_url) listing.image_url = getSeedImage(listing.id);
          }
          parsed.seedImagesVersion = 1;
          persistDb(parsed);
        }
        memoryDb = parsed;
        return memoryDb;
      }
    }
  } catch {
    // Re-seed if local file is missing or unreadable.
  }
  memoryDb = createInitialDb();
  persistDb(memoryDb);
  return memoryDb;
}

function persistDb(db: DemoDB) {
  const filePath = getDataFilePath();
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(db, null, 2), 'utf8');
  } catch {
    // Keep operating in-memory if filesystem is read-only.
  }
}

function cleanupExpired(db: DemoDB) {
  const now = Date.now();
  let changed = false;
  for (const l of db.listings) {
    if (l.status === 'reserved' && l.reserved_until && Date.parse(l.reserved_until) < now) {
      for (const o of db.orders) {
        if (o.listing_id === l.id && o.payment_status === 'pending') {
          o.payment_status = 'expired';
          changed = true;
        }
      }
      l.status = 'available';
      l.reserved_by = null;
      l.reserved_until = null;
      changed = true;
    }
  }
  if (changed) persistDb(db);
}

function profileMap(db: DemoDB): Map<string, Profile> {
  return new Map(db.profiles.map((p) => [p.id, p]));
}

function hydrateListing(l: StoredListing, profiles: Map<string, Profile>, viewerId?: string | null): Listing {
  const seller = profiles.get(l.seller_id);
  return {
    id: l.id,
    seller_id: l.seller_id,
    seller_name: seller?.name || 'Campus Student',
    seller_campus: seller?.campus || l.campus,
    title: l.title,
    description: l.description,
    price_minor: l.price_minor,
    original_price_minor: l.original_price_minor,
    currency: l.currency,
    category: l.category,
    condition: l.condition,
    image_url: l.image_url,
    pickup_location: l.pickup_location,
    campus: l.campus,
    status: l.status,
    reserved_until: l.reserved_until,
    created_at: l.created_at,
    is_owner: Boolean(viewerId && viewerId === l.seller_id),
  };
}

function hydrateOrder(o: Order, db: DemoDB, viewerId?: string): Order {
  const profiles = profileMap(db);
  const listing = db.listings.find((l) => l.id === o.listing_id);
  return {
    ...o,
    buyer_name: profiles.get(o.buyer_id)?.name || 'Buyer',
    seller_name: profiles.get(o.seller_id)?.name || 'Seller',
    role: viewerId ? (o.buyer_id === viewerId ? 'buyer' : 'seller') : undefined,
    listing: listing
      ? {
          id: listing.id,
          title: listing.title,
          price_minor: listing.price_minor,
          original_price_minor: listing.original_price_minor,
          currency: listing.currency,
          category: listing.category,
          condition: listing.condition,
          image_url: listing.image_url,
          pickup_location: listing.pickup_location,
          campus: listing.campus,
          status: listing.status,
        }
      : undefined,
  };
}

export const localDemoStore = {
  ensureProfile(profile: Profile) {
    const db = loadDb();
    if (!db.profiles.some((p) => p.id === profile.id)) {
      db.profiles.push(profile);
      persistDb(db);
    }
  },

  listListings(params: {
    q?: string;
    category?: string;
    campus?: string;
    sort?: string;
    includeMine?: boolean;
    viewerId?: string | null;
  }): Listing[] {
    const db = loadDb();
    cleanupExpired(db);
    const profiles = profileMap(db);
    const search = (params.q || '').trim().toLowerCase();

    let rows = db.listings.filter((l) => {
      if (params.includeMine && params.viewerId) {
        return l.seller_id === params.viewerId;
      }
      if (l.status !== 'available') return false;
      if (params.category && params.category !== 'All' && l.category !== params.category) return false;
      if (params.campus && params.campus !== 'All campuses' && l.campus !== params.campus) return false;
      if (search) {
        const hay = `${l.title} ${l.description} ${l.category} ${l.pickup_location}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    const sort = params.sort || 'new';
    rows = [...rows].sort((a, b) => {
      if (sort === 'low') return a.price_minor - b.price_minor;
      if (sort === 'high') return b.price_minor - a.price_minor;
      if (sort === 'save') {
        return (
          computeSavingsMinor(b.price_minor, b.original_price_minor) -
          computeSavingsMinor(a.price_minor, a.original_price_minor)
        );
      }
      return Date.parse(b.created_at) - Date.parse(a.created_at);
    });

    return rows.map((l) => hydrateListing(l, profiles, params.viewerId));
  },

  getListing(id: string, viewerId?: string | null): Listing | null {
    const db = loadDb();
    cleanupExpired(db);
    const found = db.listings.find((l) => l.id === id);
    if (!found) return null;
    return hydrateListing(found, profileMap(db), viewerId);
  },

  createListing(
    sellerId: string,
    input: Omit<StoredListing, 'id' | 'seller_id' | 'status' | 'reserved_by' | 'reserved_until' | 'created_at'>
  ): Listing {
    const db = loadDb();
    const record: StoredListing = {
      ...input,
      id: crypto.randomUUID(),
      seller_id: sellerId,
      status: 'available',
      reserved_by: null,
      reserved_until: null,
      created_at: new Date().toISOString(),
    };
    db.listings.unshift(record);
    persistDb(db);
    return hydrateListing(record, profileMap(db), sellerId);
  },

  updateListing(id: string, ownerId: string, patch: Partial<StoredListing>): { ok: true; listing: Listing } | { ok: false; status: number; error: string } {
    const db = loadDb();
    cleanupExpired(db);
    const idx = db.listings.findIndex((l) => l.id === id);
    if (idx === -1) return { ok: false, status: 404, error: 'Listing not found.' };
    const existing = db.listings[idx];
    if (existing.seller_id !== ownerId) return { ok: false, status: 403, error: 'Only the owner can edit this listing.' };
    if (existing.status !== 'available') return { ok: false, status: 409, error: 'Reserved or sold listings cannot be edited.' };

    const updated: StoredListing = {
      ...existing,
      title: patch.title ?? existing.title,
      description: patch.description ?? existing.description,
      price_minor: patch.price_minor ?? existing.price_minor,
      original_price_minor: patch.original_price_minor !== undefined ? patch.original_price_minor : existing.original_price_minor,
      category: patch.category ?? existing.category,
      condition: patch.condition ?? existing.condition,
      pickup_location: patch.pickup_location ?? existing.pickup_location,
      campus: patch.campus ?? existing.campus,
      image_url: patch.image_url !== undefined ? patch.image_url : existing.image_url,
    };
    db.listings[idx] = updated;
    persistDb(db);
    return { ok: true, listing: hydrateListing(updated, profileMap(db), ownerId) };
  },

  deleteListing(id: string, ownerId: string): { ok: true } | { ok: false; status: number; error: string } {
    const db = loadDb();
    cleanupExpired(db);
    const idx = db.listings.findIndex((l) => l.id === id);
    if (idx === -1) return { ok: false, status: 404, error: 'Listing not found.' };
    if (db.listings[idx].seller_id !== ownerId) return { ok: false, status: 403, error: 'Only the owner can remove this listing.' };
    if (db.listings[idx].status !== 'available') return { ok: false, status: 409, error: 'Only available listings can be removed.' };
    db.listings.splice(idx, 1);
    db.wishlist = db.wishlist.filter((w) => w.listing_id !== id);
    persistDb(db);
    return { ok: true };
  },

  reserveListing(listingId: string, buyerId: string, reservationMinutes: number) {
    const db = loadDb();
    cleanupExpired(db);
    const listing = db.listings.find((l) => l.id === listingId);
    if (!listing) return { ok: false as const, code: 'NOT_FOUND', error: 'Listing not found.' };
    if (listing.seller_id === buyerId) return { ok: false as const, code: 'OWN_LISTING', error: 'You cannot purchase your own listing.' };
    if (listing.status === 'sold') return { ok: false as const, code: 'SOLD', error: 'This item has already been sold.' };
    if (listing.status === 'reserved') {
      return { ok: false as const, code: 'RESERVED', error: 'This item is currently reserved in another checkout.' };
    }

    listing.status = 'reserved';
    listing.reserved_by = buyerId;
    listing.reserved_until = new Date(Date.now() + reservationMinutes * 60_000).toISOString();

    const order: Order = {
      id: crypto.randomUUID(),
      listing_id: listing.id,
      buyer_id: buyerId,
      seller_id: listing.seller_id,
      amount_minor: listing.price_minor,
      currency: listing.currency,
      stripe_checkout_session_id: null,
      stripe_payment_intent_id: null,
      payment_status: 'pending',
      pickup_status: 'pending',
      pickup_location: listing.pickup_location,
      pickup_time: null,
      created_at: new Date().toISOString(),
    };
    db.orders.unshift(order);
    persistDb(db);
    return { ok: true as const, listing, order };
  },

  attachCheckoutSession(orderId: string, sessionId: string) {
    const db = loadDb();
    const order = db.orders.find((o) => o.id === orderId);
    if (order) {
      order.stripe_checkout_session_id = sessionId;
      persistDb(db);
    }
  },

  releaseReservation(listingId: string, orderId: string, newStatus: 'failed' | 'expired') {
    const db = loadDb();
    const order = db.orders.find((o) => o.id === orderId);
    if (!order) return { ok: false, code: 'ORDER_NOT_FOUND' };
    if (order.payment_status === 'paid') return { ok: true, skipped: true };
    if (order.payment_status === 'pending') {
      order.payment_status = newStatus;
    }
    const listing = db.listings.find((l) => l.id === listingId);
    if (listing && listing.status === 'reserved' && listing.reserved_by === order.buyer_id) {
      listing.status = 'available';
      listing.reserved_by = null;
      listing.reserved_until = null;
    }
    persistDb(db);
    return { ok: true, released: true };
  },

  hasWebhookEvent(eventId: string): boolean {
    return loadDb().webhookEvents.some((e) => e.event_id === eventId);
  },

  recordWebhookEvent(eventId: string, eventType: string, status: 'processed' | 'ignored', summary?: Record<string, unknown>) {
    const db = loadDb();
    if (db.webhookEvents.some((e) => e.event_id === eventId)) return false;
    db.webhookEvents.push({
      event_id: eventId,
      event_type: eventType,
      status,
      payload_summary: summary,
      processed_at: new Date().toISOString(),
    });
    persistDb(db);
    return true;
  },

  confirmOrderPayment(params: {
    orderId: string;
    listingId: string;
    sessionId: string;
    paymentIntentId: string | null;
    amountMinor: number | null;
    currency: string | null;
  }) {
    const db = loadDb();
    const order = db.orders.find((o) => o.id === params.orderId);
    if (!order) return { ok: false, code: 'ORDER_NOT_FOUND', error: 'Order not found.' };
    if (order.payment_status === 'paid') return { ok: true, already_paid: true, order };
    if (params.amountMinor !== null && order.amount_minor !== params.amountMinor) {
      return { ok: false, code: 'AMOUNT_MISMATCH', error: 'Payment amount mismatch.' };
    }
    if (params.currency && order.currency.toUpperCase() !== params.currency.toUpperCase()) {
      return { ok: false, code: 'CURRENCY_MISMATCH', error: 'Payment currency mismatch.' };
    }
    const listing = db.listings.find((l) => l.id === params.listingId);
    if (!listing) return { ok: false, code: 'LISTING_NOT_FOUND', error: 'Listing not found.' };
    if (listing.status === 'sold') {
      return { ok: false, code: 'DUPLICATE_PURCHASE', error: 'Listing already sold.' };
    }

    order.payment_status = 'paid';
    order.stripe_checkout_session_id = order.stripe_checkout_session_id || params.sessionId;
    order.stripe_payment_intent_id = params.paymentIntentId || order.stripe_payment_intent_id;
    listing.status = 'sold';
    listing.reserved_by = order.buyer_id;
    listing.reserved_until = null;

    db.notifications.unshift(
      {
        id: crypto.randomUUID(),
        user_id: order.buyer_id,
        text: `Payment confirmed for ${listing.title}! Schedule your campus pickup.`,
        is_read: false,
        created_at: new Date().toISOString(),
      },
      {
        id: crypto.randomUUID(),
        user_id: order.seller_id,
        text: `Item sold: ${listing.title}. Coordinate pickup with the buyer.`,
        is_read: false,
        created_at: new Date().toISOString(),
      }
    );
    persistDb(db);
    return { ok: true, already_paid: false, order };
  },

  markOrderRefunded(paymentIntentId: string) {
    const db = loadDb();
    const order = db.orders.find((o) => o.stripe_payment_intent_id === paymentIntentId);
    if (order) {
      order.payment_status = 'refunded';
      persistDb(db);
    }
  },

  listOrdersForUser(userId: string): Order[] {
    const db = loadDb();
    cleanupExpired(db);
    return db.orders
      .filter((o) => o.buyer_id === userId || o.seller_id === userId)
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
      .map((o) => hydrateOrder(o, db, userId));
  },

  getOrderForUser(orderId: string, userId: string): { ok: true; order: Order } | { ok: false; status: number; error: string } {
    const db = loadDb();
    cleanupExpired(db);
    const order = db.orders.find((o) => o.id === orderId);
    if (!order) return { ok: false, status: 404, error: 'Order not found.' };
    if (order.buyer_id !== userId && order.seller_id !== userId) {
      return { ok: false, status: 403, error: 'You are not authorized to view this order.' };
    }
    return { ok: true, order: hydrateOrder(order, db, userId) };
  },

  updateOrderPickup(
    orderId: string,
    userId: string,
    payload: { action: 'schedule'; pickupLocation: string; pickupTime: string } | { action: 'collect' }
  ): { ok: true; order: Order } | { ok: false; status: number; error: string } {
    const db = loadDb();
    const order = db.orders.find((o) => o.id === orderId);
    if (!order) return { ok: false, status: 404, error: 'Order not found.' };
    const isBuyer = order.buyer_id === userId;
    const isSeller = order.seller_id === userId;
    if (!isBuyer && !isSeller) {
      return { ok: false, status: 403, error: 'Only the buyer or seller can update pickup.' };
    }
    if (order.payment_status !== 'paid') {
      return { ok: false, status: 400, error: 'Pickup can only be updated for paid orders.' };
    }
    if (order.pickup_status === 'collected') {
      return { ok: false, status: 409, error: 'This order has already been marked collected.' };
    }

    if (payload.action === 'schedule') {
      const ts = Date.parse(payload.pickupTime);
      if (Number.isNaN(ts) || ts <= Date.now()) {
        return { ok: false, status: 400, error: 'Choose a pickup date and time in the future.' };
      }
      order.pickup_location = payload.pickupLocation;
      order.pickup_time = new Date(ts).toISOString();
      order.pickup_status = 'scheduled';
      const notifyTarget = isBuyer ? order.seller_id : order.buyer_id;
      const listingTitle = db.listings.find((l) => l.id === order.listing_id)?.title || 'your item';
      db.notifications.unshift({
        id: crypto.randomUUID(),
        user_id: notifyTarget,
        text: `Pickup scheduled for ${listingTitle} at ${payload.pickupLocation}.`,
        is_read: false,
        created_at: new Date().toISOString(),
      });
    } else {
      if (!isSeller) {
        return { ok: false, status: 403, error: 'Only the seller can mark a paid order as collected.' };
      }
      order.pickup_status = 'collected';
      const listingTitle = db.listings.find((l) => l.id === order.listing_id)?.title || 'your order';
      db.notifications.unshift({
        id: crypto.randomUUID(),
        user_id: order.buyer_id,
        text: `${listingTitle} has been marked collected. Thanks for keeping it in the loop!`,
        is_read: false,
        created_at: new Date().toISOString(),
      });
    }

    persistDb(db);
    return { ok: true, order: hydrateOrder(order, db, userId) };
  },

  listWishlist(userId: string): Listing[] {
    const db = loadDb();
    cleanupExpired(db);
    const profiles = profileMap(db);
    const ids = new Set(db.wishlist.filter((w) => w.user_id === userId).map((w) => w.listing_id));
    return db.listings.filter((l) => ids.has(l.id)).map((l) => hydrateListing(l, profiles, userId));
  },

  addWishlist(userId: string, listingId: string): { ok: true; duplicate: boolean } | { ok: false; status: number; error: string } {
    const db = loadDb();
    if (!db.listings.some((l) => l.id === listingId)) {
      return { ok: false, status: 404, error: 'Listing not found.' };
    }
    if (db.wishlist.some((w) => w.user_id === userId && w.listing_id === listingId)) {
      return { ok: true, duplicate: true };
    }
    db.wishlist.unshift({
      id: crypto.randomUUID(),
      user_id: userId,
      listing_id: listingId,
      created_at: new Date().toISOString(),
    });
    persistDb(db);
    return { ok: true, duplicate: false };
  },

  removeWishlist(userId: string, listingId: string) {
    const db = loadDb();
    db.wishlist = db.wishlist.filter((w) => !(w.user_id === userId && w.listing_id === listingId));
    persistDb(db);
  },

  getImpact(): ImpactMetrics {
    const db = loadDb();
    cleanupExpired(db);
    const listingMap = new Map(db.listings.map((l) => [l.id, l]));
    const paidOrders = db.orders.filter((o) => o.payment_status === 'paid');
    const collectedItems = paidOrders.filter((o) => o.pickup_status === 'collected').length;

    let estimatedSavingsMinor = 0;
    const categoryCounts = new Map<Category, number>(CATS.map((c) => [c, 0]));
    for (const o of paidOrders) {
      const l = listingMap.get(o.listing_id);
      if (l) {
        estimatedSavingsMinor += computeSavingsMinor(o.amount_minor, l.original_price_minor);
        categoryCounts.set(l.category, (categoryCounts.get(l.category) || 0) + 1);
      }
    }

    const recentActivity = Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - 6 + i);
      const dayStr = d.toDateString();
      return {
        label: d.toLocaleDateString('en-IN', { weekday: 'short' }),
        date: d.toISOString().slice(0, 10),
        count: paidOrders.filter((o) => new Date(o.created_at).toDateString() === dayStr).length,
      };
    });

    const availableListings = db.listings.filter((l) => l.status === 'available');
    const potentialSavingsMinor = availableListings.reduce(
      (sum, l) => sum + computeSavingsMinor(l.price_minor, l.original_price_minor),
      0
    );

    return {
      confirmedPurchases: paidOrders.length,
      collectedItems,
      estimatedSavingsMinor,
      currency: 'INR',
      popularCategories: CATS.map((category) => ({
        category,
        count: categoryCounts.get(category) || 0,
      })).sort((a, b) => b.count - a.count),
      recentActivity,
      marketplace: {
        availableCount: availableListings.length,
        potentialSavingsMinor,
        pickupSpotsCount: new Set(availableListings.map((l) => l.pickup_location)).size,
      },
      note: 'Estimated savings are calculated as original price minus resale price for confirmed paid orders where an original price was provided.',
      source: 'local-demo',
    };
  },

  listNotifications(userId: string): NotificationItem[] {
    return loadDb()
      .notifications.filter((n) => n.user_id === userId)
      .slice(0, 20);
  },

  markAllNotificationsRead(userId: string) {
    const db = loadDb();
    let changed = false;
    for (const n of db.notifications) {
      if (n.user_id === userId && !n.is_read) {
        n.is_read = true;
        changed = true;
      }
    }
    if (changed) persistDb(db);
  },

  createSupportMessage(userId: string | null, topic: string, message: string) {
    const db = loadDb();
    const record: StoredSupport = {
      id: crypto.randomUUID(),
      user_id: userId,
      topic,
      message,
      created_at: new Date().toISOString(),
    };
    db.support.push(record);
    persistDb(db);
    return record;
  },
};
