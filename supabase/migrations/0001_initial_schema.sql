-- =============================================================================
-- UniLoop — Initial Supabase PostgreSQL Migration
-- Tagline: Campus deals. Second chances.
-- =============================================================================

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. PROFILES
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) >= 1 and char_length(name) <= 100),
  campus text not null default 'North Campus'
    check (campus in ('North Campus', 'City Campus', 'Lakeside Campus')),
  avatar_url text check (
    avatar_url is null
    or avatar_url ~* '^https?://'
    or avatar_url ~ '^/images/'
  ),
  created_at timestamptz not null default now()
);

create index if not exists idx_profiles_campus on public.profiles (campus);

-- Automatically create a profile row when a new auth user signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, name, campus, avatar_url)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'name'), ''), split_part(new.email, '@', 1), 'Student'),
    case
      when (new.raw_user_meta_data ->> 'campus') in ('North Campus', 'City Campus', 'Lakeside Campus')
        then new.raw_user_meta_data ->> 'campus'
      else 'North Campus'
    end,
    nullif(trim(new.raw_user_meta_data ->> 'avatar_url'), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- 2. LISTINGS
-- Money is stored in integer minor units (e.g., ₹600.00 = 60000 paise).
-- -----------------------------------------------------------------------------
create table if not exists public.listings (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(trim(title)) >= 2 and char_length(title) <= 120),
  description text not null check (char_length(trim(description)) >= 5 and char_length(description) <= 2000),
  price_minor integer not null check (price_minor > 0),
  original_price_minor integer check (original_price_minor is null or original_price_minor > 0),
  currency text not null default 'INR' check (currency ~ '^[A-Z]{3}$'),
  category text not null check (category in ('Books', 'Electronics', 'Hostel', 'Clothing', 'Other')),
  condition text not null check (condition in ('Like new', 'Good', 'Fair')),
  image_url text check (
    image_url is null
    or image_url ~* '^https?://'
    or image_url ~ '^/images/'
    or image_url ~ '^data:image/(jpeg|png|webp);base64,'
  ),
  pickup_location text not null check (char_length(trim(pickup_location)) >= 2 and char_length(pickup_location) <= 120),
  campus text not null default 'North Campus'
    check (campus in ('North Campus', 'City Campus', 'Lakeside Campus')),
  status text not null default 'available'
    check (status in ('available', 'reserved', 'sold')),
  reserved_by uuid references public.profiles(id) on delete set null,
  reserved_until timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_listings_status_created on public.listings (status, created_at desc);
create index if not exists idx_listings_category on public.listings (category);
create index if not exists idx_listings_campus on public.listings (campus);
create index if not exists idx_listings_seller_id on public.listings (seller_id);
create index if not exists idx_listings_price_minor on public.listings (price_minor);
create index if not exists idx_listings_reserved_until on public.listings (status, reserved_until)
  where status = 'reserved';
create index if not exists idx_listings_search on public.listings
  using gin (to_tsvector('english', coalesce(title, '') || ' ' || coalesce(description, '')));

-- -----------------------------------------------------------------------------
-- 3. ORDERS
-- One active/paid order per listing is enforced via partial unique index.
-- -----------------------------------------------------------------------------
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete restrict,
  buyer_id uuid not null references public.profiles(id) on delete restrict,
  seller_id uuid not null references public.profiles(id) on delete restrict,
  amount_minor integer not null check (amount_minor > 0),
  currency text not null default 'INR' check (currency ~ '^[A-Z]{3}$'),
  stripe_checkout_session_id text unique,
  stripe_payment_intent_id text unique,
  payment_status text not null default 'pending'
    check (payment_status in ('pending', 'paid', 'failed', 'expired', 'refunded')),
  pickup_status text not null default 'pending'
    check (pickup_status in ('pending', 'scheduled', 'collected')),
  pickup_location text not null check (char_length(trim(pickup_location)) >= 2 and char_length(pickup_location) <= 120),
  pickup_time timestamptz,
  created_at timestamptz not null default now(),
  constraint chk_buyer_not_seller check (buyer_id <> seller_id)
);

