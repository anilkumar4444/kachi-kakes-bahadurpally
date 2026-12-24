-- ============================================================
-- Velvet Crumb Patisserie - Seed Data
-- Safe to run multiple times (idempotent inserts/upserts)
-- ============================================================

USE cake_shop_nye;

-- Default Settings (Row id = 1)
INSERT INTO settings (
  id, shop_name, tagline, logo_url, shop_address, shop_city, shop_state, shop_pincode,
  shop_lat, shop_lng, contact_phone, whatsapp_number, contact_email,
  target_date, preorder_open_at, preorder_close_at,
  min_order_qty, max_order_qty, online_ordering_enabled,
  home_delivery_enabled, delivery_charge, free_delivery_threshold,
  serviceable_pincodes, tax_rate_percent, currency_symbol
) VALUES (
  1,
  'Velvet Crumb Patisserie',
  'Artisanal Cakes & New Year Delights',
  NULL,
  '42 Brigade Road, Indiranagar',
  'Bengaluru',
  'Karnataka',
  '560038',
  12.9716000,
  77.5946000,
  '+91 98765 43210',
  '919876543210',
  'hello@velvetcrumb.com',
  '2026-12-31',
  '2026-12-01 00:00:00',
  '2026-12-30 23:59:59',
  1,
  10,
  1,
  1,
  120.00,
  2500.00,
  '560001,560008,560017,560025,560034,560038,560047,560071,560075,560095,560102',
  5.00,
  '₹'
) ON DUPLICATE KEY UPDATE id = id;

-- 11 Required Categories
INSERT INTO categories (name, slug, description, image_url, sort_order, is_active) VALUES
  ('New Year Special Cakes', 'new-year-special-cakes', 'Limited-edition golden countdown showstoppers crafted exclusively for December 31, 2026.', '/images/cat-nye-special.jpg', 1, 1),
  ('Birthday Cakes', 'birthday-cakes', 'Whimsical celebration tiers finished with silky buttercream and fresh florals.', '/images/cat-birthday.jpg', 2, 1),
  ('Chocolate Cakes', 'chocolate-cakes', 'Single-origin Belgian ganache layers for unapologetic chocolate lovers.', '/images/cat-chocolate.jpg', 3, 1),
  ('Black Forest Cakes', 'black-forest-cakes', 'Classic dark cocoa sponge, Chantilly cream, and macerated morello cherries.', '/images/cat-black-forest.jpg', 4, 1),
  ('White Forest Cakes', 'white-forest-cakes', 'Velvety vanilla sponge with Belgian white chocolate curls and ruby cherries.', '/images/cat-white-forest.jpg', 5, 1),
  ('Red Velvet Cakes', 'red-velvet-cakes', 'Crimson cocoa sponge layered with tangy whipped cream cheese frosting.', '/images/cat-red-velvet.jpg', 6, 1),
  ('Custom Cakes', 'custom-cakes', 'Bespoke celebration centrepieces tailored to your New Year theme and message.', '/images/cat-custom.jpg', 7, 1),
  ('Pastries', 'pastries', 'Delicate French patisserie slices glazed to perfection for effortless sharing.', '/images/cat-pastries.jpg', 8, 1),
  ('Cupcakes', 'cupcakes', 'Boxed gourmet cupcakes topped with champagne vanilla and dark cocoa swirls.', '/images/cat-cupcakes.jpg', 9, 1),
  ('Brownies', 'brownies', 'Fudgy crinkle-top chocolate brownies swirled with salted caramel and hazelnut.', '/images/cat-brownies.jpg', 10, 1),
  ('Cookies', 'cookies', 'Thick golden-baked artisanal cookies with crisp edges and molten chocolate centres.', '/images/cat-cookies.jpg', 11, 1)
ON DUPLICATE KEY UPDATE
  description = VALUES(description),
  image_url = VALUES(image_url),
  sort_order = VALUES(sort_order);

