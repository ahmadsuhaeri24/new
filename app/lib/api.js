
export const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ||
  "https://bediler-backend1.vercel.app"
).replace(/\/+$/, "");

export const DEFAULT_PRODUCT_IMAGE = "/images/products/default-product.svg";

export function resolveMediaUrl(url, fallback = "") {
  if (!url) return fallback;
  const trimmed = String(url).trim();
  if (!trimmed) return fallback;

  // Keep absolute and browser-generated URLs unchanged.
  if (
    /^(https?:)?\/\//i.test(trimmed) ||
    trimmed.startsWith("data:") ||
    trimmed.startsWith("blob:")
  ) {
    return trimmed;
  }

  // Media paths stored by the API (for example /cdn/uploads/file.jpg)
  // are served from the Next.js public directory after assets are migrated.
  return trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
}

export function resolveAvatarUrl(avatar) {
  return resolveMediaUrl(avatar, "");
}

export function formatRupiah(num) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(num || 0));
}

const CART_KEY = "gomarket_cart_v2";

export function getCart() {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(CART_KEY) || "[]");
  } catch {
    return [];
  }
}

export function saveCart(items) {
  if (typeof window === "undefined") return;
  localStorage.setItem(CART_KEY, JSON.stringify(items));
  window.dispatchEvent(new Event("cart-updated"));
}

export function addToCart(product, qty = 1, variantId = "") {
  const cart = getCart();
  const variant = (product.variants || []).find((v) => v.id === variantId);
  const price = variant ? variant.price : product.harga;
  const originalPrice = variant
    ? variant.original_price || variant.price
    : product.original_price || product.harga;
  const availableStock =
    variant?.stock > 0 ? variant.stock : product.stok || 99;

  const idx = cart.findIndex(
    (i) => i.id === product.id && (i.variant_id || "") === (variantId || "")
  );

  if (idx >= 0) {
    cart[idx].qty = Math.min(availableStock, cart[idx].qty + qty);
  } else {
    cart.push({
      id: product.id,
      variant_id: variantId || "",
      variant_name: variant?.name || "",
      slug: product.slug,
      nama: product.nama,
      harga: price,
      original_price: originalPrice,
      berat_gram: product.berat_gram || 500,
      stok: availableStock,
      toko_nama: product.toko_nama,
      foto: product.foto,
      qty,
    });
  }

  saveCart(cart);
  return cart;
}

export function updateCartQty(productId, qty, variantId = "") {
  let cart = getCart();
  const matches = (i) =>
    i.id === productId && (i.variant_id || "") === (variantId || "");

  if (qty <= 0) {
    cart = cart.filter((i) => !matches(i));
  } else {
    cart = cart.map((i) => (matches(i) ? { ...i, qty } : i));
  }

  saveCart(cart);
  return cart;
}

export function clearCart() {
  saveCart([]);
}

const USER_TOKEN_KEY = "gomarket_user_token";
const USER_INFO_KEY = "gomarket_user_info";

export function getUserSession() {
  if (typeof window === "undefined") return { token: "", user: null };
  try {
    const token = localStorage.getItem(USER_TOKEN_KEY) || "";
    const user = JSON.parse(localStorage.getItem(USER_INFO_KEY) || "null");
    return { token, user };
  } catch {
    return { token: "", user: null };
  }
}

export function setUserSession(token, user) {
  if (typeof window === "undefined") return;
  localStorage.setItem(USER_TOKEN_KEY, token);
  localStorage.setItem(USER_INFO_KEY, JSON.stringify(user));
  window.dispatchEvent(new Event("auth-updated"));
}

export function clearUserSession() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(USER_TOKEN_KEY);
  localStorage.removeItem(USER_INFO_KEY);
  window.dispatchEvent(new Event("auth-updated"));
}

const ADMIN_TOKEN_KEY = "gomarket_admin_token";
const ADMIN_INFO_KEY = "gomarket_admin_info";

export function getAdminSession() {
  if (typeof window === "undefined") return { token: "", admin: null };
  try {
    const token = sessionStorage.getItem(ADMIN_TOKEN_KEY) || "";
    const admin = JSON.parse(sessionStorage.getItem(ADMIN_INFO_KEY) || "null");
    return { token, admin };
  } catch {
    return { token: "", admin: null };
  }
}

export function setAdminSession(token, admin) {
  if (typeof window === "undefined") return;
  sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
  sessionStorage.setItem(ADMIN_INFO_KEY, JSON.stringify(admin));
}

export function clearAdminSession() {
  if (typeof window === "undefined") return;
  sessionStorage.removeItem(ADMIN_TOKEN_KEY);
  sessionStorage.removeItem(ADMIN_INFO_KEY);
}

export function formatDateTime(iso) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";

  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function statusLabel(status) {
  const map = {
    PENDING_PAYMENT: {
      text: "Menunggu Pembayaran",
      cls: "badge-warn",
      step: 0,
      desc: "Selesaikan pembayaran agar pesanan segera masuk antrean packing.",
    },
    WAITING_VERIFICATION: {
      text: "Menunggu Verifikasi",
      cls: "badge-info",
      step: 0,
      desc: "Bukti transfer sedang dicek oleh admin.",
    },
    PAID: {
      text: "Belum Di-packing",
      cls: "badge-warn",
      step: 1,
      desc: "Pembayaran lunas. Pesanan masuk antrean gudang dan menunggu di-packing.",
    },
    PROCESSING: {
      text: "Sedang Disiapkan",
      cls: "badge-info",
      step: 2,
      desc: "Pesanan sedang disiapkan dan dikemas oleh tim gudang.",
    },
    SHIPPED: {
      text: "Dalam Pengiriman",
      cls: "badge-info",
      step: 3,
      desc: "Paket sudah diserahkan ke kurir dan sedang dalam perjalanan.",
    },
    DELIVERED: {
      text: "Terkirim ke Tujuan",
      cls: "badge-ok",
      step: 4,
      desc: "Paket telah tiba di alamat tujuan. Silakan konfirmasi jika barang sudah diterima.",
    },
    COMPLETED: {
      text: "Diterima Customer",
      cls: "badge-ok",
      step: 5,
      desc: "Pesanan telah diterima customer. Transaksi selesai.",
    },
    CANCELLED: {
      text: "Dibatalkan",
      cls: "badge-err",
      step: -1,
      desc: "Pesanan dibatalkan.",
    },
  };

  return (
    map[status] || {
      text: status,
      cls: "badge-warn",
      step: 0,
      desc: "",
    }
  );
}
