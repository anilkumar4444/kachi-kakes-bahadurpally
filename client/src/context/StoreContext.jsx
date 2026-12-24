import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { apiRequest, getAdminToken, setAdminToken } from '../lib/api';

const StoreContext = createContext(null);

const CART_STORAGE_KEY = 'vc_nye_cart_v1';
const PICKUP_STORAGE_KEY = 'vc_nye_pickup_pref_v1';

const DEFAULT_SETTINGS = {
  shop_name: 'Velvet Crumb Patisserie',
  tagline: 'Artisanal Cakes & New Year Delights',
  logo_url: null,
  shop_address: '42 Brigade Road, Indiranagar',
  shop_city: 'Bengaluru',
  shop_state: 'Karnataka',
  shop_pincode: '560038',
  shop_lat: 12.9716,
  shop_lng: 77.5946,
  contact_phone: '+91 98765 43210',
  whatsapp_number: '919876543210',
  contact_email: 'hello@velvetcrumb.com',
  target_date: '2026-12-31',
  preorder_open_at: '2026-12-01T00:00:00',
  preorder_close_at: '2026-12-30T23:59:59',
  min_order_qty: 1,
  max_order_qty: 10,
  online_ordering_enabled: true,
  home_delivery_enabled: true,
  delivery_charge: 120,
  free_delivery_threshold: 2500,
  serviceable_pincodes: [],
  tax_rate_percent: 5,
  currency_symbol: '₹',
  upi_id: '',
  payment_qr_url: '',
  ordering_window: { allowed: true, reason: null },
  payment_gateway_mode: 'unconfigured'
};

function makeCartKey(productId, customization = {}) {
  return JSON.stringify({
    productId,
    weight: customization.weight || '',
    flavour: customization.flavour || '',
    diet: customization.diet || '',
    cream: customization.cream || '',
    cakeMessage: customization.cakeMessage || '',
    decorations: [...(customization.decorations || [])].sort(),
    specialInstructions: customization.specialInstructions || ''
  });
}