-- Customization Options (Weights, Flavours, Egg/Eggless, Cream, Decorations)
INSERT INTO customization_options (option_type, label, price_delta, price_multiplier, is_default, is_active, sort_order) VALUES
  -- Weights
  ('weight', '0.5 KG', 0.00, 1.000, 1, 1, 1),
  ('weight', '1 KG', 0.00, 1.850, 0, 1, 2),
  ('weight', '1.5 KG', 0.00, 2.700, 0, 1, 3),
  ('weight', '2 KG', 0.00, 3.500, 0, 1, 4),
  ('weight', '3 KG', 0.00, 5.100, 0, 1, 5),

  -- Flavours
  ('flavour', 'Belgian Dark Chocolate', 0.00, 1.000, 1, 1, 1),
  ('flavour', 'Madagascar Vanilla Bean', 0.00, 1.000, 0, 1, 2),
  ('flavour', 'Salted Caramel Truffle', 120.00, 1.000, 0, 1, 3),
  ('flavour', 'Hazelnut Praline Crunch', 180.00, 1.000, 0, 1, 4),
  ('flavour', 'Red Velvet Cream Cheese', 100.00, 1.000, 0, 1, 5),
  ('flavour', 'Strawberry Champagne', 200.00, 1.000, 0, 1, 6),
  ('flavour', 'Classic Black Forest', 80.00, 1.000, 0, 1, 7),

  -- Diet (Egg / Eggless)
  ('diet', 'Eggless', 50.00, 1.000, 1, 1, 1),
  ('diet', 'With Egg', 0.00, 1.000, 0, 1, 2),

  -- Cream Types
  ('cream', 'Whipped Chantilly Cream', 0.00, 1.000, 1, 1, 1),
  ('cream', 'Swiss Meringue Buttercream', 140.00, 1.000, 0, 1, 2),
  ('cream', 'Belgian Chocolate Ganache', 160.00, 1.000, 0, 1, 3),
  ('cream', 'Cream Cheese Frosting', 120.00, 1.000, 0, 1, 4),

  -- Decorations
  ('decoration', 'Edible 24K Gold Leaf Accents', 250.00, 1.000, 0, 1, 1),
  ('decoration', 'Macaron Crown (4 pcs)', 220.00, 1.000, 0, 1, 2),
  ('decoration', 'Sparkling Gold Drip & Pearls', 150.00, 1.000, 0, 1, 3),
  ('decoration', 'Fresh Seasonal Berries', 180.00, 1.000, 0, 1, 4),
  ('decoration', 'Acrylic "Happy New Year 2027" Topper', 120.00, 1.000, 0, 1, 5),
  ('decoration', 'Chocolate Shards & Curls', 90.00, 1.000, 0, 1, 6)
ON DUPLICATE KEY UPDATE
  price_delta = VALUES(price_delta),
  price_multiplier = VALUES(price_multiplier),
  sort_order = VALUES(sort_order);

