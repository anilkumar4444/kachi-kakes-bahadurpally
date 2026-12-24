const { Product, Category, CustomizationOption } = require('../models');

function roundMoney(num) {
  return Math.round((Number(num) + Number.EPSILON) * 100) / 100;
}

function parseServiceablePincodes(raw) {
  if (!raw) return [];
  return String(raw)
    .split(/[,\s;]+/)
    .map((p) => p.trim())
    .filter((p) => /^\d{6}$/.test(p));
}

function isPincodeServiceable(pincode, settings) {
  const clean = String(pincode || '').trim();
  if (!/^\d{6}$/.test(clean)) {
    return { valid: false, serviceable: false, reason: 'Please enter a valid 6-digit PIN code.' };
  }
  const list = parseServiceablePincodes(settings.serviceable_pincodes);
  if (list.length === 0) {
    return { valid: true, serviceable: true, reason: null };
  }
  const ok = list.includes(clean);
  return {
    valid: true,
    serviceable: ok,
    reason: ok ? null : `Sorry, home delivery is not currently available for PIN code ${clean}. Please choose Shop Pickup or another serviceable PIN code.`
  };
}

function checkOrderingWindow(settings) {
  if (!settings.online_ordering_enabled) {
    return { allowed: false, reason: 'Online pre-ordering is temporarily paused by the bakery.' };
  }
  const now = new Date();
  const openAt = settings.preorder_open_at ? new Date(settings.preorder_open_at) : null;
  const closeAt = settings.preorder_close_at ? new Date(settings.preorder_close_at) : null;

  if (openAt && !Number.isNaN(openAt.getTime()) && now < openAt) {
    return { allowed: false, reason: `Pre-orders open on ${openAt.toLocaleString('en-IN')}.` };
  }
  if (closeAt && !Number.isNaN(closeAt.getTime()) && now > closeAt) {
    return { allowed: false, reason: `Pre-orders closed on ${closeAt.toLocaleString('en-IN')}.` };
  }
  return { allowed: true, reason: null };
}

/**
 * Authoritatively computes line items, customization deltas, delivery charge, tax, and total
 * directly from MongoDB records (never trusting frontend-submitted prices).
 */
