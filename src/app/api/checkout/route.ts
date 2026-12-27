import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/auth';
import {
  attachCheckoutSessionId,
  releaseListingReservation,
  reserveListingForCheckout,
} from '@/lib/db-store';
import { getAppUrl, getReservationMinutes, hasStripeConfig } from '@/lib/env';
import { checkRateLimit } from '@/lib/rate-limit';
import { isValidUuid, safeErrorMessage, verifySameOrigin } from '@/lib/security';
import { getStripeClient } from '@/lib/stripe';
import { checkoutSchema } from '@/lib/validators';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const originErr = verifySameOrigin(req);
  if (originErr) return originErr;

  const rateErr = checkRateLimit(req, 'checkout', 12, 60_000);
  if (rateErr) return rateErr;

  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Please sign in to buy this item.' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  // Strictly accept listingId ONLY — never trust any price, currency, or buyerId from the browser.
  const parsed = checkoutSchema.safeParse(body);
  if (!parsed.success || !isValidUuid(parsed.data.listingId)) {
    return NextResponse.json({ error: 'A valid listingId is required.' }, { status: 400 });
  }

  if (!hasStripeConfig()) {
    return NextResponse.json(
      {
        error:
          'Stripe Checkout is not configured yet. Add STRIPE_SECRET_KEY (test mode) and STRIPE_WEBHOOK_SECRET to your environment.',
      },
      { status: 503 }
    );
  }

  const reservationMinutes = getReservationMinutes();

  // Step 1: Atomically lock and reserve the listing BEFORE creating the Stripe Checkout Session.
  let reservation: Awaited<ReturnType<typeof reserveListingForCheckout>>;
  try {
    reservation = await reserveListingForCheckout(
      parsed.data.listingId,
      user.id,
      reservationMinutes
    );
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, 'Could not reserve listing for checkout.') },
      { status: 500 }
    );
  }

  if (!reservation.ok) {
    const status =
      reservation.code === 'NOT_FOUND'
        ? 404
        : reservation.code === 'OWN_LISTING'
          ? 400
          : 409;
    return NextResponse.json({ error: reservation.error, code: reservation.code }, { status });
  }

  const { listing, order } = reservation;

  // Step 2: Create Stripe Checkout Session using authoritative server-side listing price & currency.
  try {
    const stripe = getStripeClient();
    const appUrl = getAppUrl(req.nextUrl.origin);
    const expiresAtSec = Math.floor(Date.now() / 1000) + reservationMinutes * 60;

    // Stripe accepts http(s) URLs only for product images (skip data URIs).
    const stripeImages =
      listing.image_url && /^https?:\/\//i.test(listing.image_url)
        ? [listing.image_url]
        : undefined;

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      expires_at: Math.max(expiresAtSec, Math.floor(Date.now() / 1000) + 30 * 60),
      client_reference_id: order.id,
      customer_email: user.email && !user.email.endsWith('.campus') ? user.email : undefined,
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: listing.currency.toLowerCase(),
            unit_amount: listing.price_minor,
            product_data: {
              name: listing.title,
              description: `Campus pickup: ${listing.pickup_location}`,
              images: stripeImages,
            },
          },
        },
      ],
      metadata: {
        order_id: order.id,
        listing_id: listing.id,
        buyer_id: user.id,
        seller_id: order.seller_id,
      },
      payment_intent_data: {
        metadata: {
          order_id: order.id,
          listing_id: listing.id,
        },
      },
      success_url: `${appUrl}/?checkout=success&order_id=${encodeURIComponent(order.id)}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${appUrl}/?checkout=cancelled&order_id=${encodeURIComponent(order.id)}`,
    });

    if (!session.url) {
      throw new Error('Stripe did not return a checkout URL.');
    }

    await attachCheckoutSessionId(order.id, session.id);

    return NextResponse.json({
      url: session.url,
      orderId: order.id,
      sessionId: session.id,
    });
  } catch (err) {
    // Step 3: Always release the unused reservation if Stripe session creation fails!
    try {
      await releaseListingReservation(listing.id, order.id, 'failed');
    } catch {
      // Log safely without credentials so expired-cleanup cron can still recover.
      console.error('Failed to release reservation after Stripe checkout error', {
        orderId: order.id,
        listingId: listing.id,
      });
    }

    return NextResponse.json(
      { error: safeErrorMessage(err, 'Could not start Stripe Checkout. Please try again.') },
      { status: 502 }
    );
  }
}