-- Products across all 11 categories
INSERT INTO products (
  category_id, name, slug, short_description, description, base_price, image_url,
  unit_label, is_customizable, available_sizes, available_stock, availability_status, is_featured, is_active
) VALUES
  -- New Year Special Cakes
  ((SELECT id FROM categories WHERE slug = 'new-year-special-cakes'), 'Midnight Gold Truffle Cake', 'midnight-gold-truffle-cake',
   '70% Belgian chocolate truffle crowned with edible gold leaf and champagne pearls.',
   'Our signature December 31st showstopper. Rich dark cocoa sponge soaked in espresso-vanilla syrup, layered with silky 70% Belgian chocolate ganache, dark chocolate shards, and delicate 24K edible gold leaf.',
   1450.00, '/images/cat-nye-special.jpg', '0.5 KG', 1, JSON_ARRAY('0.5 KG', '1 KG', '1.5 KG', '2 KG', '3 KG'), 30, 'available', 1, 1),

  ((SELECT id FROM categories WHERE slug = 'new-year-special-cakes'), 'Starlight Champagne Velvet', 'starlight-champagne-velvet',
   'Airy vanilla bean sponge layered with non-alcoholic champagne buttercream and golden sugar dust.',
   'Designed for the countdown toast. Delicate sponge paired with sparkling elderflower-champagne mousse, golden brushed buttercream, and crisp white chocolate pearls.',
   1350.00, '/images/cat-custom.jpg', '0.5 KG', 1, JSON_ARRAY('0.5 KG', '1 KG', '1.5 KG', '2 KG'), 18, 'available', 1, 1),

  -- Birthday Cakes
  ((SELECT id FROM categories WHERE slug = 'birthday-cakes'), 'Blush Rosette Vanilla Cake', 'blush-rosette-vanilla-cake',
   'Pastel pink vanilla bean rosettes filled with berry compote and gold sprinkles.',
   'Celebrate a New Year birthday in timeless elegance. Moist Madagascar vanilla sponge layered with house-made mixed berry compote and whipped blush buttercream.',
   1100.00, '/images/cat-birthday.jpg', '0.5 KG', 1, JSON_ARRAY('0.5 KG', '1 KG', '1.5 KG', '2 KG'), 25, 'available', 1, 1),

  -- Chocolate Cakes
  ((SELECT id FROM categories WHERE slug = 'chocolate-cakes'), 'Belgian Mirror Glaze Cake', 'belgian-mirror-glaze-cake',
   'Velvety dark chocolate sponge sealed in a glossy cocoa mirror glaze.',
   'Decadent three-layer chocolate sponge folded with roasted cocoa nibs, dark chocolate fudge ganache, and finished with an ultra-glossy mirror drip and gold dust.',
   1200.00, '/images/cat-chocolate.jpg', '0.5 KG', 1, JSON_ARRAY('0.5 KG', '1 KG', '1.5 KG', '2 KG'), 22, 'available', 1, 1),

  ((SELECT id FROM categories WHERE slug = 'chocolate-cakes'), 'Hazelnut Ferrero Praline', 'hazelnut-ferrero-praline',
   'Roasted Piedmont hazelnut crunch layered with silky milk chocolate ganache.',
   'A crisp feuilletine praline base beneath fluffy cocoa sponge and generous folds of hazelnut cream, finished with toasted hazelnuts and gold leaf.',
   1380.00, '/images/cat-chocolate.jpg', '0.5 KG', 1, JSON_ARRAY('0.5 KG', '1 KG', '1.5 KG', '2 KG'), 6, 'low_stock', 0, 1),

  -- Black Forest Cakes
  ((SELECT id FROM categories WHERE slug = 'black-forest-cakes'), 'Royal Morello Black Forest', 'royal-morello-black-forest',
   'Classic dark chocolate gateau with Chantilly cream and glossy morello cherries.',
   'Our elevated take on the beloved classic: feather-light Dutch-process chocolate sponge, slow-simmered morello cherry compote, lightly sweetened Chantilly cream, and hand-shaved dark chocolate bark.',
   950.00, '/images/cat-black-forest.jpg', '0.5 KG', 1, JSON_ARRAY('0.5 KG', '1 KG', '1.5 KG', '2 KG'), 28, 'available', 1, 1),

  -- White Forest Cakes
  ((SELECT id FROM categories WHERE slug = 'white-forest-cakes'), 'Ivory Pearl White Forest', 'ivory-pearl-white-forest',
   'Fluffy vanilla sponge enveloped in white chocolate curls and ruby cherries.',
   'Delicate ivory sponge layered with tart cherry filling, cloud-like whipped cream, hand-carved Belgian white chocolate curls, and a whisper of edible gold.',
   980.00, '/images/cat-white-forest.jpg', '0.5 KG', 1, JSON_ARRAY('0.5 KG', '1 KG', '1.5 KG', '2 KG'), 20, 'available', 0, 1),

  -- Red Velvet Cakes
  ((SELECT id FROM categories WHERE slug = 'red-velvet-cakes'), 'Crimson Silk Red Velvet', 'crimson-silk-red-velvet',
   'Tender buttermilk cocoa sponge topped with whipped cream cheese frosting and rose petals.',
   'Balanced with subtle cocoa notes and silky tangy cream cheese frosting, finished with fine crimson velvet crumbs and pastel rose petals.',
   1180.00, '/images/cat-red-velvet.jpg', '0.5 KG', 1, JSON_ARRAY('0.5 KG', '1 KG', '1.5 KG', '2 KG'), 24, 'available', 1, 1),

  -- Custom Cakes
  ((SELECT id FROM categories WHERE slug = 'custom-cakes'), 'Bespoke Two-Tier Celebration Cake', 'bespoke-two-tier-celebration-cake',
   'Handcrafted custom cake styled in blush, ivory, and brushed champagne gold.',
   'Work with our pastry chefs to personalize colours, flavours, inscription, and decorative toppers for your grand New Year''s Eve gathering.',
   2850.00, '/images/cat-custom.jpg', '1.5 KG', 1, JSON_ARRAY('1.5 KG', '2 KG', '3 KG'), 10, 'available', 1, 1),

  -- Pastries
  ((SELECT id FROM categories WHERE slug = 'pastries'), 'Patisserie Tasting Box (4 Slices)', 'patisserie-tasting-box',
   'Assorted opera cake, strawberry mousse, hazelnut praline, and chocolate éclair.',
   'A curated box of four boutique French pastries ideal for intimate countdown parties or midnight dessert platters.',
   720.00, '/images/cat-pastries.jpg', 'Box of 4', 0, JSON_ARRAY('Box of 4'), 35, 'available', 1, 1),

  -- Cupcakes
  ((SELECT id FROM categories WHERE slug = 'cupcakes'), 'NYE Gold Swirl Cupcakes (Box of 6)', 'nye-gold-swirl-cupcakes',
   'Assorted vanilla, chocolate truffle, and raspberry buttercream cupcakes with gold pearls.',
   'Six bakery-fresh gourmet cupcakes nestled in a ribboned keepsake box. Topped with tall buttercream rosettes and edible golden pearls.',
   640.00, '/images/cat-cupcakes.jpg', 'Box of 6', 0, JSON_ARRAY('Box of 6', 'Box of 12'), 40, 'available', 1, 1),

  -- Brownies
  ((SELECT id FROM categories WHERE slug = 'brownies'), 'Salted Caramel Fudge Brownies (Box of 6)', 'salted-caramel-fudge-brownies',
   'Crinkle-top dark chocolate brownies drizzled with salted caramel and hazelnut praline.',
   'Baked fresh on December 31st for a glossy crackled crust and molten fudgy centre, kissed with flaky Maldon sea salt.',
   580.00, '/images/cat-brownies.jpg', 'Box of 6', 0, JSON_ARRAY('Box of 6'), 45, 'available', 0, 1),

  -- Cookies
  ((SELECT id FROM categories WHERE slug = 'cookies'), 'Artisanal Stuffed Cookie Box (Box of 6)', 'artisanal-stuffed-cookie-box',
   'Double dark chocolate, white chocolate raspberry, and brown butter pecan cookies.',
   'Thick, chunky bakery-style cookies with caramelized edges and soft, gooey centres. Warm slightly before serving at midnight.',
   520.00, '/images/cat-cookies.jpg', 'Box of 6', 0, JSON_ARRAY('Box of 6'), 50, 'available', 0, 1)