async function calculateOrderTotals(rawItems, fulfillmentType, settings) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    const err = new Error('Your cart is empty. Please add at least one product.');
    err.status = 400;
    throw err;
  }

  const productIds = [...new Set(rawItems.map((i) => Number(i.productId)).filter(Boolean))];
  if (productIds.length === 0) {
    const err = new Error('Invalid products in cart.');
    err.status = 400;
    throw err;
  }

  const [productRows, categoryRows, optionRows] = await Promise.all([
    Product.find({ id: { $in: productIds } }).lean(),
    Category.find().lean(),
    CustomizationOption.find({ is_active: true }).lean()
  ]);

  const productMap = new Map(productRows.map((p) => [Number(p.id), p]));
  const categoryMap = new Map(categoryRows.map((c) => [Number(c.id), c]));

  const findOption = (type, label) => {
    if (!label) return null;
    return optionRows.find(
      (o) => o.option_type === type && o.label.toLowerCase() === String(label).trim().toLowerCase()
    ) || null;
  };

  const minQty = Number(settings.min_order_qty || 1);
  const maxQty = Number(settings.max_order_qty || 10);

  let subtotal = 0;
  let customizationTotal = 0;
  let totalItemCount = 0;
  const computedItems = [];

  for (let idx = 0; idx < rawItems.length; idx += 1) {
    const item = rawItems[idx];
    const product = productMap.get(Number(item.productId));
    if (!product || !product.is_active) {
      const err = new Error('One of the selected products is no longer available.');
      err.status = 400;
      throw err;
    }
    if (product.availability_status === 'sold_out' || Number(product.available_stock) <= 0) {
      const err = new Error(`"${product.name}" is currently sold out.`);
      err.status = 400;
      throw err;
    }

    const quantity = Math.floor(Number(item.quantity || 0));
    if (quantity < 1) {
      const err = new Error(`Invalid quantity for "${product.name}".`);
      err.status = 400;
      throw err;
    }
    if (quantity > Number(product.available_stock)) {
      const err = new Error(`Only ${product.available_stock} unit(s) of "${product.name}" are available.`);
      err.status = 400;
      throw err;
    }
    if (quantity > maxQty) {
      const err = new Error(`Maximum ${maxQty} units per product allowed per order.`);
      err.status = 400;
      throw err;
    }

    totalItemCount += quantity;

    const category = categoryMap.get(Number(product.category_id));
    const cust = item.customization || {};
    const basePrice = Number(product.base_price);
    let weightedBase = basePrice;
    let extraPerUnit = 0;
    let selectedWeight = cust.weight ? String(cust.weight).trim() : product.unit_label;
    let selectedFlavour = null;
    let selectedDiet = cust.diet ? String(cust.diet).trim() : null;
    let selectedCream = null;
    const selectedDecorations = [];

    if (product.is_customizable) {
      const weightOpt = findOption('weight', selectedWeight);
      if (weightOpt) {
        selectedWeight = weightOpt.label;
        weightedBase = roundMoney(basePrice * Number(weightOpt.price_multiplier || 1) + Number(weightOpt.price_delta || 0));
      }

      const flavourOpt = findOption('flavour', cust.flavour);
      if (flavourOpt) {
        selectedFlavour = flavourOpt.label;
        extraPerUnit += Number(flavourOpt.price_delta || 0);
      } else if (cust.flavour) {
        selectedFlavour = String(cust.flavour).trim().slice(0, 120);
      }

      const dietOpt = findOption('diet', cust.diet);
      if (dietOpt) {
        selectedDiet = dietOpt.label;
        extraPerUnit += Number(dietOpt.price_delta || 0);
      }

      const creamOpt = findOption('cream', cust.cream);
      if (creamOpt) {
        selectedCream = creamOpt.label;
        extraPerUnit += Number(creamOpt.price_delta || 0);
      }

      if (Array.isArray(cust.decorations)) {
        const seen = new Set();
        for (const decLabel of cust.decorations) {
          const decOpt = findOption('decoration', decLabel);
          if (decOpt && !seen.has(decOpt.label)) {
            seen.add(decOpt.label);
            selectedDecorations.push(decOpt.label);
            extraPerUnit += Number(decOpt.price_delta || 0);
          }
        }
      }
    } else if (cust.weight) {
      const sizes = Array.isArray(product.available_sizes) ? product.available_sizes : [];
      if (sizes.includes(cust.weight)) {
        selectedWeight = cust.weight;
        if (/box of 12/i.test(cust.weight) && /box of 6/i.test(product.unit_label)) {
          weightedBase = roundMoney(basePrice * 1.9);
        }
      }
    }

    const customizationPerUnit = roundMoney((weightedBase - basePrice) + extraPerUnit);
    const unitFinalPrice = roundMoney(weightedBase + extraPerUnit);
    const lineTotal = roundMoney(unitFinalPrice * quantity);

    subtotal += roundMoney(basePrice * quantity);
    customizationTotal += roundMoney(customizationPerUnit * quantity);

    computedItems.push({
      id: idx + 1,
      product_id: product.id,
      product_name: product.name,
      product_image: product.image_url,
      category_id: category?.id || 0,
      category_name: category?.name || 'Uncategorized',
      unit_base_price: basePrice,
      quantity,
      selected_weight: selectedWeight,
      selected_flavour: selectedFlavour,
      selected_diet: selectedDiet,
      selected_cream: selectedCream,
      cake_message: cust.cakeMessage ? String(cust.cakeMessage).trim().slice(0, 120) : null,
      selected_decorations: selectedDecorations,
      special_instructions: cust.specialInstructions ? String(cust.specialInstructions).trim().slice(0, 400) : null,
      customization_price: customizationPerUnit,
      unit_final_price: unitFinalPrice,
      line_total: lineTotal
    });
  }

  if (totalItemCount < minQty) {
    const err = new Error(`Minimum order quantity is ${minQty} item(s).`);
    err.status = 400;
    throw err;
  }

  const merchandiseTotal = roundMoney(subtotal + customizationTotal);
  let deliveryCharge = 0;

  if (fulfillmentType === 'delivery') {
    const threshold = Number(settings.free_delivery_threshold || 0);
    const baseDelivery = Number(settings.delivery_charge || 0);
    deliveryCharge = threshold > 0 && merchandiseTotal >= threshold ? 0 : roundMoney(baseDelivery);
  }

  const taxRate = Number(settings.tax_rate_percent || 0);
  const taxAmount = roundMoney(((merchandiseTotal + deliveryCharge) * taxRate) / 100);
  const totalAmount = roundMoney(merchandiseTotal + deliveryCharge + taxAmount);

  return {
    items: computedItems,
    subtotal: roundMoney(subtotal),
    customizationTotal: roundMoney(customizationTotal),
    merchandiseTotal,
    deliveryCharge,
    taxRate,
    taxAmount,
    totalAmount
  };
}

module.exports = {
  roundMoney,
  parseServiceablePincodes,
  isPincodeServiceable,
  checkOrderingWindow,
  calculateOrderTotals
};
