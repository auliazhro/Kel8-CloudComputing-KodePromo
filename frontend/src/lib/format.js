export function formatCurrency(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "—";
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatPercentage(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "—";
  return `${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(amount)}%`;
}

export function formatDate(value, options = {}) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...options,
  }).format(date);
}

export function toDateTimeInput(value) {
  return value ? value.slice(0, 16) : "";
}

export function campaignState(campaign, now = new Date()) {
  if (campaign.status === "paused" || campaign.status === "inactive") return "inactive";
  if (campaign.status !== "active") return campaign.status || "unknown";
  const start = new Date(campaign.start_date);
  const end = new Date(campaign.end_date);
  if (now < start) return "scheduled";
  if (now > end) return "expired";
  return "active";
}

export function voucherState(voucher, now = new Date()) {
  if (!voucher.is_active) return "inactive";
  if (now < new Date(voucher.valid_from)) return "scheduled";
  if (now > new Date(voucher.valid_until)) return "expired";
  if (voucher.used_quota >= voucher.quota) return "fully redeemed";
  return "active";
}

export function toApiDateTime(value) {
  return value ? `${value}:00` : value;
}
