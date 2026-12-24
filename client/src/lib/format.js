export function formatMoney(amount, symbol = '₹') {
  return `${symbol}${Number(amount || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

export function formatDateTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function formatOrderId(orderNumber) {
  if (!orderNumber) return '';
  const clean = String(orderNumber).trim().replace(/^#/, '');
  return `#${clean}`;
}

export function buildWhatsAppLink(phone, message) {
  const digits = String(phone || '').replace(/[^\d]/g, '');
  if (!digits) return '#';
  return `https://wa.me/${digits}?text=${encodeURIComponent(message || '')}`;
}

export function buildGoogleMapsUrl({ lat, lng, googleMapsLink, address }) {
  if (googleMapsLink && /^https?:\/\//i.test(googleMapsLink)) return googleMapsLink;
  if (lat !== null && lat !== undefined && lng !== null && lng !== undefined) {
    return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address || '')}`;
}

export function orderStatusBadge(status) {
  switch (status) {
    case 'Confirmed':
      return 'badge-info';
    case 'Preparing':
      return 'badge-gold';
    case 'Ready for Pickup':
      return 'badge-blush';
    case 'Completed':
      return 'badge-success';
    case 'Cancelled':
      return 'badge-danger';
    default:
      return 'badge-warning';
  }
}

export function paymentStatusBadge(status) {
  switch (status) {
    case 'Payment Successful':
      return 'badge-success';
    case 'Payment Failed':
      return 'badge-danger';
    case 'Payment Refunded':
      return 'badge-info';
    default:
      return 'badge-warning';
  }
}

export { formatOrderId };

export function availabilityBadge(status) {
  if (status === 'sold_out') return { label: 'Sold Out', cls: 'badge-danger' };
  if (status === 'low_stock') return { label: 'Few Left', cls: 'badge-warning' };
  return { label: 'Available', cls: 'badge-success' };
}