ON DUPLICATE KEY UPDATE
  short_description = VALUES(short_description),
  description = VALUES(description),
  base_price = VALUES(base_price),
  image_url = VALUES(image_url),
  is_featured = VALUES(is_featured);

-- Pickup Time Slots for December 31, 2026
INSERT INTO pickup_slots (slot_date, start_time, end_time, label, max_orders, booked_orders, is_active)
SELECT * FROM (
  SELECT '2026-12-31' AS slot_date, '10:00:00' AS start_time, '12:00:00' AS end_time, '10:00 AM – 12:00 PM' AS label, 15 AS max_orders, 0 AS booked_orders, 1 AS is_active
  UNION ALL SELECT '2026-12-31', '12:00:00', '14:00:00', '12:00 PM – 02:00 PM', 18, 0, 1
  UNION ALL SELECT '2026-12-31', '14:00:00', '16:00:00', '02:00 PM – 04:00 PM', 20, 0, 1
  UNION ALL SELECT '2026-12-31', '16:00:00', '18:00:00', '04:00 PM – 06:00 PM', 25, 0, 1
  UNION ALL SELECT '2026-12-31', '18:00:00', '20:00:00', '06:00 PM – 08:00 PM', 25, 0, 1
  UNION ALL SELECT '2026-12-31', '20:00:00', '22:00:00', '08:00 PM – 10:00 PM', 15, 0, 1
) AS seed_slots
WHERE NOT EXISTS (SELECT 1 FROM pickup_slots WHERE slot_date = '2026-12-31' LIMIT 1);
