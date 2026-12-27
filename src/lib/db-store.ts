import 'server-only';
import { CATS } from './constants';
import { getDefaultCurrency, hasSupabaseConfig, useLocalDemoDatabase } from './env';
import { localDemoStore } from './local-demo';
import { computeSavingsMinor } from './money';
import { getAdminSupabase } from './supabase/admin';
import type {
  Campus,
  Category,
  Condition,
  ImpactMetrics,
  Listing,
  NotificationItem,
  Order,
} from './types';

function ensureBackendAvailable(): 'supabase' | 'local-demo' {
  if (hasSupabaseConfig()) return 'supabase';
  if (useLocalDemoDatabase()) return 'local-demo';
  throw new Error(
    'Database is not configured. Set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY.'
  );
}

type ListingRow = {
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
  reserved_until: string | null;
  created_at: string;
  seller?: { name: string; campus: Campus } | null;
};

function mapListingRow(row: ListingRow, viewerId?: string | null): Listing {
  return {
    id: row.id,
    seller_id: row.seller_id,
    seller_name: row.seller?.name || 'Campus Student',
    seller_campus: row.seller?.campus || row.campus,
    title: row.title,
    description: row.description,
    price_minor: row.price_minor,
    original_price_minor: row.original_price_minor,
    currency: row.currency,
    category: row.category,
    condition: row.condition,
    image_url: row.image_url,
    pickup_location: row.pickup_location,
    campus: row.campus,
    status: row.status,
    reserved_until: row.reserved_until,
    created_at: row.created_at,
    is_owner: Boolean(viewerId && viewerId === row.seller_id),
  };
}

export async function listListings(params: {
  q?: string;
  category?: string;
  campus?: string;
  sort?: string;
  includeMine?: boolean;
  viewerId?: string | null;
}): Promise<Listing[]> {
  if (ensureBackendAvailable() === 'local-demo') {
    return localDemoStore.listListings(params);
  }

  const admin = getAdminSupabase();
  // Best-effort cleanup of expired reservations before browsing.
  try {
    await admin.rpc('cleanup_expired_reservations');
  } catch {
    // Do not block reads if RPC cleanup fails transiently.
  }

  let query = admin
    .from('listings')
    .select(
      'id, seller_id, title, description, price_minor, original_price_minor, currency, category, condition, image_url, pickup_location, campus, status, reserved_until, created_at, seller:profiles!listings_seller_id_fkey(name, campus)'
    );

  if (params.includeMine && params.viewerId) {
    query = query.eq('seller_id', params.viewerId);
  } else {
    query = query.eq('status', 'available');
    if (params.category && params.category !== 'All') {
      query = query.eq('category', params.category);
    }
    if (params.campus && params.campus !== 'All campuses') {
      query = query.eq('campus', params.campus);
    }
    const q = (params.q || '').trim().replace(/[%_,()]/g, ' ');
    if (q) {
      query = query.or(`title.ilike.%${q}%,description.ilike.%${q}%`);
    }
  }

  const sort = params.sort || 'new';
  if (sort === 'low') {
    query = query.order('price_minor', { ascending: true });
  } else if (sort === 'high') {
    query = query.order('price_minor', { ascending: false });
  } else {
    query = query.order('created_at', { ascending: false });
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);

  const mapped = ((data || []) as unknown as ListingRow[]).map((r) =>
    mapListingRow(r, params.viewerId)
  );

  if (sort === 'save') {
    mapped.sort(
      (a, b) =>
        computeSavingsMinor(b.price_minor, b.original_price_minor) -
        computeSavingsMinor(a.price_minor, a.original_price_minor)
    );
  }
  return mapped;
}

