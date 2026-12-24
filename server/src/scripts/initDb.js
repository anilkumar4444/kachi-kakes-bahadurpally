const bcrypt = require('bcryptjs');
const { connectDb, mongoose } = require('../config/db');
const { env } = require('../config/env');
const {
  nextId, Admin, Settings, Category, Product,
  CustomizationOption, Branch, PickupSlot
} = require('../models');

const SEED_CATEGORIES = [
  { name: 'New Year Special Cakes', slug: 'new-year-special-cakes', description: 'Limited-edition golden countdown showstoppers crafted exclusively for December 31, 2026.', image_url: '/images/cat-nye-special.jpg', sort_order: 1 },
  { name: 'Birthday Cakes', slug: 'birthday-cakes', description: 'Whimsical celebration tiers finished with silky buttercream and fresh florals.', image_url: '/images/cat-birthday.jpg', sort_order: 2 },
  { name: 'Chocolate Cakes', slug: 'chocolate-cakes', description: 'Single-origin Belgian ganache layers for unapologetic chocolate lovers.', image_url: '/images/cat-chocolate.jpg', sort_order: 3 },
  { name: 'Black Forest Cakes', slug: 'black-forest-cakes', description: 'Classic dark cocoa sponge, Chantilly cream, and macerated morello cherries.', image_url: '/images/cat-black-forest.jpg', sort_order: 4 },
  { name: 'White Forest Cakes', slug: 'white-forest-cakes', description: 'Velvety vanilla sponge with Belgian white chocolate curls and ruby cherries.', image_url: '/images/cat-white-forest.jpg', sort_order: 5 },
  { name: 'Red Velvet Cakes', slug: 'red-velvet-cakes', description: 'Crimson cocoa sponge layered with tangy whipped cream cheese frosting.', image_url: '/images/cat-red-velvet.jpg', sort_order: 6 },
  { name: 'Custom Cakes', slug: 'custom-cakes', description: 'Bespoke celebration centrepieces tailored to your New Year theme and message.', image_url: '/images/cat-custom.jpg', sort_order: 7 },
  { name: 'Pastries', slug: 'pastries', description: 'Delicate French patisserie slices glazed to perfection for effortless sharing.', image_url: '/images/cat-pastries.jpg', sort_order: 8 },
  { name: 'Cupcakes', slug: 'cupcakes', description: 'Boxed gourmet cupcakes topped with champagne vanilla and dark cocoa swirls.', image_url: '/images/cat-cupcakes.jpg', sort_order: 9 },
  { name: 'Brownies', slug: 'brownies', description: 'Fudgy crinkle-top chocolate brownies swirled with salted caramel and hazelnut.', image_url: '/images/cat-brownies.jpg', sort_order: 10 },
  { name: 'Cookies', slug: 'cookies', description: 'Thick golden-baked artisanal cookies with crisp edges and molten chocolate centres.', image_url: '/images/cat-cookies.jpg', sort_order: 11 }
];

