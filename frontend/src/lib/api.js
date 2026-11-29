import axios from "axios";

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "http://localhost:8000",
  timeout: 10000,
  headers: { "Content-Type": "application/json" },
});

export function getErrorMessage(error) {
  const status = error?.response?.status;
  const detail = error?.response?.data?.detail;
  if (Array.isArray(detail)) {
    return detail.map((item) => `${item.loc?.slice(-1)[0] || "Input"}: ${item.msg}`).join(" · ");
  }
  if (typeof detail === "string" && detail.trim()) return detail;
  if (status === 400) return "Permintaan tidak dapat diproses. Periksa kembali input.";
  if (status === 404) return "Data atau endpoint tidak ditemukan.";
  if (status === 409) return "Operasi berbenturan dengan kondisi data saat ini.";
  if (status >= 500) return "Server mengalami gangguan. Coba kembali beberapa saat lagi.";
  if (error?.code === "ECONNABORTED") return "Koneksi ke API melewati batas waktu.";
  if (!error?.response) return "API tidak dapat dihubungi. Periksa koneksi dan status backend.";
  return error.message || "Terjadi kesalahan yang tidak diketahui.";
}

export const campaignApi = {
  list: (options) => api.get("/campaigns/", options),
  get: (id) => api.get(`/campaigns/${id}`),
  report: (id, signal) => api.get(`/campaigns/${id}/report`, { signal }),
  create: (payload) => api.post("/campaigns/", payload),
  update: (id, payload) => api.patch(`/campaigns/${id}`, payload),
  remove: (id) => api.delete(`/campaigns/${id}`),
};

export const voucherApi = {
  list: (options) => api.get("/vouchers/", options),
  get: (id) => api.get(`/vouchers/${id}`),
  create: (payload) => api.post("/vouchers/", payload),
  update: (id, payload) => api.patch(`/vouchers/${id}`, payload),
  remove: (id) => api.delete(`/vouchers/${id}`),
  validate: (payload) => api.post("/vouchers/validate", payload),
  redeem: (payload) => api.post("/vouchers/redeem", payload),
};

export const healthApi = {
  check: () => api.get("/health"),
  info: () => api.get("/"),
};
