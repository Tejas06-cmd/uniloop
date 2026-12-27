/**
 * UniLoop End-to-End API Flow Verification Script
 * Covers flows A–M against a running local UniLoop server (http://localhost:3000).
 *
 * Usage:
 *   npm run dev   (in terminal 1)
 *   npm run test:flows   (in terminal 2)
 *
 * Optional env:
 *   BASE_URL=http://localhost:3000
 *   STRIPE_WEBHOOK_SECRET=whsec_...   (enables live signed webhook tests G, H, I, J, K, L)
 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';

const BASE = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/+$/, '');
const WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || '';

function makeJar() {
  let cookie = '';
  return {
    get header() {
      return cookie ? { Cookie: cookie } : {};
    },
    capture(res) {
      const set = res.headers.getSetCookie?.() || [];
      if (set.length) {
        const merged = new Map();
        for (const part of cookie.split(';').map((s) => s.trim()).filter(Boolean)) {
          const [k, ...rest] = part.split('=');
          merged.set(k, rest.join('='));
        }
        for (const line of set) {
          const [pair] = line.split(';');
          const [k, ...rest] = pair.split('=');
          if (rest.join('=')) merged.set(k.trim(), rest.join('='));
          else merged.delete(k.trim());
        }
        cookie = [...merged.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
      }
    },
  };
}

async function req(path, { method = 'GET', body, jar, rawBody, headers = {} } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(jar ? jar.header : {}),
      ...headers,
    },
    body: rawBody !== undefined ? rawBody : body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (jar) jar.capture(res);
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: res.status, json, text };
}

function signStripeWebhook(payload, secret) {
  const ts = Math.floor(Date.now() / 1000);
  const sig = crypto.createHmac('sha256', secret).update(`${ts}.${payload}`).digest('hex');
  return `t=${ts},v1=${sig}`;
}

async function run() {
  console.log(`Testing UniLoop APIs at ${BASE} ...`);
  const seller = makeJar();
  const buyer = makeJar();

  // Health check
  const health = await req('/api/health');
  assert.equal(health.status, 200, 'Health endpoint should return 200');
  console.log('✓ Health check ok', health.json?.config);

  // Flow A: Browse listings
  const listA = await req('/api/listings');
  assert.equal(listA.status, 200);
  assert.ok(Array.isArray(listA.json?.listings) && listA.json.listings.length > 0, 'Expected seeded listings');
  console.log(`✓ A. Browse listings (${listA.json.listings.length} available)`);

  // Auth: sign in demo seller & buyer
  const sAuth = await req('/api/auth/demo', { method: 'POST', body: { account: 'seller' }, jar: seller });
  assert.equal(sAuth.status, 200, 'Demo seller sign-in failed (ensure local demo auth is enabled)');
  const bAuth = await req('/api/auth/demo', { method: 'POST', body: { account: 'buyer' }, jar: buyer });
  assert.equal(bAuth.status, 200, 'Demo buyer sign-in failed');

  // Flow B: Create a listing (owner derived strictly from session)
  const created = await req('/api/listings', {
    method: 'POST',
    jar: seller,
    body: {
      title: 'Test Drafting Compass',
      description: 'Precision steel compass used in one engineering graphics course.',
      price_minor: 30000,
      original_price_minor: 55000,
      category: 'Other',
      condition: 'Like new',
      pickup_location: 'Library entrance',
      campus: 'North Campus',
      image_url: null,
    },
  });
  assert.equal(created.status, 201, `Create listing failed: ${created.text}`);
  const testListingId = created.json.listing.id;
  console.log(`✓ B. Create listing (${testListingId})`);

  // Flow C: Search and filter
  const search = await req('/api/listings?q=Drafting&category=Other&campus=North+Campus&sort=save');
  assert.equal(search.status, 200);
  assert.ok(search.json.listings.some((l) => l.id === testListingId), 'Created listing should match search & filter');
  console.log('✓ C. Search, filter, and sort');

  // Flow D: Save wishlist item + dedupe
  const w1 = await req('/api/wishlist', { method: 'POST', jar: buyer, body: { listingId: testListingId } });
  assert.equal(w1.status, 201);
  const w2 = await req('/api/wishlist', { method: 'POST', jar: buyer, body: { listingId: testListingId } });
  assert.equal(w2.status, 200);
  assert.equal(w2.json.duplicate, true);
  const wList = await req('/api/wishlist', { jar: buyer });
  assert.ok(wList.json.listings.some((l) => l.id === testListingId));
  console.log('✓ D. Save wishlist item & prevent duplicates');

  // Flow M: Reject unauthorized updates
  const unauthCreate = await req('/api/listings', { method: 'POST', body: { title: 'Hacker item' } });
  assert.equal(unauthCreate.status, 401);
  const crossEdit = await req(`/api/listings/${testListingId}`, {
    method: 'PATCH',
    jar: buyer,
    body: { price_minor: 100 },
  });
  assert.equal(crossEdit.status, 403, 'Non-owner must be blocked from editing listing');
  const selfBuy = await req('/api/checkout', {
    method: 'POST',
    jar: seller,
    body: { listingId: testListingId },
  });
  assert.ok([400, 503].includes(selfBuy.status), `Expected 400 (own listing) or 503 (no Stripe key), got ${selfBuy.status}`);
  console.log('✓ M. Reject unauthorized mutations');

  // Flow E: Start Stripe Checkout (when STRIPE_SECRET_KEY is configured)
  const badWebhook = await req('/api/stripe/webhook', {
    method: 'POST',
    rawBody: '{}',
    headers: { 'stripe-signature': 't=1,v1=invalid' },
  });
  assert.ok([400, 503].includes(badWebhook.status), 'Invalid webhook signature must be rejected');
  console.log('✓ Webhook signature check rejects invalid signatures');

  if (health.json?.config?.stripe && WEBHOOK_SECRET) {
    const co = await req('/api/checkout', { method: 'POST', jar: buyer, body: { listingId: testListingId } });
    assert.equal(co.status, 200, `Checkout failed: ${co.text}`);
    assert.ok(co.json.url && co.json.orderId && co.json.sessionId);
    console.log(`✓ E. Start Stripe Checkout (${co.json.orderId})`);

    // Flow J: Expire checkout safely
    const expirePayload = JSON.stringify({
      id: `evt_expire_${Date.now()}`,
      type: 'checkout.session.expired',
      data: {
        object: {
          id: co.json.sessionId,
          metadata: { order_id: co.json.orderId, listing_id: testListingId },
        },
      },
    });
    const expRes = await req('/api/stripe/webhook', {
      method: 'POST',
      rawBody: expirePayload,
      headers: { 'stripe-signature': signStripeWebhook(expirePayload, WEBHOOK_SECRET) },
    });
    assert.equal(expRes.status, 200);
    const afterExpire = await req(`/api/listings/${testListingId}`);
    assert.equal(afterExpire.json.listing.status, 'available');
    console.log('✓ J. Expire checkout releases reservation safely');

    // Start checkout again and confirm payment via signed webhook (F/G)
    const co2 = await req('/api/checkout', { method: 'POST', jar: buyer, body: { listingId: testListingId } });
    assert.equal(co2.status, 200);
    const eventId = `evt_paid_${Date.now()}`;
    const paidPayload = JSON.stringify({
      id: eventId,
      type: 'checkout.session.completed',
      data: {
        object: {
          id: co2.json.sessionId,
          payment_status: 'paid',
          payment_intent: `pi_test_${Date.now()}`,
          amount_total: 30000,
          currency: 'inr',
          metadata: { order_id: co2.json.orderId, listing_id: testListingId },
        },
      },
    });
    const sig = signStripeWebhook(paidPayload, WEBHOOK_SECRET);
    const paidRes = await req('/api/stripe/webhook', {
      method: 'POST',
      rawBody: paidPayload,
      headers: { 'stripe-signature': sig },
    });
    assert.equal(paidRes.status, 200);
    assert.equal(paidRes.json.paid, true);
    console.log('✓ G. Verified webhook creates paid order & marks listing sold');

    // Flow H: Reject duplicate webhook processing
    const dupRes = await req('/api/stripe/webhook', {
      method: 'POST',
      rawBody: paidPayload,
      headers: { 'stripe-signature': sig },
    });
    assert.equal(dupRes.status, 200);
    assert.equal(dupRes.json.duplicate, true);
    console.log('✓ H. Duplicate webhook rejected idempotently');

    // Flow I: Reject purchase of sold item
    const soldAttempt = await req('/api/checkout', { method: 'POST', jar: buyer, body: { listingId: testListingId } });
    assert.equal(soldAttempt.status, 409);
    console.log('✓ I. Reject purchase of sold item');

    // Flow K: Schedule pickup (buyer) & reject buyer collect & allow seller collect
    const futureIso = new Date(Date.now() + 2 * 3_600_000).toISOString();
    const sched = await req(`/api/orders/${co2.json.orderId}/pickup`, {
      method: 'PATCH',
      jar: buyer,
      body: { action: 'schedule', pickupLocation: 'Main canteen', pickupTime: futureIso },
    });
    assert.equal(sched.status, 200);
    assert.equal(sched.json.order.pickup_status, 'scheduled');

    const buyerCollect = await req(`/api/orders/${co2.json.orderId}/pickup`, {
      method: 'PATCH',
      jar: buyer,
      body: { action: 'collect' },
    });
    assert.equal(buyerCollect.status, 403, 'Buyer must not mark order collected');

    const sellerCollect = await req(`/api/orders/${co2.json.orderId}/pickup`, {
      method: 'PATCH',
      jar: seller,
      body: { action: 'collect' },
    });
    assert.equal(sellerCollect.status, 200);
    assert.equal(sellerCollect.json.order.pickup_status, 'collected');
    console.log('✓ K. Schedule pickup & seller-only collect verified');

    // Flow L: Campus Impact updated
    const impact = await req('/api/impact');
    assert.equal(impact.status, 200);
    assert.ok(impact.json.confirmedPurchases >= 1 && impact.json.estimatedSavingsMinor >= 25000);
    console.log('✓ L. Campus Impact updated from real order records');
  } else {
    // Cleanup test listing & verify Impact endpoint responds cleanly
    const impact = await req('/api/impact');
    assert.equal(impact.status, 200);
    await req(`/api/wishlist/${testListingId}`, { method: 'DELETE', jar: buyer });
    await req(`/api/listings/${testListingId}`, { method: 'DELETE', jar: seller });
    console.log('ℹ Skipped live Stripe Checkout/webhook tests (set STRIPE_SECRET_KEY + STRIPE_WEBHOOK_SECRET to run E–L).');
  }

  console.log('\nAll executed UniLoop flow checks passed!');
}

run().catch((err) => {
  console.error('✗ Test failed:', err);
  process.exit(1);
});