const SEED_OPTIONS = [
  ['weight', '0.5 KG', 0, 1.0, true, 1],
  ['weight', '1 KG', 0, 1.85, false, 2],
  ['weight', '1.5 KG', 0, 2.7, false, 3],
  ['weight', '2 KG', 0, 3.5, false, 4],
  ['weight', '3 KG', 0, 5.1, false, 5],

  ['flavour', 'Belgian Dark Chocolate', 0, 1.0, true, 1],
  ['flavour', 'Madagascar Vanilla Bean', 0, 1.0, false, 2],
  ['flavour', 'Salted Caramel Truffle', 120, 1.0, false, 3],
  ['flavour', 'Hazelnut Praline Crunch', 180, 1.0, false, 4],
  ['flavour', 'Red Velvet Cream Cheese', 100, 1.0, false, 5],
  ['flavour', 'Strawberry Champagne', 200, 1.0, false, 6],
  ['flavour', 'Classic Black Forest', 80, 1.0, false, 7],

  ['diet', 'Eggless', 50, 1.0, true, 1],
  ['diet', 'With Egg', 0, 1.0, false, 2],

  ['cream', 'Whipped Chantilly Cream', 0, 1.0, true, 1],
  ['cream', 'Swiss Meringue Buttercream', 140, 1.0, false, 2],
  ['cream', 'Belgian Chocolate Ganache', 160, 1.0, false, 3],
  ['cream', 'Cream Cheese Frosting', 120, 1.0, false, 4],

  ['decoration', 'Edible 24K Gold Leaf Accents', 250, 1.0, false, 1],
  ['decoration', 'Macaron Crown (4 pcs)', 220, 1.0, false, 2],
  ['decoration', 'Sparkling Gold Drip & Pearls', 150, 1.0, false, 3],
  ['decoration', 'Fresh Seasonal Berries', 180, 1.0, false, 4],
  ['decoration', 'Acrylic "Happy New Year 2027" Topper', 120, 1.0, false, 5],
  ['decoration', 'Chocolate Shards & Curls', 90, 1.0, false, 6]
];

