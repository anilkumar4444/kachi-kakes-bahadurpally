-- ============================================================
-- Velvet Crumb Patisserie - New Year's Eve 2026 Pre-Order DB
-- MySQL 8.0+ Schema
-- ============================================================

CREATE DATABASE IF NOT EXISTS cake_shop_nye
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE cake_shop_nye;

-- 1. Admin Users
CREATE TABLE IF NOT EXISTS admins (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(190) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('super_admin', 'manager') NOT NULL DEFAULT 'super_admin',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  last_login_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 2. Website & Business Settings (Singleton row id = 1)
CREATE TABLE IF NOT EXISTS settings (
  id INT UNSIGNED PRIMARY KEY,
  shop_name VARCHAR(150) NOT NULL DEFAULT 'Velvet Crumb Patisserie',
  tagline VARCHAR(255) NOT NULL DEFAULT 'Artisanal Cakes & New Year Delights',
  logo_url VARCHAR(500) NULL,
  shop_address VARCHAR(300) NOT NULL DEFAULT '42 Brigade Road, Indiranagar',
  shop_city VARCHAR(100) NOT NULL DEFAULT 'Bengaluru',
  shop_state VARCHAR(100) NOT NULL DEFAULT 'Karnataka',
  shop_pincode VARCHAR(12) NOT NULL DEFAULT '560038',
  shop_lat DECIMAL(10, 7) NULL DEFAULT 12.9716000,
  shop_lng DECIMAL(10, 7) NULL DEFAULT 77.5946000,
  contact_phone VARCHAR(30) NOT NULL DEFAULT '+91 98765 43210',
  whatsapp_number VARCHAR(30) NOT NULL DEFAULT '919876543210',
  contact_email VARCHAR(190) NOT NULL DEFAULT 'hello@velvetcrumb.com',
  target_date DATE NOT NULL DEFAULT '2026-12-31',
  preorder_open_at DATETIME NOT NULL DEFAULT '2026-12-01 00:00:00',
  preorder_close_at DATETIME NOT NULL DEFAULT '2026-12-30 23:59:59',
  min_order_qty INT UNSIGNED NOT NULL DEFAULT 1,
  max_order_qty INT UNSIGNED NOT NULL DEFAULT 10,
  online_ordering_enabled TINYINT(1) NOT NULL DEFAULT 1,
  home_delivery_enabled TINYINT(1) NOT NULL DEFAULT 1,
  delivery_charge DECIMAL(10, 2) NOT NULL DEFAULT 120.00,
  free_delivery_threshold DECIMAL(10, 2) NOT NULL DEFAULT 2500.00,
  serviceable_pincodes TEXT NULL,
  tax_rate_percent DECIMAL(5, 2) NOT NULL DEFAULT 5.00,
  currency_symbol VARCHAR(8) NOT NULL DEFAULT '₹',
  upi_id VARCHAR(120) NULL,
  payment_qr_url VARCHAR(500) NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 3. Product Categories
CREATE TABLE IF NOT EXISTS categories (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  slug VARCHAR(140) NOT NULL UNIQUE,
  description VARCHAR(400) NULL,
  image_url VARCHAR(500) NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 4. Products
CREATE TABLE IF NOT EXISTS products (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  category_id INT UNSIGNED NOT NULL,
  name VARCHAR(180) NOT NULL,
  slug VARCHAR(200) NOT NULL UNIQUE,
  short_description VARCHAR(280) NULL,
  description TEXT NULL,
  base_price DECIMAL(10, 2) NOT NULL,
  image_url VARCHAR(500) NULL,
  unit_label VARCHAR(60) NOT NULL DEFAULT '0.5 KG',
  is_customizable TINYINT(1) NOT NULL DEFAULT 1,
  available_sizes JSON NULL,
  available_stock INT UNSIGNED NOT NULL DEFAULT 25,
  availability_status ENUM('available', 'low_stock', 'sold_out') NOT NULL DEFAULT 'available',
  is_featured TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_products_category FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT,
  INDEX idx_products_category (category_id),
  INDEX idx_products_active_featured (is_active, is_featured)
) ENGINE=InnoDB;

-- 5. Cake Customization Options & Pricing (Admin configurable)
CREATE TABLE IF NOT EXISTS customization_options (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  option_type ENUM('weight', 'flavour', 'diet', 'cream', 'decoration') NOT NULL,
  label VARCHAR(120) NOT NULL,
  price_delta DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  price_multiplier DECIMAL(6, 3) NOT NULL DEFAULT 1.000,
  is_default TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT NOT NULL DEFAULT 0,
  UNIQUE KEY uniq_option_type_label (option_type, label)
) ENGINE=InnoDB;

-- 6. Pickup Time Slots (Strictly for December 31, 2026)
CREATE TABLE IF NOT EXISTS pickup_slots (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  slot_date DATE NOT NULL DEFAULT '2026-12-31',
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  label VARCHAR(80) NOT NULL,
  max_orders INT UNSIGNED NOT NULL DEFAULT 15,
  booked_orders INT UNSIGNED NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_slots_date_active (slot_date, is_active)
) ENGINE=InnoDB;

-- 6b. Shop Branches (Multi-branch ordering)
CREATE TABLE IF NOT EXISTS branches (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  address VARCHAR(300) NULL,
  phone VARCHAR(30) NULL,
  whatsapp_number VARCHAR(30) NULL,
  upi_id VARCHAR(120) NULL,
  payment_qr_url VARCHAR(500) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 7. Orders
CREATE TABLE IF NOT EXISTS orders (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_number VARCHAR(40) NOT NULL UNIQUE,
  idempotency_key VARCHAR(120) NULL UNIQUE,

  -- Customer Details
  customer_name VARCHAR(150) NOT NULL,
  customer_mobile VARCHAR(25) NOT NULL,
  customer_whatsapp VARCHAR(25) NULL,
  customer_email VARCHAR(190) NOT NULL,

  -- Fulfillment & Slot (Pickup date strictly 2026-12-31)
  fulfillment_type ENUM('pickup', 'delivery') NOT NULL DEFAULT 'pickup',
  pickup_date DATE NOT NULL DEFAULT '2026-12-31',
  pickup_slot_id INT UNSIGNED NULL,
  pickup_slot_label VARCHAR(80) NULL,
  branch_id INT UNSIGNED NULL,
  branch_name VARCHAR(150) NULL,

  -- Mandatory Customer Location Details
  address_house VARCHAR(180) NOT NULL,
  address_street VARCHAR(240) NOT NULL,
  address_landmark VARCHAR(200) NULL,
  address_city VARCHAR(100) NOT NULL,
  address_state VARCHAR(100) NOT NULL,
  address_pincode VARCHAR(12) NOT NULL,
  google_maps_link VARCHAR(600) NULL,
  latitude DECIMAL(10, 7) NULL,
  longitude DECIMAL(10, 7) NULL,

  -- Financials
  subtotal DECIMAL(10, 2) NOT NULL,
  customization_total DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  delivery_charge DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  tax_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  total_amount DECIMAL(10, 2) NOT NULL,

  -- Order Status & Notes
  order_status ENUM(
    'Pending',
    'Confirmed',
    'Preparing',
    'Ready for Pickup',
    'Completed',
    'Cancelled'
  ) NOT NULL DEFAULT 'Pending',
  order_notes TEXT NULL,

  -- Online Payment Gateway Details (No Cash on Pickup, No Screenshot Upload)
  payment_gateway VARCHAR(40) NOT NULL DEFAULT 'razorpay',
  payment_method VARCHAR(60) NULL,
  payment_gateway_order_id VARCHAR(120) NULL UNIQUE,
  payment_transaction_id VARCHAR(120) NULL UNIQUE,
  payment_signature VARCHAR(255) NULL,
  payment_status ENUM(
    'Payment Pending',
    'Payment Successful',
    'Payment Failed',
    'Payment Refunded'
  ) NOT NULL DEFAULT 'Payment Pending',
  payment_verified_at DATETIME NULL,

  -- Email Delivery Tracking
  email_delivery_status ENUM('pending', 'sent', 'failed', 'skipped') NOT NULL DEFAULT 'pending',
  email_sent_at DATETIME NULL,
  email_confirmation_sent TINYINT(1) NOT NULL DEFAULT 0,
  email_last_error TEXT NULL,

  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  CONSTRAINT fk_orders_pickup_slot FOREIGN KEY (pickup_slot_id) REFERENCES pickup_slots(id) ON DELETE SET NULL,
  INDEX idx_orders_status (order_status),
  INDEX idx_orders_payment_status (payment_status),
  INDEX idx_orders_customer_name (customer_name),
  INDEX idx_orders_customer_email (customer_email),
  INDEX idx_orders_created_at (created_at)
) ENGINE=InnoDB;

-- 8. Order Items
CREATE TABLE IF NOT EXISTS order_items (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id INT UNSIGNED NOT NULL,
  product_id INT UNSIGNED NULL,
  product_name VARCHAR(180) NOT NULL,
  product_image VARCHAR(500) NULL,
  unit_base_price DECIMAL(10, 2) NOT NULL,
  quantity INT UNSIGNED NOT NULL,
  selected_weight VARCHAR(60) NULL,
  selected_flavour VARCHAR(120) NULL,
  selected_diet VARCHAR(40) NULL,
  selected_cream VARCHAR(120) NULL,
  cake_message VARCHAR(120) NULL,
  selected_decorations JSON NULL,
  special_instructions VARCHAR(400) NULL,
  customization_price DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  unit_final_price DECIMAL(10, 2) NOT NULL,
  line_total DECIMAL(10, 2) NOT NULL,
  CONSTRAINT fk_order_items_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_order_items_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL,
  INDEX idx_order_items_order (order_id)
) ENGINE=InnoDB;

-- 9. Payment Webhook & Verification Audit Events
CREATE TABLE IF NOT EXISTS payment_events (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id INT UNSIGNED NULL,
  gateway_event_id VARCHAR(140) NOT NULL UNIQUE,
  event_type VARCHAR(80) NOT NULL,
  payment_gateway_order_id VARCHAR(120) NULL,
  payment_transaction_id VARCHAR(120) NULL,
  signature_valid TINYINT(1) NOT NULL DEFAULT 0,
  payload_json JSON NULL,
  processed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_payment_events_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE SET NULL,
  INDEX idx_payment_events_order (order_id)
) ENGINE=InnoDB;

-- 10. Email Delivery Audit Logs
CREATE TABLE IF NOT EXISTS email_logs (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id INT UNSIGNED NOT NULL,
  recipient_email VARCHAR(190) NOT NULL,
  email_type ENUM('order_confirmation', 'payment_failed', 'status_update', 'manual_resend') NOT NULL,
  subject VARCHAR(255) NOT NULL,
  status ENUM('sent', 'failed', 'skipped') NOT NULL,
  provider_message_id VARCHAR(255) NULL,
  error_message TEXT NULL,
  html_preview MEDIUMTEXT NULL,
  sent_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_email_logs_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  INDEX idx_email_logs_order (order_id)
) ENGINE=InnoDB;
