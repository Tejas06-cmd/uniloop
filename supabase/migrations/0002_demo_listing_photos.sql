-- Attach supplied photos to existing demo listings without replacing custom images.
update public.listings as l
set image_url = v.image_url
from (values
  ('22222222-2222-4222-8222-222222222201'::uuid, '/images/calculator.jpg'),
  ('22222222-2222-4222-8222-222222222202'::uuid, '/images/engineering-mathematics.jpg'),
  ('22222222-2222-4222-8222-222222222203'::uuid, '/images/headphones.jpg'),
  ('22222222-2222-4222-8222-222222222204'::uuid, '/images/study-lamp.jpg'),
  ('22222222-2222-4222-8222-222222222206'::uuid, '/images/kettle.jpg'),
  ('22222222-2222-4222-8222-222222222207'::uuid, '/images/backpack.jpg')
) as v(id, image_url)
where l.id = v.id and l.image_url is null;