export function StoreProvider({ children }) {
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [categories, setCategories] = useState([]);
  const [customizationOptions, setCustomizationOptions] = useState({
    weight: [], flavour: [], diet: [], cream: [], decoration: []
  });
  const [cart, setCart] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(CART_STORAGE_KEY) || '[]');
    } catch {
      return [];
    }
  });
  const [pickupPref, setPickupPref] = useState(() => {
    try {
      return JSON.parse(
        localStorage.getItem(PICKUP_STORAGE_KEY) ||
        JSON.stringify({ fulfillmentType: 'pickup', slotId: null, slotLabel: '' })
      );
    } catch {
      return { fulfillmentType: 'pickup', slotId: null, slotLabel: '' };
    }
  });
  const [admin, setAdmin] = useState(null);
  const [adminChecked, setAdminChecked] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [loadingBootstrap, setLoadingBootstrap] = useState(true);

  const notify = useCallback((message, type = 'info') => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const refreshBootstrap = useCallback(async () => {
    try {
      const [s, c, opts] = await Promise.all([
        apiRequest('/settings'),
        apiRequest('/categories'),
        apiRequest('/customization-options')
      ]);
      if (s && typeof s === 'object' && s.shop_name) setSettings((prev) => ({ ...prev, ...s }));
      if (Array.isArray(c)) setCategories(c);
      if (opts && typeof opts === 'object' && Array.isArray(opts.weight)) setCustomizationOptions(opts);
    } catch (err) {
      console.warn('Bootstrap API warning:', err.message);
    } finally {
      setLoadingBootstrap(false);
    }
  }, []);

  useEffect(() => {
    refreshBootstrap();
  }, [refreshBootstrap]);

  useEffect(() => {
    const token = getAdminToken();
    if (!token) {
      setAdminChecked(true);
      return;
    }
    apiRequest('/admin/me', { auth: true })
      .then((res) => setAdmin(res.admin))
      .catch(() => {
        setAdminToken('');
        setAdmin(null);
      })
      .finally(() => setAdminChecked(true));
  }, []);

  useEffect(() => {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    localStorage.setItem(PICKUP_STORAGE_KEY, JSON.stringify(pickupPref));
  }, [pickupPref]);

  const computeEstimatedUnitPrice = useCallback(
    (product, customization = {}) => {
      const base = Number(product.base_price || 0);
      let weighted = base;
      let extras = 0;

      if (product.is_customizable) {
        const w = customizationOptions.weight.find((o) => o.label === customization.weight);
        if (w) weighted = base * Number(w.price_multiplier || 1) + Number(w.price_delta || 0);
        const f = customizationOptions.flavour.find((o) => o.label === customization.flavour);
        if (f) extras += Number(f.price_delta || 0);
        const d = customizationOptions.diet.find((o) => o.label === customization.diet);
        if (d) extras += Number(d.price_delta || 0);
        const c = customizationOptions.cream.find((o) => o.label === customization.cream);
        if (c) extras += Number(c.price_delta || 0);
        if (Array.isArray(customization.decorations)) {
          for (const label of customization.decorations) {
            const dec = customizationOptions.decoration.find((o) => o.label === label);
            if (dec) extras += Number(dec.price_delta || 0);
          }
        }
      } else if (customization.weight && /box of 12/i.test(customization.weight) && /box of 6/i.test(product.unit_label || '')) {
        weighted = base * 1.9;
      }

      return Math.round((weighted + extras) * 100) / 100;
    },
    [customizationOptions]
  );

  const addToCart = useCallback(
    (product, quantity = 1, customization = {}) => {
      const key = makeCartKey(product.id, customization);
      const unitPrice = computeEstimatedUnitPrice(product, customization);
      const cleanCustomization = {
        weight: customization.weight || product.unit_label || '',
        flavour: customization.flavour || '',
        diet: customization.diet || '',
        cream: customization.cream || '',
        cakeMessage: customization.cakeMessage || '',
        decorations: customization.decorations || [],
        specialInstructions: customization.specialInstructions || ''
      };

      setCart((prev) => {
        const existing = prev.find((item) => item.key === key);
        if (existing) {
          return prev.map((item) =>
            item.key === key
              ? { ...item, quantity: Math.min(Number(settings.max_order_qty || 10), item.quantity + quantity) }
              : item
          );
        }
        return [
          ...prev,
          {
            key,
            productId: product.id,
            slug: product.slug,
            name: product.name,
            image: product.image_url,
            basePrice: Number(product.base_price),
            unitLabel: product.unit_label,
            isCustomizable: Boolean(product.is_customizable),
            unitPrice,
            quantity,
            customization: cleanCustomization
          }
        ];
      });
      notify(`Added "${product.name}" to your cart!`);
    },
    [computeEstimatedUnitPrice, notify, settings.max_order_qty]
  );

  const updateCartQty = useCallback((key, quantity) => {
    if (quantity <= 0) {
      setCart((prev) => prev.filter((item) => item.key !== key));
      return;
    }
    setCart((prev) =>
      prev.map((item) =>
        item.key === key
          ? { ...item, quantity: Math.min(Number(settings.max_order_qty || 10), quantity) }
          : item
      )
    );
  }, [settings.max_order_qty]);

  const removeFromCart = useCallback((key) => {
    setCart((prev) => prev.filter((item) => item.key !== key));
  }, []);

  const updateCartCustomization = useCallback(
    (oldKey, productInfo, customization) => {
      const unitPrice = computeEstimatedUnitPrice(productInfo, customization);
      const newKey = makeCartKey(productInfo.id, customization);
      setCart((prev) =>
        prev.map((item) =>
          item.key === oldKey
            ? { ...item, key: newKey, customization, unitPrice }
            : item
        )
      );
      notify('Cake customization updated!');
    },
    [computeEstimatedUnitPrice, notify]
  );

  const clearCart = useCallback(() => setCart([]), []);

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const cartSubtotal = cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);

  const logoutAdmin = useCallback(() => {
    setAdminToken('');
    setAdmin(null);
  }, []);

  return (
    <StoreContext.Provider
      value={{
        settings,
        categories,
        customizationOptions,
        loadingBootstrap,
        refreshBootstrap,
        cart,
        cartCount,
        cartSubtotal,
        pickupPref,
        setPickupPref,
        addToCart,
        updateCartQty,
        removeFromCart,
        updateCartCustomization,
        clearCart,
        computeEstimatedUnitPrice,
        admin,
        setAdmin,
        adminChecked,
        logoutAdmin,
        notify
      }}
    >
      {children}
      <div className="toast-stack">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.type === 'error' ? 'error' : ''}`}>
            {t.message}
          </div>
        ))}
      </div>
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