const SEED_PRODUCTS = [
  ['new-year-special-cakes', 'Midnight Gold Truffle Cake', 'midnight-gold-truffle-cake', '70% Belgian chocolate truffle crowned with edible gold leaf and champagne pearls.', 'Our signature December 31st showstopper layered with silky 70% Belgian chocolate ganache and edible gold leaf.', 1450, '/images/cat-nye-special.jpg', '0.5 KG', true, ['0.5 KG', '1 KG', '1.5 KG', '2 KG', '3 KG'], 30, 'available', true],
  ['new-year-special-cakes', 'Starlight Champagne Velvet', 'starlight-champagne-velvet', 'Airy vanilla bean sponge layered with non-alcoholic champagne buttercream and golden sugar dust.', 'Designed for the countdown toast with delicate elderflower-champagne mousse and golden pearls.', 1350, '/images/cat-custom.jpg', '0.5 KG', true, ['0.5 KG', '1 KG', '1.5 KG', '2 KG'], 18, 'available', true],
  ['birthday-cakes', 'Blush Rosette Vanilla Cake', 'blush-rosette-vanilla-cake', 'Pastel pink vanilla bean rosettes filled with berry compote and gold sprinkles.', 'Moist Madagascar vanilla sponge layered with house-made mixed berry compote and whipped blush buttercream.', 1100, '/images/cat-birthday.jpg', '0.5 KG', true, ['0.5 KG', '1 KG', '1.5 KG', '2 KG'], 25, 'available', true],
  ['chocolate-cakes', 'Belgian Mirror Glaze Cake', 'belgian-mirror-glaze-cake', 'Velvety dark chocolate sponge sealed in a glossy cocoa mirror glaze.', 'Three-layer chocolate sponge folded with roasted cocoa nibs and dark chocolate fudge ganache.', 1200, '/images/cat-chocolate.jpg', '0.5 KG', true, ['0.5 KG', '1 KG', '1.5 KG', '2 KG'], 22, 'available', true],
  ['chocolate-cakes', 'Hazelnut Ferrero Praline', 'hazelnut-ferrero-praline', 'Roasted Piedmont hazelnut crunch layered with silky milk chocolate ganache.', 'Crisp feuilletine praline base beneath fluffy cocoa sponge and generous folds of hazelnut cream.', 1380, '/images/cat-chocolate.jpg', '0.5 KG', true, ['0.5 KG', '1 KG', '1.5 KG', '2 KG'], 6, 'low_stock', false],
  ['black-forest-cakes', 'Royal Morello Black Forest', 'royal-morello-black-forest', 'Classic dark chocolate gateau with Chantilly cream and glossy morello cherries.', 'Feather-light Dutch-process chocolate sponge, slow-simmered morello cherry compote, and dark chocolate bark.', 950, '/images/cat-black-forest.jpg', '0.5 KG', true, ['0.5 KG', '1 KG', '1.5 KG', '2 KG'], 28, 'available', false],
  ['white-forest-cakes', 'Ivory Pearl White Forest', 'ivory-pearl-white-forest', 'Fluffy vanilla sponge enveloped in white chocolate curls and ruby cherries.', 'Delicate ivory sponge layered with tart cherry filling and hand-carved Belgian white chocolate curls.', 980, '/images/cat-white-forest.jpg', '0.5 KG', true, ['0.5 KG', '1 KG', '1.5 KG', '2 KG'], 20, 'available', false],
  ['red-velvet-cakes', 'Crimson Silk Red Velvet', 'crimson-silk-red-velvet', 'Tender buttermilk cocoa sponge topped with whipped cream cheese frosting and rose petals.', 'Balanced cocoa notes with silky tangy cream cheese frosting and pastel rose petals.', 1180, '/images/cat-red-velvet.jpg', '0.5 KG', true, ['0.5 KG', '1 KG', '1.5 KG', '2 KG'], 24, 'available', true],
  ['custom-cakes', 'Bespoke Two-Tier Celebration Cake', 'bespoke-two-tier-celebration-cake', 'Handcrafted custom cake styled in blush, ivory, and brushed champagne gold.', 'Personalized colours, flavours, inscription, and decorative toppers for your New Year gathering.', 2850, '/images/cat-custom.jpg', '1.5 KG', true, ['1.5 KG', '2 KG', '3 KG'], 10, 'available', true],
  ['pastries', 'Patisserie Tasting Box (4 Slices)', 'patisserie-tasting-box', 'Assorted opera cake, strawberry mousse, hazelnut praline, and chocolate éclair.', 'A curated box of four boutique French pastries ideal for intimate countdown parties.', 720, '/images/cat-pastries.jpg', 'Box of 4', false, ['Box of 4'], 35, 'available', true],
  ['cupcakes', 'NYE Gold Swirl Cupcakes (Box of 6)', 'nye-gold-swirl-cupcakes', 'Assorted vanilla, chocolate truffle, and raspberry buttercream cupcakes with gold pearls.', 'Six bakery-fresh gourmet cupcakes nestled in a ribboned keepsake box.', 640, '/images/cat-cupcakes.jpg', 'Box of 6', false, ['Box of 6', 'Box of 12'], 40, 'available', true],
  ['brownies', 'Salted Caramel Fudge Brownies (Box of 6)', 'salted-caramel-fudge-brownies', 'Crinkle-top dark chocolate brownies drizzled with salted caramel and hazelnut praline.', 'Baked fresh on December 31st with a glossy crackled crust and molten fudgy centre.', 580, '/images/cat-brownies.jpg', 'Box of 6', false, ['Box of 6'], 45, 'available', false],
  ['cookies', 'Artisanal Stuffed Cookie Box (Box of 6)', 'artisanal-stuffed-cookie-box', 'Double dark chocolate, white chocolate raspberry, and brown butter pecan cookies.', 'Thick bakery-style cookies with caramelized edges and soft, gooey centres.', 520, '/images/cat-cookies.jpg', 'Box of 6', false, ['Box of 6'], 50, 'available', false]
];

const SEED_SLOTS = [
  ['10:00:00', '12:00:00', '10:00 AM – 12:00 PM', 15],
  ['12:00:00', '14:00:00', '12:00 PM – 02:00 PM', 18],
  ['14:00:00', '16:00:00', '02:00 PM – 04:00 PM', 20],
  ['16:00:00', '18:00:00', '04:00 PM – 06:00 PM', 25],
  ['18:00:00', '20:00:00', '06:00 PM – 08:00 PM', 25],
  ['20:00:00', '22:00:00', '08:00 PM – 10:00 PM', 15]
];

