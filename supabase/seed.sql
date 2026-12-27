-- =============================================================================
-- UniLoop — Seed Data (8 Realistic Campus Listings)
-- Safe to run multiple times (uses deterministic UUIDs + ON CONFLICT DO NOTHING).
-- Money is stored in integer minor units (INR paise: ₹600 = 60000).
-- =============================================================================

-- Demo auth users (passwords set via bcrypt/pgcrypto for local/hackathon testing).
-- Change or remove these accounts before any public deployment.
-- Demo Seller: demo-seller@uniloop.campus / UniLoopDemo123!
-- Demo Buyer:  demo-buyer@uniloop.campus  / UniLoopDemo123!
insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token
)
values
  (
    '11111111-1111-4111-8111-111111111101',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated',
    'demo-seller@uniloop.campus',
    crypt('UniLoopDemo123!', gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"name":"Priya M.","campus":"North Campus"}'::jsonb,
    now(), now(), '', '', '', ''
  ),
  (
    '11111111-1111-4111-8111-111111111102',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated',
    'demo-buyer@uniloop.campus',
    crypt('UniLoopDemo123!', gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"name":"Aarav S.","campus":"City Campus"}'::jsonb,
    now(), now(), '', '', '', ''
  )
on conflict (id) do nothing;

insert into public.profiles (id, name, campus, avatar_url)
values
  ('11111111-1111-4111-8111-111111111101', 'Priya M.', 'North Campus', null),
  ('11111111-1111-4111-8111-111111111102', 'Aarav S.', 'City Campus', null)
on conflict (id) do nothing;

-- 8 Realistic Campus Listings (minor units: INR paise)
insert into public.listings (
  id, seller_id, title, description,
  price_minor, original_price_minor, currency,
  category, condition, image_url,
  pickup_location, campus, status, created_at
)
values
  (
    '22222222-2222-4222-8222-222222222201',
    '11111111-1111-4111-8111-111111111101',
    'Casio Scientific Calculator',
    'Used for one semester. All keys work, slide cover included.',
    60000, 110000, 'INR',
    'Electronics', 'Like new', '/images/calculator.jpg',
    'Library entrance', 'North Campus', 'available',
    now() - interval '1 day'
  ),
  (
    '22222222-2222-4222-8222-222222222202',
    '11111111-1111-4111-8111-111111111101',
    'Engineering Mathematics Book',
    'Some pencil notes in the margins. No torn pages.',
    25000, 65000, 'INR',
    'Books', 'Good', '/images/engineering-mathematics.jpg',
    'Academic Block A', 'City Campus', 'available',
    now() - interval '2 days'
  ),
  (
    '22222222-2222-4222-8222-222222222203',
    '11111111-1111-4111-8111-111111111101',
    'Wireless Headphones',
    'Clear sound and a battery that lasts through a study day.',
    90000, 199900, 'INR',
    'Electronics', 'Good', '/images/headphones.jpg',
    'Student Centre', 'Lakeside Campus', 'available',
    now() - interval '3 days'
  ),
  (
    '22222222-2222-4222-8222-222222222204',
    '11111111-1111-4111-8111-111111111101',
    'Study Lamp',
    'Adjustable neck with warm light. Barely used.',
    35000, 69900, 'INR',
    'Hostel', 'Like new', '/images/study-lamp.jpg',
    'Hostel B lobby', 'North Campus', 'available',
    now() - interval '4 days'
  ),
  (
    '22222222-2222-4222-8222-222222222205',
    '11111111-1111-4111-8111-111111111101',
    'Laptop Stand',
    'Foldable aluminium stand for laptops up to 15.6 inches.',
    45000, 89900, 'INR',
    'Electronics', 'Good', null,
    'Main canteen', 'City Campus', 'available',
    now() - interval '5 days'
  ),
  (
    '22222222-2222-4222-8222-222222222206',
    '11111111-1111-4111-8111-111111111101',
    'Hostel Kettle',
    '1.5 litre electric kettle, descaled and clean.',
    50000, 95000, 'INR',
    'Hostel', 'Good', '/images/kettle.jpg',
    'Hostel C gate', 'Lakeside Campus', 'available',
    now() - interval '6 days'
  ),
  (
    '22222222-2222-4222-8222-222222222207',
    '11111111-1111-4111-8111-111111111101',
    'College Backpack',
    'Roomy, with a padded laptop sleeve. Slight wear at the base.',
    70000, 150000, 'INR',
    'Clothing', 'Fair', '/images/backpack.jpg',
    'Sports complex', 'North Campus', 'available',
    now() - interval '8 days'
  ),
  (
    '22222222-2222-4222-8222-222222222208',
    '11111111-1111-4111-8111-111111111101',
    'Mechanical Keyboard',
    'Tactile switches, white backlight, original box.',
    120000, 250000, 'INR',
    'Electronics', 'Like new', null,
    'Computer lab block', 'City Campus', 'available',
    now() - interval '10 days'
  )
on conflict (id) do nothing;
