const mongoose = require('mongoose');

const { Schema } = mongoose;

// Auto-increment sequence counter so every document keeps a clean numeric `id`
// (ensures 100% API compatibility with the React frontend)
const counterSchema = new Schema({
  _id: { type: String, required: true },
  seq: { type: Number, default: 0 }
});
const Counter = mongoose.models.Counter || mongoose.model('Counter', counterSchema);

async function nextId(name) {
  const doc = await Counter.findOneAndUpdate(
    { _id: name },
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );
  return doc.seq;
}

// 1. Admins
const adminSchema = new Schema(
  {
    id: { type: Number, unique: true, required: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password_hash: { type: String, required: true },
    role: { type: String, enum: ['super_admin', 'manager'], default: 'super_admin' },
    is_active: { type: Boolean, default: true },
    last_login_at: { type: Date, default: null }
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

// 2. Settings (Singleton id = 1)
const settingsSchema = new Schema(
  {
    id: { type: Number, unique: true, default: 1 },
    shop_name: { type: String, default: 'Kachi Kakes' },
    tagline: { type: String, default: 'Artisanal Cakes & New Year Delights' },
    logo_url: { type: String, default: null },
    shop_address: { type: String, default: 'Bahadurpally, Hyderabad' },
    shop_city: { type: String, default: 'Hyderabad' },
    shop_state: { type: String, default: 'Telangana' },
    shop_pincode: { type: String, default: '500043' },
    shop_lat: { type: Number, default: 17.5472 },
    shop_lng: { type: Number, default: 78.4483 },
    contact_phone: { type: String, default: '+91 8019247225' },
    whatsapp_number: { type: String, default: '918019247225' },
    contact_email: { type: String, default: 'hello@kachikakes.com' },
    target_date: { type: String, default: '2026-12-31' },
    preorder_open_at: { type: String, default: '2026-12-01T00:00:00' },
    preorder_close_at: { type: String, default: '2026-12-30T23:59:59' },
    min_order_qty: { type: Number, default: 1 },
    max_order_qty: { type: Number, default: 10 },
    online_ordering_enabled: { type: Boolean, default: true },
    home_delivery_enabled: { type: Boolean, default: false },
    delivery_charge: { type: Number, default: 120 },
    free_delivery_threshold: { type: Number, default: 2500 },
    serviceable_pincodes: { type: String, default: '' },
    tax_rate_percent: { type: Number, default: 0 },
    currency_symbol: { type: String, default: '₹' },
    upi_id: { type: String, default: '' },
    payment_qr_url: { type: String, default: '' }
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

// 3. Categories
const categorySchema = new Schema(
  {
    id: { type: Number, unique: true, required: true },
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, trim: true },
    description: { type: String, default: null },
    image_url: { type: String, default: null },
    sort_order: { type: Number, default: 0 },
    is_active: { type: Boolean, default: true }
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

// 4. Products
const productSchema = new Schema(
  {
    id: { type: Number, unique: true, required: true },
    category_id: { type: Number, required: true, index: true },
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, trim: true },
    short_description: { type: String, default: null },
    description: { type: String, default: null },
    base_price: { type: Number, required: true },
    image_url: { type: String, default: null },
    unit_label: { type: String, default: '0.5 KG' },
    is_customizable: { type: Boolean, default: true },
    available_sizes: { type: [String], default: [] },
    available_stock: { type: Number, default: 25 },
    availability_status: { type: String, enum: ['available', 'low_stock', 'sold_out'], default: 'available' },
    is_featured: { type: Boolean, default: false },
    is_active: { type: Boolean, default: true }
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

// 5. Customization Options
const customizationOptionSchema = new Schema({
  id: { type: Number, unique: true, required: true },
  option_type: { type: String, enum: ['weight', 'flavour', 'diet', 'cream', 'decoration'], required: true },
  label: { type: String, required: true, trim: true },
  price_delta: { type: Number, default: 0 },
  price_multiplier: { type: Number, default: 1 },
  is_default: { type: Boolean, default: false },
  is_active: { type: Boolean, default: true },
  sort_order: { type: Number, default: 0 }
});
customizationOptionSchema.index({ option_type: 1, label: 1 }, { unique: true });

// 6. Branches
const branchSchema = new Schema(
  {
    id: { type: Number, unique: true, required: true },
    name: { type: String, required: true, trim: true },
    address: { type: String, default: null },
    phone: { type: String, default: null },
    whatsapp_number: { type: String, default: null },
    upi_id: { type: String, default: null },
    payment_qr_url: { type: String, default: null },
    is_active: { type: Boolean, default: true }
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

// 7. Pickup Slots (Strictly Dec 31, 2026)
const pickupSlotSchema = new Schema(
  {
    id: { type: Number, unique: true, required: true },
    slot_date: { type: String, default: '2026-12-31', index: true },
    start_time: { type: String, required: true },
    end_time: { type: String, required: true },
    label: { type: String, required: true },
    max_orders: { type: Number, default: 15 },
    booked_orders: { type: Number, default: 0 },
    is_active: { type: Boolean, default: true }
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

// 8. Orders (with embedded items array — atomic & super fast in MongoDB!)
const orderItemSchema = new Schema(
  {
    id: { type: Number, required: true },
    product_id: { type: Number, default: null },
    product_name: { type: String, required: true },
    product_image: { type: String, default: null },
    category_id: { type: Number, default: 0 },
    category_name: { type: String, default: 'Uncategorized' },
    unit_base_price: { type: Number, required: true },
    quantity: { type: Number, required: true },
    selected_weight: { type: String, default: null },
    selected_flavour: { type: String, default: null },
    selected_diet: { type: String, default: null },
    selected_cream: { type: String, default: null },
    cake_message: { type: String, default: null },
    selected_decorations: { type: [String], default: [] },
    special_instructions: { type: String, default: null },
    customization_price: { type: Number, default: 0 },
    unit_final_price: { type: Number, required: true },
    line_total: { type: Number, required: true }
  },
  { _id: false }
);

const orderSchema = new Schema(
  {
    id: { type: Number, unique: true, required: true },
    order_number: { type: String, unique: true, required: true },
    idempotency_key: { type: String, unique: true, sparse: true },

    customer_name: { type: String, required: true },
    customer_mobile: { type: String, required: true },
    customer_whatsapp: { type: String, default: null },
    customer_email: { type: String, default: '' },

    fulfillment_type: { type: String, enum: ['pickup', 'delivery'], default: 'pickup' },
    pickup_date: { type: String, default: '2026-12-31' },
    pickup_slot_id: { type: Number, default: null },
    pickup_slot_label: { type: String, default: null },

    branch_id: { type: Number, default: null, index: true },
    branch_name: { type: String, default: null },

    address_house: { type: String, default: '' },
    address_street: { type: String, default: '' },
    address_landmark: { type: String, default: null },
    address_city: { type: String, default: '' },
    address_state: { type: String, default: '' },
    address_pincode: { type: String, default: '' },
    google_maps_link: { type: String, default: null },
    latitude: { type: Number, default: null },
    longitude: { type: Number, default: null },

    subtotal: { type: Number, required: true },
    customization_total: { type: Number, default: 0 },
    delivery_charge: { type: Number, default: 0 },
    tax_amount: { type: Number, default: 0 },
    total_amount: { type: Number, required: true },

    order_status: {
      type: String,
      enum: ['Pending', 'Confirmed', 'Preparing', 'Ready for Pickup', 'Completed', 'Cancelled'],
      default: 'Pending',
      index: true
    },
    order_notes: { type: String, default: null },

    payment_gateway: { type: String, default: 'manual_upi' },
    payment_method: { type: String, default: 'upi' },
    payment_gateway_order_id: { type: String, default: null },
    payment_transaction_id: { type: String, default: null },
    payment_status: {
      type: String,
      enum: ['Payment Pending', 'Payment Successful', 'Payment Failed', 'Payment Refunded'],
      default: 'Payment Pending',
      index: true
    },
    payment_verified_at: { type: Date, default: null },

    email_delivery_status: { type: String, default: 'skipped' },
    items: { type: [orderItemSchema], default: [] }
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

const Admin = mongoose.models.Admin || mongoose.model('Admin', adminSchema);
const Settings = mongoose.models.Settings || mongoose.model('Settings', settingsSchema);
const Category = mongoose.models.Category || mongoose.model('Category', categorySchema);
const Product = mongoose.models.Product || mongoose.model('Product', productSchema);
const CustomizationOption = mongoose.models.CustomizationOption || mongoose.model('CustomizationOption', customizationOptionSchema);
const Branch = mongoose.models.Branch || mongoose.model('Branch', branchSchema);
const PickupSlot = mongoose.models.PickupSlot || mongoose.model('PickupSlot', pickupSlotSchema);
const Order = mongoose.models.Order || mongoose.model('Order', orderSchema);

module.exports = {
  Counter,
  nextId,
  Admin,
  Settings,
  Category,
  Product,
  CustomizationOption,
  Branch,
  PickupSlot,
  Order
};
