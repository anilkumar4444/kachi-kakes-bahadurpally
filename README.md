# Velvet Crumb Patisserie — New Year's Eve 2026 Cake Pre-Ordering Website

A complete, full-stack, luxury bakery pre-ordering platform built exclusively for **December 31, 2026 (New Year's Eve)** orders using **React (Vite)**, **Node.js / Express**, **MySQL 8**, **Razorpay** automatic online payment verification, **Leaflet / OpenStreetMap** interactive location picker, and **Nodemailer SMTP** automatic confirmation emails.

---

## Project Structure

```text
cake_shop/
├── package.json                 # Convenience root scripts
├── database/
│   ├── schema.sql               # Complete MySQL 8 schema (10 tables)
│   └── seed.sql                 # 11 categories, 13 products, customizations, Dec 31 slots
├── server/
│   ├── .env.example             # Environment variable template
│   ├── package.json
│   ├── uploads/                 # Admin-uploaded product & logo images (auto-created)
│   └── src/
│       ├── index.js             # Express entry point (raw-body webhook mounted before JSON)
│       ├── config/              # env.js, db.js
│       ├── middleware/          # JWT auth.js, multer upload.js
│       ├── scripts/initDb.js    # Applies schema.sql, seed.sql & creates default admin
│       ├── services/
│       │   ├── pricingService.js   # Server-authoritative pricing, PIN codes & slot checks
│       │   ├── paymentService.js   # Razorpay orders, HMAC-SHA256 signature & webhook verify
│       │   └── emailService.js     # Nodemailer SMTP + branded HTML templates & DB audit log
│       └── routes/
│           ├── publicRoutes.js     # Catalog, quote, orders, verify, track
│           ├── webhookRoutes.js    # Razorpay webhook (raw body HMAC verification)
│           └── adminRoutes.js      # Secure JWT admin API
└── client/
    ├── index.html
    ├── vite.config.js           # Dev proxy (/api & /uploads -> localhost:5000)
    ├── public/images/           # 12 custom bakery editorial photographs
    └── src/
        ├── styles/theme.css     # Cream, chocolate brown, pastel pink & gold design system
        ├── context/StoreContext.jsx
        ├── lib/                 # api.js, format.js
        ├── components/          # Navbar, Footer, CountdownTimer, ProductCard, LocationPickerMap, CustomizationModal
        └── pages/
            ├── HomePage.jsx
            ├── MenuPage.jsx
            ├── ProductDetailPage.jsx
            ├── CartPage.jsx
            ├── CheckoutPage.jsx
            ├── OrderConfirmationPage.jsx
            ├── TrackOrderPage.jsx
            ├── AdminLoginPage.jsx
            └── admin/
                ├── AdminDashboardPage.jsx
                ├── AdminOrdersTab.jsx
                ├── AdminProductsTab.jsx
                ├── AdminSlotsTab.jsx
                └── AdminSettingsTab.jsx
```

---

## Key Features Implemented

- **Customer Storefront (9 Pages)**: Home (with NYE banner & live countdown to December 31, 2026), Menu (all 11 required categories + live search), Product Details (full cake customization with automatic price calculation), Shopping Cart (edit customizations & quantities), Checkout, Order Confirmation (with unique Order ID & WhatsApp button), Track Order, Admin Login, and Admin Dashboard.
- **Mandatory Customer Location & Interactive Map**: House/Flat No., Street/Area, Landmark, City, State, validated 6-digit PIN Code, optional Google Maps link, **"Use My Current Location"** GPS button, and interactive Leaflet map pin picker. Fulfillment supports **Shop Pickup** and **Home Delivery** (admin configures delivery charge, free threshold, and serviceable PIN codes).
- **Online Payment Only (No Cash on Pickup, No Screenshot Upload, No UTR)**:
  - Completely removed Cash on Pickup from checkout, payment options, and admin settings.
  - Integrated **Razorpay** (`POST /api/orders` creates Razorpay order -> Checkout JS -> `POST /api/payments/verify` verifies HMAC-SHA256 signature on backend -> `POST /api/webhooks/razorpay` verifies `X-Razorpay-Signature` on raw HTTP body with event deduplication).
  - Orders are confirmed **only** after verified successful payment (`Payment Pending`, `Payment Successful`, `Payment Failed`, `Payment Refunded`).
- **Automatic Branded Email Notifications (Nodemailer SMTP)**:
  - Sends **"Your New Year's Eve Cake Order is Confirmed!"** HTML email strictly after verified payment (with duplicate-send protection via `email_confirmation_sent`).
  - Sends payment failure emails and order status update emails.
  - Tracks delivery status (`pending`, `sent`, `failed`, `skipped`) and timestamps in `orders` and `email_logs`, with **Resend Confirmation Email** button in the Admin Dashboard.
- **Admin Dashboard**: KPI overview, order search/filter/detail modal with Google Maps link & payment/email audit logs, full product/category/customization CRUD with image uploads, Dec 31 pickup slot capacity manager, and website settings.

---

## Local Setup & Run Instructions

### 1. Configure Backend Environment

Copy `server/.env.example` to `server/.env`:

```powershell
Copy-Item server\.env.example server\.env
```

Edit `server/.env` with your local credentials:
- **MySQL**: `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME=cake_shop_nye`
- **Admin Login**: `ADMIN_DEFAULT_EMAIL` and `ADMIN_DEFAULT_PASSWORD`
- **Razorpay**:
  - For real Razorpay checkout: set `PAYMENT_MODE=razorpay` and fill in `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET`.
  - For local testing *without* Razorpay API keys yet: set `PAYMENT_MODE=sandbox_hmac`. This still runs full backend HMAC-SHA256 signature verification and confirmation email logging through `/api/payments/verify`.
- **SMTP Email**: Fill in `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` (e.g., Gmail App Password, Brevo, SendGrid, or Mailtrap). If left blank, rendered HTML emails are safely logged in `email_logs` with status `skipped` for inspection & resend.

### 2. Initialize MySQL Database

Ensure MySQL 8.0 is running, then execute:

```powershell
npm run db:init
```

This creates the `cake_shop_nye` database, all 10 tables, all 11 categories, 13 products, customization options, 6 December 31st pickup slots, and your default admin account.

*(Alternatively, import `database/schema.sql` and `database/seed.sql` manually via MySQL Workbench or CLI.)*

### 3. Start Backend & Frontend

Open two terminals:

**Terminal 1 (Backend API — port 5000):**
```powershell
npm run dev:server
```

**Terminal 2 (React Frontend — port 5173):**
```powershell
npm run dev:client
```

Open **http://localhost:5173** in your browser.
Admin portal: **http://localhost:5173/admin/login**

---

## Razorpay Webhook Setup

In your Razorpay Dashboard (**Settings → Webhooks**), add:
- **Webhook URL**: `https://<your-public-domain>/api/webhooks/razorpay`
- **Secret**: Same value as `RAZORPAY_WEBHOOK_SECRET` in `server/.env`
- **Active Events**: `payment.captured`, `order.paid`, `payment.failed`, `refund.processed`

For local webhook testing, expose port 5000 with `ngrok` or Cloudflare Tunnel.

---

## Production Build

```powershell
npm run build
```

Builds the optimized React bundle into `client/dist/`.