create index if not exists idx_orders_buyer_id on public.orders (buyer_id, created_at desc);
create index if not exists idx_orders_seller_id on public.orders (seller_id, created_at desc);
create index if not exists idx_orders_listing_id on public.orders (listing_id);
create index if not exists idx_orders_payment_status on public.orders (payment_status, created_at desc);

-- Prevent duplicate paid orders for the same listing.
create unique index if not exists uq_orders_paid_listing
  on public.orders (listing_id)
  where payment_status = 'paid';

-- -----------------------------------------------------------------------------
-- 4. WISHLIST
-- -----------------------------------------------------------------------------
create table if not exists public.wishlist (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  listing_id uuid not null references public.listings(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint uq_wishlist_user_listing unique (user_id, listing_id)
);

create index if not exists idx_wishlist_user_id on public.wishlist (user_id, created_at desc);
create index if not exists idx_wishlist_listing_id on public.wishlist (listing_id);

-- -----------------------------------------------------------------------------
-- 5. STRIPE WEBHOOK EVENT LEDGER (IDEMPOTENCY)
-- -----------------------------------------------------------------------------
create table if not exists public.stripe_webhook_events (
  event_id text primary key,
  event_type text not null,
  status text not null default 'processed' check (status in ('processed', 'ignored')),
  payload_summary jsonb,
  processed_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 6. NOTIFICATIONS & SUPPORT MESSAGES
-- -----------------------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  text text not null check (char_length(trim(text)) >= 1 and char_length(text) <= 500),
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_user_id on public.notifications (user_id, created_at desc);

create table if not exists public.support_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  topic text not null check (char_length(trim(topic)) >= 1 and char_length(topic) <= 80),
  message text not null check (char_length(trim(message)) >= 5 and char_length(message) <= 2000),
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 7. ATOMIC RPC FUNCTIONS (SERVICE ROLE ONLY)
-- -----------------------------------------------------------------------------

-- Release any expired reservations (safe to call before browsing or checkout).
create or replace function public.cleanup_expired_reservations()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  released_count integer := 0;
begin
  update public.orders o
  set payment_status = 'expired'
  from public.listings l
  where o.listing_id = l.id
    and o.payment_status = 'pending'
    and l.status = 'reserved'
    and l.reserved_until is not null
    and l.reserved_until < now();

  with released as (
    update public.listings
    set status = 'available',
        reserved_by = null,
        reserved_until = null
    where status = 'reserved'
      and reserved_until is not null
      and reserved_until < now()
    returning id
  )
  select count(*) into released_count from released;

  return released_count;
end;
$$;

-- Atomically reserve a listing and create a pending order before calling Stripe.
create or replace function public.reserve_listing_for_checkout(
  p_listing_id uuid,
  p_buyer_id uuid,
  p_reservation_minutes integer default 30
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_listing public.listings%rowtype;
  v_order public.orders%rowtype;
begin
  if p_reservation_minutes < 5 or p_reservation_minutes > 120 then
    p_reservation_minutes := 30;
  end if;

  -- Lock the listing row to eliminate race conditions / double purchases.
  select * into v_listing
  from public.listings
  where id = p_listing_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'code', 'NOT_FOUND', 'error', 'Listing not found.');
  end if;

  if v_listing.seller_id = p_buyer_id then
    return jsonb_build_object('ok', false, 'code', 'OWN_LISTING', 'error', 'You cannot purchase your own listing.');
  end if;

  -- Release an expired reservation in-place if present.
  if v_listing.status = 'reserved' and v_listing.reserved_until is not null and v_listing.reserved_until < now() then
    update public.orders
    set payment_status = 'expired'
    where listing_id = v_listing.id and payment_status = 'pending';

    update public.listings
    set status = 'available', reserved_by = null, reserved_until = null
    where id = v_listing.id
    returning * into v_listing;
  end if;

  if v_listing.status = 'sold' then
    return jsonb_build_object('ok', false, 'code', 'SOLD', 'error', 'This item has already been sold.');
  end if;

  if v_listing.status = 'reserved' then
    return jsonb_build_object('ok', false, 'code', 'RESERVED', 'error', 'This item is currently reserved in another checkout. Please try again shortly.');
  end if;

  update public.listings
  set status = 'reserved',
      reserved_by = p_buyer_id,
      reserved_until = now() + make_interval(mins => p_reservation_minutes)
  where id = v_listing.id
  returning * into v_listing;

  insert into public.orders (
    listing_id, buyer_id, seller_id, amount_minor, currency,
    payment_status, pickup_status, pickup_location
  )
  values (
    v_listing.id, p_buyer_id, v_listing.seller_id, v_listing.price_minor, v_listing.currency,
    'pending', 'pending', v_listing.pickup_location
  )
  returning * into v_order;

  return jsonb_build_object(
    'ok', true,
    'listing', to_jsonb(v_listing),
    'order', to_jsonb(v_order)
  );
end;
$$;

-- Atomically release a reservation on checkout failure, cancel, async fail, or expiry.
-- Never downgrades an already paid order or sold listing.
create or replace function public.release_listing_reservation(
  p_listing_id uuid,
  p_order_id uuid,
  p_new_order_status text default 'expired'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_listing public.listings%rowtype;
begin
  if p_new_order_status not in ('failed', 'expired') then
    raise exception 'Invalid release status: %', p_new_order_status;
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'ORDER_NOT_FOUND');
  end if;

  if v_order.payment_status = 'paid' then
    return jsonb_build_object('ok', true, 'skipped', true, 'reason', 'already_paid');
  end if;

  update public.orders
  set payment_status = p_new_order_status
  where id = v_order.id and payment_status = 'pending'
  returning * into v_order;

  select * into v_listing from public.listings where id = p_listing_id for update;
  if found and v_listing.status = 'reserved' and v_listing.reserved_by = v_order.buyer_id then
    update public.listings
    set status = 'available',
        reserved_by = null,
        reserved_until = null
    where id = v_listing.id;
  end if;

  return jsonb_build_object('ok', true, 'released', true);
end;
$$;

-- Atomically confirm payment from verified Stripe webhook (idempotent & out-of-order safe).
create or replace function public.confirm_order_payment(
  p_order_id uuid,
  p_listing_id uuid,
  p_session_id text,
  p_payment_intent_id text,
  p_amount_minor integer,
  p_currency text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_listing public.listings%rowtype;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'ORDER_NOT_FOUND', 'error', 'Order not found.');
  end if;

  -- Idempotent exit if already confirmed paid.
  if v_order.payment_status = 'paid' then
    return jsonb_build_object('ok', true, 'already_paid', true, 'order', to_jsonb(v_order));
  end if;

  -- Reject tampered or mismatched totals/currency.
  if p_amount_minor is not null and v_order.amount_minor <> p_amount_minor then
    return jsonb_build_object('ok', false, 'code', 'AMOUNT_MISMATCH', 'error', 'Payment amount does not match order.');
  end if;
  if p_currency is not null and upper(v_order.currency) <> upper(p_currency) then
    return jsonb_build_object('ok', false, 'code', 'CURRENCY_MISMATCH', 'error', 'Payment currency does not match order.');
  end if;

  select * into v_listing from public.listings where id = p_listing_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'LISTING_NOT_FOUND', 'error', 'Listing not found.');
  end if;

  if v_listing.status = 'sold' then
    return jsonb_build_object('ok', false, 'code', 'DUPLICATE_PURCHASE', 'error', 'Listing already sold to another order.');
  end if;

  update public.orders
  set payment_status = 'paid',
      stripe_checkout_session_id = coalesce(stripe_checkout_session_id, p_session_id),
      stripe_payment_intent_id = coalesce(p_payment_intent_id, stripe_payment_intent_id)
  where id = v_order.id
  returning * into v_order;

  update public.listings
  set status = 'sold',
      reserved_by = v_order.buyer_id,
      reserved_until = null
  where id = v_listing.id;

  -- Notify buyer and seller.
  insert into public.notifications (user_id, text)
  values
    (v_order.buyer_id, 'Payment confirmed for ' || v_listing.title || '! Schedule your campus pickup.'),
    (v_order.seller_id, 'Item sold: ' || v_listing.title || '. Coordinate pickup with the buyer.');

  return jsonb_build_object('ok', true, 'already_paid', false, 'order', to_jsonb(v_order));
end;
$$;

-- Restrict RPC execution strictly to service_role.
revoke all on function public.cleanup_expired_reservations() from public, anon, authenticated;
revoke all on function public.reserve_listing_for_checkout(uuid, uuid, integer) from public, anon, authenticated;
revoke all on function public.release_listing_reservation(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.confirm_order_payment(uuid, uuid, text, text, integer, text) from public, anon, authenticated;
grant execute on function public.cleanup_expired_reservations() to service_role;
grant execute on function public.reserve_listing_for_checkout(uuid, uuid, integer) to service_role;
grant execute on function public.release_listing_reservation(uuid, uuid, text) to service_role;
grant execute on function public.confirm_order_payment(uuid, uuid, text, text, integer, text) to service_role;

-- -----------------------------------------------------------------------------
-- 8. ROW LEVEL SECURITY (RLS)
-- -----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.listings enable row level security;
alter table public.orders enable row level security;
alter table public.wishlist enable row level security;
alter table public.stripe_webhook_events enable row level security;
alter table public.notifications enable row level security;
alter table public.support_messages enable row level security;

-- PROFILES
drop policy if exists "profiles_public_read" on public.profiles;
create policy "profiles_public_read" on public.profiles
  for select using (true);

drop policy if exists "profiles_self_insert" on public.profiles;
create policy "profiles_self_insert" on public.profiles
  for insert with check (auth.uid() = id);

drop policy if exists "profiles_self_update" on public.profiles;
create policy "profiles_self_update" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

-- LISTINGS
drop policy if exists "listings_read_public_or_participant" on public.listings;
create policy "listings_read_public_or_participant" on public.listings
  for select using (
    status = 'available'
    or seller_id = auth.uid()
    or reserved_by = auth.uid()
    or exists (
      select 1 from public.orders o
      where o.listing_id = listings.id
        and (o.buyer_id = auth.uid() or o.seller_id = auth.uid())
    )
  );

drop policy if exists "listings_owner_insert" on public.listings;
create policy "listings_owner_insert" on public.listings
  for insert with check (
    auth.uid() = seller_id
    and status = 'available'
  );

drop policy if exists "listings_owner_update_available" on public.listings;
create policy "listings_owner_update_available" on public.listings
  for update using (
    auth.uid() = seller_id
    and status = 'available'
  ) with check (
    auth.uid() = seller_id
    and status = 'available'
  );

drop policy if exists "listings_owner_delete_available" on public.listings;
create policy "listings_owner_delete_available" on public.listings
  for delete using (
    auth.uid() = seller_id
    and status = 'available'
  );

-- ORDERS (read-only for participants; mutations go through service role APIs)
drop policy if exists "orders_participant_read" on public.orders;
create policy "orders_participant_read" on public.orders
  for select using (
    auth.uid() = buyer_id or auth.uid() = seller_id
  );

-- WISHLIST (private per user)
drop policy if exists "wishlist_owner_all" on public.wishlist;
create policy "wishlist_owner_all" on public.wishlist
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- NOTIFICATIONS (private per user)
drop policy if exists "notifications_owner_read" on public.notifications;
create policy "notifications_owner_read" on public.notifications
  for select using (auth.uid() = user_id);

drop policy if exists "notifications_owner_update" on public.notifications;
create policy "notifications_owner_update" on public.notifications
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- SUPPORT MESSAGES (anyone may submit; only service role reads)
drop policy if exists "support_insert_any" on public.support_messages;
create policy "support_insert_any" on public.support_messages
  for insert with check (user_id is null or auth.uid() = user_id);

-- STRIPE WEBHOOK EVENTS: intentionally NO policies (service role only).