export async function getListingById(id: string, viewerId?: string | null): Promise<Listing | null> {
  if (ensureBackendAvailable() === 'local-demo') {
    return localDemoStore.getListing(id, viewerId);
  }

  const admin = getAdminSupabase();
  try {
    await admin.rpc('cleanup_expired_reservations');
  } catch {
    // Non-fatal
  }

  const { data, error } = await admin
    .from('listings')
    .select(
      'id, seller_id, title, description, price_minor, original_price_minor, currency, category, condition, image_url, pickup_location, campus, status, reserved_until, created_at, seller:profiles!listings_seller_id_fkey(name, campus)'
    )
    .eq('id', id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return null;
  return mapListingRow(data as unknown as ListingRow, viewerId);
}

export async function createListingRecord(
  sellerId: string,
  input: {
    title: string;
    description: string;
    price_minor: number;
    original_price_minor: number | null;
    currency?: string;
    category: Category;
    condition: Condition;
    pickup_location: string;
    campus: Campus;
    image_url: string | null;
  }
): Promise<Listing> {
  const currency = input.currency || getDefaultCurrency();

  if (ensureBackendAvailable() === 'local-demo') {
    return localDemoStore.createListing(sellerId, { ...input, currency });
  }

  const admin = getAdminSupabase();
  const { data, error } = await admin
    .from('listings')
    .insert({
      seller_id: sellerId,
      title: input.title,
      description: input.description,
      price_minor: input.price_minor,
      original_price_minor: input.original_price_minor,
      currency,
      category: input.category,
      condition: input.condition,
      pickup_location: input.pickup_location,
      campus: input.campus,
      image_url: input.image_url,
      status: 'available',
    })
    .select(
      'id, seller_id, title, description, price_minor, original_price_minor, currency, category, condition, image_url, pickup_location, campus, status, reserved_until, created_at, seller:profiles!listings_seller_id_fkey(name, campus)'
    )
    .single();

  if (error) throw new Error(error.message);
  return mapListingRow(data as unknown as ListingRow, sellerId);
}

export async function updateListingRecord(
  id: string,
  ownerId: string,
  patch: Partial<{
    title: string;
    description: string;
    price_minor: number;
    original_price_minor: number | null;
    category: Category;
    condition: Condition;
    pickup_location: string;
    campus: Campus;
    image_url: string | null;
  }>
): Promise<{ ok: true; listing: Listing } | { ok: false; status: number; error: string }> {
  if (ensureBackendAvailable() === 'local-demo') {
    return localDemoStore.updateListing(id, ownerId, patch);
  }

  const admin = getAdminSupabase();
  const { data: existing, error: fetchErr } = await admin
    .from('listings')
    .select('id, seller_id, status')
    .eq('id', id)
    .maybeSingle();

  if (fetchErr) throw new Error(fetchErr.message);
  if (!existing) return { ok: false, status: 404, error: 'Listing not found.' };
  if (existing.seller_id !== ownerId) {
    return { ok: false, status: 403, error: 'Only the owner can edit this listing.' };
  }
  if (existing.status !== 'available') {
    return { ok: false, status: 409, error: 'Reserved or sold listings cannot be edited.' };
  }

  const { data, error } = await admin
    .from('listings')
    .update(patch)
    .eq('id', id)
    .eq('seller_id', ownerId)
    .eq('status', 'available')
    .select(
      'id, seller_id, title, description, price_minor, original_price_minor, currency, category, condition, image_url, pickup_location, campus, status, reserved_until, created_at, seller:profiles!listings_seller_id_fkey(name, campus)'
    )
    .single();

  if (error) throw new Error(error.message);
  return { ok: true, listing: mapListingRow(data as unknown as ListingRow, ownerId) };
}

export async function deleteListingRecord(
  id: string,
  ownerId: string
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  if (ensureBackendAvailable() === 'local-demo') {
    return localDemoStore.deleteListing(id, ownerId);
  }

  const admin = getAdminSupabase();
  const { data: existing } = await admin
    .from('listings')
    .select('id, seller_id, status')
    .eq('id', id)
    .maybeSingle();

  if (!existing) return { ok: false, status: 404, error: 'Listing not found.' };
  if (existing.seller_id !== ownerId) {
    return { ok: false, status: 403, error: 'Only the owner can remove this listing.' };
  }
  if (existing.status !== 'available') {
    return { ok: false, status: 409, error: 'Only available listings can be removed.' };
  }

  const { error } = await admin
    .from('listings')
    .delete()
    .eq('id', id)
    .eq('seller_id', ownerId)
    .eq('status', 'available');

  if (error) throw new Error(error.message);
  return { ok: true };
}

export async function reserveListingForCheckout(
  listingId: string,
  buyerId: string,
  reservationMinutes: number
): Promise<
  | {
      ok: true;
      listing: { id: string; title: string; price_minor: number; currency: string; pickup_location: string; image_url: string | null };
      order: Order;
    }
  | { ok: false; code: string; error: string }
> {
  if (ensureBackendAvailable() === 'local-demo') {
    return localDemoStore.reserveListing(listingId, buyerId, reservationMinutes);
  }

  const admin = getAdminSupabase();
  const { data, error } = await admin.rpc('reserve_listing_for_checkout', {
    p_listing_id: listingId,
    p_buyer_id: buyerId,
    p_reservation_minutes: reservationMinutes,
  });

  if (error) throw new Error(error.message);
  const result = data as {
    ok: boolean;
    code?: string;
    error?: string;
    listing?: { id: string; title: string; price_minor: number; currency: string; pickup_location: string; image_url: string | null };
    order?: Order;
  };
  if (!result.ok || !result.listing || !result.order) {
    return { ok: false, code: result.code || 'ERROR', error: result.error || 'Could not reserve listing.' };
  }
  return { ok: true, listing: result.listing, order: result.order };
}

export async function attachCheckoutSessionId(orderId: string, sessionId: string) {
  if (ensureBackendAvailable() === 'local-demo') {
    localDemoStore.attachCheckoutSession(orderId, sessionId);
    return;
  }

  const admin = getAdminSupabase();
  const { error } = await admin
    .from('orders')
    .update({ stripe_checkout_session_id: sessionId })
    .eq('id', orderId);
  if (error) throw new Error(error.message);
}

export async function releaseListingReservation(
  listingId: string,
  orderId: string,
  newOrderStatus: 'failed' | 'expired'
) {
  if (ensureBackendAvailable() === 'local-demo') {
    return localDemoStore.releaseReservation(listingId, orderId, newOrderStatus);
  }

  const admin = getAdminSupabase();
  const { data, error } = await admin.rpc('release_listing_reservation', {
    p_listing_id: listingId,
    p_order_id: orderId,
    p_new_order_status: newOrderStatus,
  });
  if (error) throw new Error(error.message);
  return data;
}

export async function hasProcessedWebhookEvent(eventId: string): Promise<boolean> {
  if (ensureBackendAvailable() === 'local-demo') {
    return localDemoStore.hasWebhookEvent(eventId);
  }
  const admin = getAdminSupabase();
  const { data } = await admin
    .from('stripe_webhook_events')
    .select('event_id')
    .eq('event_id', eventId)
    .maybeSingle();
  return Boolean(data);
}

export async function recordWebhookEvent(
  eventId: string,
  eventType: string,
  status: 'processed' | 'ignored',
  summary?: Record<string, unknown>
): Promise<boolean> {
  if (ensureBackendAvailable() === 'local-demo') {
    return localDemoStore.recordWebhookEvent(eventId, eventType, status, summary);
  }
  const admin = getAdminSupabase();
  const { error } = await admin.from('stripe_webhook_events').insert({
    event_id: eventId,
    event_type: eventType,
    status,
    payload_summary: summary || null,
  });
  if (error) {
    // Unique violation => duplicate delivery handled concurrently.
    if (error.code === '23505') return false;
    throw new Error(error.message);
  }
  return true;
}

export async function confirmOrderPayment(params: {
  orderId: string;
  listingId: string;
  sessionId: string;
  paymentIntentId: string | null;
  amountMinor: number | null;
  currency: string | null;
}) {
  if (ensureBackendAvailable() === 'local-demo') {
    return localDemoStore.confirmOrderPayment(params);
  }

  const admin = getAdminSupabase();
  const { data, error } = await admin.rpc('confirm_order_payment', {
    p_order_id: params.orderId,
    p_listing_id: params.listingId,
    p_session_id: params.sessionId,
    p_payment_intent_id: params.paymentIntentId,
    p_amount_minor: params.amountMinor,
    p_currency: params.currency,
  });
  if (error) throw new Error(error.message);
  return data as { ok: boolean; already_paid?: boolean; code?: string; error?: string; order?: Order };
}

export async function markOrderRefunded(paymentIntentId: string) {
  if (ensureBackendAvailable() === 'local-demo') {
    localDemoStore.markOrderRefunded(paymentIntentId);
    return;
  }
  const admin = getAdminSupabase();
  await admin
    .from('orders')
    .update({ payment_status: 'refunded' })
    .eq('stripe_payment_intent_id', paymentIntentId);
}

type OrderQueryRow = Order & {
  buyer?: { name: string } | null;
  seller?: { name: string } | null;
};

function mapOrderRow(row: OrderQueryRow, viewerId: string): Order {
  return {
    id: row.id,
    listing_id: row.listing_id,
    buyer_id: row.buyer_id,
    seller_id: row.seller_id,
    amount_minor: row.amount_minor,
    currency: row.currency,
    stripe_checkout_session_id: row.stripe_checkout_session_id,
    stripe_payment_intent_id: row.stripe_payment_intent_id,
    payment_status: row.payment_status,
    pickup_status: row.pickup_status,
    pickup_location: row.pickup_location,
    pickup_time: row.pickup_time,
    created_at: row.created_at,
    listing: row.listing,
    buyer_name: row.buyer?.name || 'Buyer',
    seller_name: row.seller?.name || 'Seller',
    role: row.buyer_id === viewerId ? 'buyer' : 'seller',
  };
}

const ORDER_SELECT =
  'id, listing_id, buyer_id, seller_id, amount_minor, currency, stripe_checkout_session_id, stripe_payment_intent_id, payment_status, pickup_status, pickup_location, pickup_time, created_at, listing:listings(id, title, price_minor, original_price_minor, currency, category, condition, image_url, pickup_location, campus, status), buyer:profiles!orders_buyer_id_fkey(name), seller:profiles!orders_seller_id_fkey(name)';

export async function listOrdersForUser(userId: string): Promise<Order[]> {
  if (ensureBackendAvailable() === 'local-demo') {
    return localDemoStore.listOrdersForUser(userId);
  }
  const admin = getAdminSupabase();
  const { data, error } = await admin
    .from('orders')
    .select(ORDER_SELECT)
    .or(`buyer_id.eq.${userId},seller_id.eq.${userId}`)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return ((data || []) as unknown as OrderQueryRow[]).map((r) => mapOrderRow(r, userId));
}

export async function getOrderForUser(
  orderId: string,
  userId: string
): Promise<{ ok: true; order: Order } | { ok: false; status: number; error: string }> {
  if (ensureBackendAvailable() === 'local-demo') {
    return localDemoStore.getOrderForUser(orderId, userId);
  }
  const admin = getAdminSupabase();
  const { data, error } = await admin
    .from('orders')
    .select(ORDER_SELECT)
    .eq('id', orderId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return { ok: false, status: 404, error: 'Order not found.' };
  const row = data as unknown as OrderQueryRow;
  if (row.buyer_id !== userId && row.seller_id !== userId) {
    return { ok: false, status: 403, error: 'You are not authorized to view this order.' };
  }
  return { ok: true, order: mapOrderRow(row, userId) };
}

export async function updateOrderPickup(
  orderId: string,
  userId: string,
  payload: { action: 'schedule'; pickupLocation: string; pickupTime: string } | { action: 'collect' }
): Promise<{ ok: true; order: Order } | { ok: false; status: number; error: string }> {
  if (ensureBackendAvailable() === 'local-demo') {
    return localDemoStore.updateOrderPickup(orderId, userId, payload);
  }

  const admin = getAdminSupabase();
  const { data: existing, error: fetchErr } = await admin
    .from('orders')
    .select('id, listing_id, buyer_id, seller_id, payment_status, pickup_status, listing:listings(title)')
    .eq('id', orderId)
    .maybeSingle();

  if (fetchErr) throw new Error(fetchErr.message);
  if (!existing) return { ok: false, status: 404, error: 'Order not found.' };

  const isBuyer = existing.buyer_id === userId;
  const isSeller = existing.seller_id === userId;
  if (!isBuyer && !isSeller) {
    return { ok: false, status: 403, error: 'Only the buyer or seller can update pickup.' };
  }
  if (existing.payment_status !== 'paid') {
    return { ok: false, status: 400, error: 'Pickup can only be updated for paid orders.' };
  }
  if (existing.pickup_status === 'collected') {
    return { ok: false, status: 409, error: 'This order has already been marked collected.' };
  }

  const listingTitle =
    (existing.listing as unknown as { title?: string } | null)?.title || 'your item';

  if (payload.action === 'schedule') {
    const ts = Date.parse(payload.pickupTime);
    if (Number.isNaN(ts) || ts <= Date.now()) {
      return { ok: false, status: 400, error: 'Choose a pickup date and time in the future.' };
    }
    const { data, error } = await admin
      .from('orders')
      .update({
        pickup_location: payload.pickupLocation,
        pickup_time: new Date(ts).toISOString(),
        pickup_status: 'scheduled',
      })
      .eq('id', orderId)
      .eq('payment_status', 'paid')
      .neq('pickup_status', 'collected')
      .select(ORDER_SELECT)
      .single();
    if (error) throw new Error(error.message);

    await admin.from('notifications').insert({
      user_id: isBuyer ? existing.seller_id : existing.buyer_id,
      text: `Pickup scheduled for ${listingTitle} at ${payload.pickupLocation}.`,
    });

    return { ok: true, order: mapOrderRow(data as unknown as OrderQueryRow, userId) };
  }

  // Seller-only transition -> collected
  if (!isSeller) {
    return { ok: false, status: 403, error: 'Only the seller can mark a paid order as collected.' };
  }
  const { data, error } = await admin
    .from('orders')
    .update({ pickup_status: 'collected' })
    .eq('id', orderId)
    .eq('seller_id', userId)
    .eq('payment_status', 'paid')
    .neq('pickup_status', 'collected')
    .select(ORDER_SELECT)
    .single();
  if (error) throw new Error(error.message);

  await admin.from('notifications').insert({
    user_id: existing.buyer_id,
    text: `${listingTitle} has been marked collected. Thanks for keeping it in the loop!`,
  });

  return { ok: true, order: mapOrderRow(data as unknown as OrderQueryRow, userId) };
}

export async function listWishlistForUser(userId: string): Promise<Listing[]> {
  if (ensureBackendAvailable() === 'local-demo') {
    return localDemoStore.listWishlist(userId);
  }
  const admin = getAdminSupabase();
  const { data, error } = await admin
    .from('wishlist')
    .select(
      'listing:listings(id, seller_id, title, description, price_minor, original_price_minor, currency, category, condition, image_url, pickup_location, campus, status, reserved_until, created_at, seller:profiles!listings_seller_id_fkey(name, campus))'
    )
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);

  return (data || [])
    .map((row) => (row as unknown as { listing: ListingRow | null }).listing)
    .filter((l): l is ListingRow => Boolean(l))
    .map((l) => mapListingRow(l, userId));
}

export async function addWishlistItem(
  userId: string,
  listingId: string
): Promise<{ ok: true; duplicate: boolean } | { ok: false; status: number; error: string }> {
  if (ensureBackendAvailable() === 'local-demo') {
    return localDemoStore.addWishlist(userId, listingId);
  }
  const admin = getAdminSupabase();
  const { data: listing } = await admin
    .from('listings')
    .select('id')
    .eq('id', listingId)
    .maybeSingle();
  if (!listing) return { ok: false, status: 404, error: 'Listing not found.' };

  const { error } = await admin.from('wishlist').insert({ user_id: userId, listing_id: listingId });
  if (error) {
    if (error.code === '23505') return { ok: true, duplicate: true };
    throw new Error(error.message);
  }
  return { ok: true, duplicate: false };
}

export async function removeWishlistItem(userId: string, listingId: string) {
  if (ensureBackendAvailable() === 'local-demo') {
    localDemoStore.removeWishlist(userId, listingId);
    return;
  }
  const admin = getAdminSupabase();
  const { error } = await admin
    .from('wishlist')
    .delete()
    .eq('user_id', userId)
    .eq('listing_id', listingId);
  if (error) throw new Error(error.message);
}

export async function getCampusImpact(): Promise<ImpactMetrics> {
  if (ensureBackendAvailable() === 'local-demo') {
    return localDemoStore.getImpact();
  }
  const admin = getAdminSupabase();

  const [ordersRes, availRes] = await Promise.all([
    admin
      .from('orders')
      .select('amount_minor, currency, pickup_status, created_at, listing:listings(category, original_price_minor)')
      .eq('payment_status', 'paid'),
    admin
      .from('listings')
      .select('price_minor, original_price_minor, pickup_location')
      .eq('status', 'available'),
  ]);

  if (ordersRes.error) throw new Error(ordersRes.error.message);
  if (availRes.error) throw new Error(availRes.error.message);

  const paidOrders = ordersRes.data || [];
  const collectedItems = paidOrders.filter((o) => o.pickup_status === 'collected').length;

  let estimatedSavingsMinor = 0;
  const catCounts = new Map<Category, number>(CATS.map((c) => [c, 0]));
  for (const o of paidOrders) {
    const l = o.listing as unknown as { category?: Category; original_price_minor?: number | null } | null;
    if (l) {
      estimatedSavingsMinor += computeSavingsMinor(o.amount_minor, l.original_price_minor);
      if (l.category) {
        catCounts.set(l.category, (catCounts.get(l.category) || 0) + 1);
      }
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

  const avail = availRes.data || [];
  const potentialSavingsMinor = avail.reduce(
    (sum, l) => sum + computeSavingsMinor(l.price_minor, l.original_price_minor),
    0
  );

  return {
    confirmedPurchases: paidOrders.length,
    collectedItems,
    estimatedSavingsMinor,
    currency: getDefaultCurrency(),
    popularCategories: CATS.map((category) => ({
      category,
      count: catCounts.get(category) || 0,
    })).sort((a, b) => b.count - a.count),
    recentActivity,
    marketplace: {
      availableCount: avail.length,
      potentialSavingsMinor,
      pickupSpotsCount: new Set(avail.map((l) => l.pickup_location)).size,
    },
    note: 'Estimated savings are calculated as original price minus resale price for confirmed paid orders where an original price was provided.',
    source: 'supabase',
  };
}

export async function listNotificationsForUser(userId: string): Promise<NotificationItem[]> {
  if (ensureBackendAvailable() === 'local-demo') {
    return localDemoStore.listNotifications(userId);
  }
  const admin = getAdminSupabase();
  const { data, error } = await admin
    .from('notifications')
    .select('id, user_id, text, is_read, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(20);
  if (error) throw new Error(error.message);
  return (data || []) as NotificationItem[];
}

export async function markNotificationsRead(userId: string) {
  if (ensureBackendAvailable() === 'local-demo') {
    localDemoStore.markAllNotificationsRead(userId);
    return;
  }
  const admin = getAdminSupabase();
  const { error } = await admin
    .from('notifications')
    .update({ is_read: true })
    .eq('user_id', userId)
    .eq('is_read', false);
  if (error) throw new Error(error.message);
}

export async function submitSupportMessage(userId: string | null, topic: string, message: string) {
  if (ensureBackendAvailable() === 'local-demo') {
    return localDemoStore.createSupportMessage(userId, topic, message);
  }
  const admin = getAdminSupabase();
  const { data, error } = await admin
    .from('support_messages')
    .insert({ user_id: userId, topic, message })
    .select('id, created_at')
    .single();
  if (error) throw new Error(error.message);
  return data;
}