async function initDb() {
  console.log('Connecting to MongoDB...');
  await connectDb();

  // 1. Settings singleton
  const existingSettings = await Settings.findOne({ id: 1 });
  if (!existingSettings) {
    await Settings.create({ id: 1 });
    console.log('Created default shop settings');
  }

  // 2. Categories
  const categoryIdBySlug = new Map();
  for (const cat of SEED_CATEGORIES) {
    let doc = await Category.findOne({ slug: cat.slug });
    if (!doc) {
      doc = await Category.create({ id: await nextId('categories'), ...cat, is_active: true });
    }
    categoryIdBySlug.set(cat.slug, doc.id);
  }
  console.log(`Ensured ${SEED_CATEGORIES.length} categories`);

  // 3. Customization Options
  for (const [option_type, label, price_delta, price_multiplier, is_default, sort_order] of SEED_OPTIONS) {
    const exists = await CustomizationOption.findOne({ option_type, label });
    if (!exists) {
      await CustomizationOption.create({
        id: await nextId('customization_options'),
        option_type,
        label,
        price_delta,
        price_multiplier,
        is_default,
        sort_order,
        is_active: true
      });
    }
  }
  console.log(`Ensured ${SEED_OPTIONS.length} customization options`);

  // 4. Products (only seed if empty so admin deletions stay deleted)
  const productCount = await Product.countDocuments();
  if (productCount === 0) {
    for (const [catSlug, name, slug, short_description, description, base_price, image_url, unit_label, is_customizable, available_sizes, available_stock, availability_status, is_featured] of SEED_PRODUCTS) {
      await Product.create({
        id: await nextId('products'),
        category_id: categoryIdBySlug.get(catSlug),
        name,
        slug,
        short_description,
        description,
        base_price,
        image_url,
        unit_label,
        is_customizable,
        available_sizes,
        available_stock,
        availability_status,
        is_featured,
        is_active: true
      });
    }
    console.log(`Seeded ${SEED_PRODUCTS.length} products`);
  }

  // 5. Pickup Slots
  const slotCount = await PickupSlot.countDocuments({ slot_date: '2026-12-31' });
  if (slotCount === 0) {
    for (const [start_time, end_time, label, max_orders] of SEED_SLOTS) {
      await PickupSlot.create({
        id: await nextId('pickup_slots'),
        slot_date: '2026-12-31',
        start_time,
        end_time,
        label,
        max_orders,
        booked_orders: 0,
        is_active: true
      });
    }
    console.log(`Seeded ${SEED_SLOTS.length} pickup slots`);
  }

  // 6. Branches
  const branchCount = await Branch.countDocuments();
  if (branchCount === 0) {
    const s = await Settings.findOne({ id: 1 }).lean();
    await Branch.create({
      id: await nextId('branches'),
      name: 'Main Branch',
      address: [s?.shop_address, s?.shop_city].filter(Boolean).join(', ') || 'Bahadurpally, Hyderabad',
      phone: s?.contact_phone || '+91 8019247225',
      whatsapp_number: s?.whatsapp_number || '918019247225',
      is_active: true
    });
    console.log('Created default branch: Main Branch');
  }

  // 7. Default Admin
  const existingAdmin = await Admin.findOne({ email: env.adminDefaultEmail.toLowerCase() });
  if (!existingAdmin) {
    const password_hash = await bcrypt.hash(env.adminDefaultPassword, 12);
    await Admin.create({
      id: await nextId('admins'),
      name: 'Bakery Owner',
      email: env.adminDefaultEmail.toLowerCase(),
      password_hash,
      role: 'super_admin',
      is_active: true
    });
    console.log(`Created default admin account: ${env.adminDefaultEmail}`);
  } else {
    console.log(`Admin account already exists: ${env.adminDefaultEmail}`);
  }

  console.log('MongoDB initialization completed successfully!');
}

initDb()
  .then(() => mongoose.disconnect())
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('MongoDB initialization failed:', err.message);
    process.exit(1);
  });
