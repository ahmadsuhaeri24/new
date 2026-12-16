"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  API_URL,
  DEFAULT_PRODUCT_IMAGE,
  clearAdminSession,
  formatDateTime,
  formatRupiah,
  getAdminSession,
  resolveAvatarUrl,
  resolveMediaUrl,
  statusLabel,
} from "../lib/api";
import OrderTracker from "../components/OrderTracker";
import AdminProductsPanel from "../components/AdminProductsPanel";
import AdminSlidersPanel, { getSliderScheduleState } from "../components/AdminSlidersPanel";
import AdminCampaignsPanel from "../components/AdminCampaignsPanel";
import {
  BrandIcon,
  CampaignIcon,
  DashboardIcon,
  DatabaseIcon,
  ExternalIcon,
  LogoutIcon,
  MenuIcon,
  OrdersIcon,
  PlugIcon,
  ProductsIcon,
  RefreshIcon,
  SliderIcon,
  UploadIcon,
  UsersIcon,
} from "../components/AdminIcons";

const ADMIN_ORDER_STATUSES = [
  { value: "PENDING_PAYMENT", label: "Menunggu Pembayaran" },
  { value: "WAITING_VERIFICATION", label: "Menunggu Verifikasi" },
  { value: "PAID", label: "Belum Di-packing (Lunas)" },
  { value: "PROCESSING", label: "Sedang Disiapkan / Packing" },
  { value: "SHIPPED", label: "Dalam Pengiriman (Kurir)" },
  { value: "DELIVERED", label: "Terkirim ke Tujuan" },
  { value: "COMPLETED", label: "Diterima Customer (Selesai)" },
  { value: "CANCELLED", label: "Dibatalkan" },
];

const SECTION_META = {
  overview: {
    title: "Ringkasan Toko",
    subtitle: "Pantau performa penjualan, antrean pesanan, stok produk, dan status sistem.",
  },
  orders: {
    title: "Manajemen Pesanan",
    subtitle: "Kelola pembayaran, proses packing, input nomor resi, dan pelacakan real-time.",
  },
  products: {
    title: "Katalog Produk",
    subtitle: "Tambah, ubah detail & foto produk, atur stok cepat, serta kelola etalase.",
  },
  sliders: {
    title: "Slider Banner Terjadwal",
    subtitle: "Kelola banner promo halaman depan dengan tanggal mulai & otomatis hilang saat berakhir.",
  },
  campaigns: {
    title: "Campaign & Broadcast",
    subtitle: "Kirim promo massal ke pelanggan melalui Email Company (SMTP) dan WhatsApp Gateway.",
  },
  users: {
    title: "Manajemen Pengguna",
    subtitle: "Daftar seluruh akun pembeli dan administrator yang terdaftar di sistem.",
  },
  branding: {
    title: "Identitas & Logo Brand",
    subtitle: "Atur nama toko, slogan, logo header navbar, dan pratinjau tampilan langsung.",
  },
  integrations: {
    title: "Integrasi & Pembayaran",
    subtitle: "Konfigurasi payment gateway, transfer bank manual, ongkir RajaOngkir, dan login Gmail.",
  },
  database: {
    title: "Database MySQL & Sinkronisasi",
    subtitle: "Status koneksi database MySQL dan sinkronisasi data dari tabel legacy blw_*.",
  },
};

export default function AdminDashboardPage() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [adminInfo, setAdminInfo] = useState(null);
  const [tab, setTab] = useState("overview");
  const [integrationTab, setIntegrationTab] = useState("payment");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [savingSettings, setSavingSettings] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [settings, setSettings] = useState(null);
  const [orders, setOrders] = useState([]);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [sliders, setSliders] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [testEmailTo, setTestEmailTo] = useState("");
  const [testWATo, setTestWATo] = useState("");
  const [testingChannel, setTestingChannel] = useState("");
  const [users, setUsers] = useState([]);
  const [dbStats, setDbStats] = useState(null);
  const [syncingLegacy, setSyncingLegacy] = useState(false);

  // Branding logo controls
  const logoFileRef = useRef(null);
  const faviconFileRef = useRef(null);
  const [uploadingFavicon, setUploadingFavicon] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [deletingLogo, setDeletingLogo] = useState(false);
  const [previewLogoErr, setPreviewLogoErr] = useState(false);

  // Orders & Users filters
  const [orderFilter, setOrderFilter] = useState("ALL");
  const [orderSearch, setOrderSearch] = useState("");
  const [liveAdmin, setLiveAdmin] = useState(false);
  const [userSearch, setUserSearch] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState("ALL");

  // Edit Order Modal
  const [editOrder, setEditOrder] = useState(null);
  const [orderForm, setOrderForm] = useState({
    status: "",
    resi: "",
    location: "",
    tracking_title: "",
    note: "",
  });
  const [savingOrder, setSavingOrder] = useState(false);

  const [newBank, setNewBank] = useState({ bank: "", no_rek: "", atas_nama: "" });

  useEffect(() => {
    const { token: tk, admin } = getAdminSession();
    if (!tk) {
      router.replace("/admin/login");
      return;
    }
    setToken(tk);
    setAdminInfo(admin);
  }, [router]);

  const authHeaders = (tk = token) => ({
    "Content-Type": "application/json",
    Authorization: `Bearer ${tk}`,
  });

  const loadAll = async (tk = token, showSpinner = false) => {
    if (!tk) return;
    if (showSpinner) setRefreshing(true);
    const h = { Authorization: `Bearer ${tk}` };
    try {
      const [sRes, oRes, pRes, uRes, cRes, dbRes, slRes, cmRes] = await Promise.all([
        fetch(`${API_URL}/api/admin/settings`, { headers: h, cache: "no-store" }),
        fetch(`${API_URL}/api/admin/orders`, { headers: h, cache: "no-store" }),
        fetch(`${API_URL}/api/admin/products`, { headers: h, cache: "no-store" }),
        fetch(`${API_URL}/api/admin/users`, { headers: h, cache: "no-store" }),
        fetch(`${API_URL}/api/categories`, { cache: "no-store" }),
        fetch(`${API_URL}/api/admin/database/status`, { headers: h, cache: "no-store" }),
        fetch(`${API_URL}/api/admin/sliders`, { headers: h, cache: "no-store" }),
        fetch(`${API_URL}/api/admin/campaigns`, { headers: h, cache: "no-store" }),
      ]);
      if (sRes.status === 401) {
        clearAdminSession();
        router.replace("/admin/login");
        return;
      }
      const [sData, oData, pData, uData, cData, dbData, slData, cmData] =
        await Promise.all([
          sRes.json().catch(() => null),
          oRes.json().catch(() => null),
          pRes.json().catch(() => null),
          uRes.json().catch(() => null),
          cRes.json().catch(() => null),
          dbRes.json().catch(() => null),
          slRes.json().catch(() => null),
          cmRes.json().catch(() => null),
        ]);

      if (!sRes.ok) {
        setErr(
          sData?.error ||
            sData?.message ||
            `Gagal memuat dashboard admin (HTTP ${sRes.status}).`
        );
        setSettings(null);
        setOrders([]);
        setProducts([]);
        setUsers([]);
        setSliders([]);
        setCampaigns([]);
        return;
      }

      setSettings(sData && typeof sData === "object" && !Array.isArray(sData) ? sData : null);
      setOrders(Array.isArray(oData) ? oData : []);
      setProducts(Array.isArray(pData) ? pData : []);
      setUsers(Array.isArray(uData) ? uData : []);
      if (cRes.ok && Array.isArray(cData)) setCategories(cData);
      if (dbRes.ok && dbData && typeof dbData === "object") setDbStats(dbData);
      if (slRes.ok && Array.isArray(slData)) setSliders(slData);
      if (cmRes.ok && Array.isArray(cmData)) setCampaigns(cmData);

      const failed = [oRes, pRes, uRes, cRes, dbRes, slRes, cmRes].find(
        (response) => !response.ok && response.status >= 500
      );
      if (failed) {
        setErr(`Sebagian data admin belum dapat dimuat (HTTP ${failed.status}). Backend sedang bermasalah.`);
      }
    } catch {
      setErr("Gagal memuat data admin. Pastikan backend Go aktif.");
    } finally {
      if (showSpinner) setRefreshing(false);
    }
  };

  useEffect(() => {
    if (!token) return;
    loadAll(token);

    let es = null;
    try {
      es = new EventSource(
        `${API_URL}/api/admin/orders/stream?token=${encodeURIComponent(token)}`
      );
      es.addEventListener("connected", () => setLiveAdmin(true));
      es.addEventListener("order_updated", (evt) => {
        try {
          const updated = JSON.parse(evt.data);
          setOrders((prev) => {
            const idx = prev.findIndex((x) => x.id === updated.id);
            if (idx === -1) return [updated, ...prev];
            const copy = [...prev];
            copy[idx] = updated;
            return copy;
          });
          setEditOrder((curr) => (curr && curr.id === updated.id ? updated : curr));
        } catch {}
      });
      es.onerror = () => setLiveAdmin(false);
    } catch {
      setLiveAdmin(false);
    }

    const interval = setInterval(() => {
      fetch(`${API_URL}/api/admin/orders`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((list) => {
          if (Array.isArray(list)) setOrders(list);
        })
        .catch(() => {});
    }, 6000);

    return () => {
      if (es) es.close();
      clearInterval(interval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  // Derived Executive Metrics
  const overviewStats = useMemo(() => {
    const paidStatuses = new Set(["PAID", "PROCESSING", "SHIPPED", "DELIVERED", "COMPLETED"]);
    const actionStatuses = new Set(["WAITING_VERIFICATION", "PAID", "PROCESSING"]);
    let paidRevenue = 0;
    let paidCount = 0;
    let needActionCount = 0;
    let shippingCount = 0;

    for (const o of orders) {
      if (paidStatuses.has(o.status)) {
        paidRevenue += Number(o.grand_total || 0);
        paidCount++;
      }
      if (actionStatuses.has(o.status)) needActionCount++;
      if (o.status === "SHIPPED" || o.status === "DELIVERED") shippingCount++;
    }

    const activeProducts = products.filter((p) => p.aktif !== false).length;
    const lowStockProducts = [...products]
      .filter((p) => (p.stok || 0) <= 10)
      .sort((a, b) => (a.stok || 0) - (b.stok || 0));
    const buyersCount = users.filter((u) => u.role !== "admin").length;
    const adminsCount = users.length - buyersCount;

    return {
      paidRevenue,
      paidCount,
      needActionCount,
      shippingCount,
      activeProducts,
      lowStockProducts,
      buyersCount,
      adminsCount,
    };
  }, [orders, products, users]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (orderFilter !== "ALL" && o.status !== orderFilter) return false;
      if (q) {
        const hay = `${o.id} ${o.buyer?.nama || ""} ${o.buyer?.no_hp || ""} ${o.shipping?.resi || ""} ${o.shipping?.courier_name || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, orderFilter, orderSearch]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (userRoleFilter !== "ALL" && u.role !== userRoleFilter) return false;
      if (q) {
        const hay = `${u.nama || ""} ${u.email || ""} ${u.no_hp || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [users, userSearch, userRoleFilter]);

  const saveSettings = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!settings) return;
    setMsg("");
    setErr("");
    setSavingSettings(true);
    try {
      const res = await fetch(`${API_URL}/api/admin/settings`, {
        method: "PUT",
        headers: authHeaders(),
        body: JSON.stringify(settings),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(data.error || "Gagal menyimpan pengaturan");
        return;
      }
      setSettings(data);
      setPreviewLogoErr(false);
      window.dispatchEvent(new Event("settings-updated"));
      setMsg("Pengaturan berhasil disimpan dan langsung aktif!");
    } catch {
      setErr("Gagal terhubung ke server saat menyimpan pengaturan.");
    } finally {
      setSavingSettings(false);
    }
  };

  const handleUploadLogo = async (file) => {
    if (!file) return;
    setMsg("");
    setErr("");
    const valid = ["image/png", "image/jpeg", "image/webp", "image/svg+xml"];
    if (!valid.includes(file.type) && !file.name.toLowerCase().endsWith(".svg")) {
      setErr("Format logo harus PNG, JPG, WebP, atau SVG.");
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setErr("Ukuran file logo maksimal 3 MB.");
      return;
    }
    setUploadingLogo(true);
    try {
      const fd = new FormData();
      fd.append("logo", file);
      const res = await fetch(`${API_URL}/api/admin/settings/logo`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Gagal mengunggah logo toko");
      if (data.settings) setSettings(data.settings);
      setPreviewLogoErr(false);
      window.dispatchEvent(new Event("settings-updated"));
      setMsg("Logo brand berhasil diunggah dan langsung tampil di Navbar!");
    } catch (errorObj) {
      setErr(errorObj.message);
    } finally {
      setUploadingLogo(false);
      if (logoFileRef.current) logoFileRef.current.value = "";
    }
  };

  const handleUploadFavicon = async (file) => {
    if (!file) return;
    setMsg("");
    setErr("");
    const valid = ["image/png", "image/jpeg", "image/webp", "image/svg+xml", "image/x-icon", "image/vnd.microsoft.icon"];
    const isICO = file.name.toLowerCase().endsWith(".ico");
    if (!valid.includes(file.type) && !isICO) {
      setErr("Format icon harus PNG, JPG, WebP, SVG, atau ICO.");
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setErr("Ukuran file icon maksimal 3 MB.");
      return;
    }
    setUploadingFavicon(true);
    try {
      const fd = new FormData();
      fd.append("favicon", file);
      const res = await fetch(`${API_URL}/api/admin/settings/favicon`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Gagal mengunggah icon browser");
      if (data.settings) setSettings(data.settings);
      window.dispatchEvent(new Event("settings-updated"));
      setMsg("Icon tab browser berhasil diunggah. Jika belum berubah, refresh browser.");
    } catch (errorObj) {
      setErr(errorObj.message);
    } finally {
      setUploadingFavicon(false);
      if (faviconFileRef.current) faviconFileRef.current.value = "";
    }
  };

  const handleDeleteLogo = async () => {
    setMsg("");
    setErr("");
    setDeletingLogo(true);
    try {
      const res = await fetch(`${API_URL}/api/admin/settings/logo`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Gagal menghapus logo");
      if (data.settings) setSettings(data.settings);
      setPreviewLogoErr(false);
      window.dispatchEvent(new Event("settings-updated"));
      setMsg("Logo custom dihapus. Navbar kembali ke ikon default.");
    } catch (errorObj) {
      setErr(errorObj.message);
    } finally {
      setDeletingLogo(false);
    }
  };

  const addManualBank = () => {
    if (!newBank.bank || !newBank.no_rek || !newBank.atas_nama) return;
    setSettings({
      ...settings,
      manual: {
        ...settings.manual,
        banks: [
          ...(settings.manual?.banks || []),
          { ...newBank, id: "bank-" + Date.now(), aktif: true },
        ],
      },
    });
    setNewBank({ bank: "", no_rek: "", atas_nama: "" });
  };

  const removeManualBank = (id) => {
    setSettings({
      ...settings,
      manual: {
        ...settings.manual,
        banks: (settings.manual?.banks || []).filter((b) => b.id !== id),
      },
    });
  };

  const updateOrderStatus = async (id, payload) => {
    setErr("");
    const res = await fetch(`${API_URL}/api/admin/orders/${id}`, {
      method: "PATCH",
      headers: authHeaders(),
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const updated = await res.json();
      setOrders((prev) => prev.map((o) => (o.id === id ? updated : o)));
      setEditOrder((curr) => (curr && curr.id === id ? updated : curr));
      setMsg(`Pesanan ${id} diperbarui ke "${statusLabel(updated.status).text}".`);
      return updated;
    } else {
      const d = await res.json().catch(() => ({}));
      setErr(d.error || "Gagal memperbarui pesanan");
      return null;
    }
  };

  const openOrderModal = (order, presetStatus = "") => {
    setEditOrder(order);
    setOrderForm({
      status: presetStatus || order.status,
      resi: order.shipping?.resi || "",
      location: "",
      tracking_title: "",
      note: "",
    });
  };

  const handleSaveOrderModal = async (e) => {
    e.preventDefault();
    if (!editOrder) return;
    setSavingOrder(true);
    try {
      const updated = await updateOrderStatus(editOrder.id, {
        status: orderForm.status,
        resi: orderForm.resi,
        location: orderForm.location,
        tracking_title: orderForm.tracking_title,
        note: orderForm.note,
      });
      if (updated) {
        setOrderForm((prev) => ({
          ...prev,
          location: "",
          tracking_title: "",
          note: "",
        }));
      }
    } finally {
      setSavingOrder(false);
    }
  };

  const handleSyncLegacy = async (overwrite = false) => {
    setSyncingLegacy(true);
    setMsg("");
    setErr("");
    try {
      const res = await fetch(`${API_URL}/api/admin/database/sync-legacy`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ overwrite }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal sinkronisasi data blw_*");
      setMsg(data.message || "Sinkronisasi data selesai.");
      await loadAll(token);
    } catch (e) {
      setErr(e.message);
    } finally {
      setSyncingLegacy(false);
    }
  };

  const handleTestChannel = async (channel, recipient) => {
    if (!recipient || !recipient.trim()) {
      setErr(
        channel === "email"
          ? "Masukkan alamat email tujuan untuk uji kirim."
          : "Masukkan nomor WhatsApp tujuan (mis. 0812xxxx) untuk uji kirim."
      );
      return;
    }
    setMsg("");
    setErr("");
    setTestingChannel(channel);
    try {
      // Simpan pengaturan terbaru dulu agar test langsung memakai konfigurasi yang baru diketik
      const saveRes = await fetch(`${API_URL}/api/admin/settings`, {
        method: "PUT",
        headers: authHeaders(),
        body: JSON.stringify(settings),
      });
      if (saveRes.ok) {
        setSettings(await saveRes.json());
      }
      const res = await fetch(`${API_URL}/api/admin/campaigns/test`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ channel, recipient: recipient.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Uji kirim gagal");
      setMsg(data.message || "Uji kirim berhasil!");
    } catch (e) {
      setErr(e.message);
    } finally {
      setTestingChannel("");
    }
  };

  const selectTab = (nextTab) => {
    setTab(nextTab);
    setSidebarOpen(false);
    setMsg("");
    setErr("");
  };

  if (!token) return null;

  const liveSlidersCount = sliders.filter(
    (sl) => getSliderScheduleState(sl, Date.now()).code === "LIVE"
  ).length;
  const storeTitle = settings?.store_name || "BEDILER INDONESIA";
  const resolvedBrandLogo =
    settings?.store_logo && !previewLogoErr
      ? resolveMediaUrl(settings.store_logo, "")
      : "";
  const activeSection = SECTION_META[tab] || SECTION_META.overview;

  return (
    <div className="admin-shell">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="admin-sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* LEFT SIDEBAR */}
      <aside className={`admin-sidebar ${sidebarOpen ? "open" : ""}`}>
        <div className="admin-sidebar-brand">
          <div className="admin-sidebar-brand-main">
            {resolvedBrandLogo ? (
              <img
                src={resolvedBrandLogo}
                alt={storeTitle}
                className="admin-sidebar-logo-img"
                onError={() => setPreviewLogoErr(true)}
              />
            ) : (
              <span className="brand-mark" style={{ flexShrink: 0 }} />
            )}
            <div style={{ minWidth: 0 }}>
              <div className="admin-sidebar-title">{storeTitle}</div>
              <div className="admin-sidebar-sub">Admin Console</div>
            </div>
          </div>
          <button
            type="button"
            className="admin-sidebar-close"
            onClick={() => setSidebarOpen(false)}
            aria-label="Tutup menu"
          >
            ✕
          </button>
        </div>

        <nav className="admin-sidebar-nav" aria-label="Navigasi Admin">
          <div className="admin-nav-group">MENU UTAMA</div>

          <button
            type="button"
            className={`admin-nav-item ${tab === "overview" ? "active" : ""}`}
            onClick={() => selectTab("overview")}
          >
            <DashboardIcon size={18} />
            <span className="admin-nav-label">Ringkasan</span>
          </button>

          <button
            type="button"
            className={`admin-nav-item ${tab === "orders" ? "active" : ""}`}
            onClick={() => selectTab("orders")}
          >
            <OrdersIcon size={18} />
            <span className="admin-nav-label">Pesanan</span>
            <span
              className={`admin-nav-badge ${
                overviewStats.needActionCount > 0 ? "highlight" : ""
              }`}
            >
              {orders.length}
            </span>
          </button>

          <button
            type="button"
            className={`admin-nav-item ${tab === "products" ? "active" : ""}`}
            onClick={() => selectTab("products")}
          >
            <ProductsIcon size={18} />
            <span className="admin-nav-label">Katalog Produk</span>
            <span className="admin-nav-badge">{products.length}</span>
          </button>

          <button
            type="button"
            className={`admin-nav-item ${tab === "sliders" ? "active" : ""}`}
            onClick={() => selectTab("sliders")}
          >
            <SliderIcon size={18} />
            <span className="admin-nav-label">Slider Banner</span>
            <span className="admin-nav-badge">{liveSlidersCount}/{sliders.length}</span>
          </button>

          <button
            type="button"
            className={`admin-nav-item ${tab === "campaigns" ? "active" : ""}`}
            onClick={() => selectTab("campaigns")}
          >
            <CampaignIcon size={18} />
            <span className="admin-nav-label">Campaign &amp; Blast</span>
            <span className="admin-nav-badge">{campaigns.length}</span>
          </button>

          <button
            type="button"
            className={`admin-nav-item ${tab === "users" ? "active" : ""}`}
            onClick={() => selectTab("users")}
          >
            <UsersIcon size={18} />
            <span className="admin-nav-label">Pengguna</span>
            <span className="admin-nav-badge">{users.length}</span>
          </button>

          <div className="admin-nav-group" style={{ marginTop: 18 }}>
            PENGATURAN &amp; SISTEM
          </div>

          <button
            type="button"
            className={`admin-nav-item ${tab === "branding" ? "active" : ""}`}
            onClick={() => selectTab("branding")}
          >
            <BrandIcon size={18} />
            <span className="admin-nav-label">Identitas &amp; Logo</span>
          </button>

          <button
            type="button"
            className={`admin-nav-item ${tab === "integrations" ? "active" : ""}`}
            onClick={() => selectTab("integrations")}
          >
            <PlugIcon size={18} />
            <span className="admin-nav-label">Integrasi &amp; Bayar</span>
          </button>

          <button
            type="button"
            className={`admin-nav-item ${tab === "database" ? "active" : ""}`}
            onClick={() => selectTab("database")}
          >
            <DatabaseIcon size={18} />
            <span className="admin-nav-label">Database MySQL</span>
            {dbStats?.connected && <span className="admin-nav-dot" />}
          </button>
        </nav>

        <div className="admin-sidebar-footer">
          <Link href="/" target="_blank" className="admin-storefront-link">
            <span>Lihat Etalase Toko</span>
            <ExternalIcon size={15} />
          </Link>

          <div className="admin-profile-card">
            <div className="admin-profile-avatar">
              {(adminInfo?.nama || adminInfo?.email || "A").charAt(0).toUpperCase()}
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div className="admin-profile-name">
                {adminInfo?.nama || "Super Admin"}
              </div>
              <div className="admin-profile-email">{adminInfo?.email}</div>
            </div>
            <button
              type="button"
              className="admin-logout-icon-btn"
              title="Keluar Admin"
              onClick={() => {
                clearAdminSession();
                router.replace("/admin/login");
              }}
            >
              <LogoutIcon size={16} />
            </button>
          </div>
        </div>
      </aside>

      {/* MAIN WORKSPACE */}
      <div className="admin-main">
        {/* STICKY TOPBAR */}
        <header className="admin-topbar">
          <div className="admin-topbar-left">
            <button
              type="button"
              className="admin-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Buka menu navigasi"
            >
              <MenuIcon size={20} />
            </button>
            <div>
              <h1 className="admin-topbar-title">{activeSection.title}</h1>
              <p className="admin-topbar-sub">{activeSection.subtitle}</p>
            </div>
          </div>

          <div className="admin-topbar-right">
            {dbStats && (
              <button
                type="button"
                className={`live-pill admin-status-btn ${dbStats.connected ? "connected" : ""}`}
                onClick={() => selectTab("database")}
                title="Klik untuk detail koneksi database"
              >
                <span className="live-dot" />
                <span>
                  {dbStats.driver === "mysql"
                    ? `MySQL: ${dbStats.database}`
                    : "JSON Lokal"}
                </span>
              </button>
            )}

            <span className={`live-pill ${liveAdmin ? "connected" : ""}`}>
              <span className="live-dot" />
              <span>{liveAdmin ? "Live Sync" : "Auto Sync"}</span>
            </span>

            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => loadAll(token, true)}
              disabled={refreshing}
              title="Muat ulang data terbaru"
            >
              <RefreshIcon size={14} />
              <span>{refreshing ? "Memuat..." : "Refresh"}</span>
            </button>

            {(tab === "branding" || tab === "integrations") && settings && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={saveSettings}
                disabled={savingSettings}
              >
                {savingSettings ? "Menyimpan..." : "Simpan Perubahan"}
              </button>
            )}
          </div>
        </header>

        {/* CONTENT BODY */}
        <div className="admin-content">
          {msg && (
            <div className="alert alert-ok admin-alert-dismiss">
              <span>{msg}</span>
              <button type="button" onClick={() => setMsg("")} aria-label="Tutup pesan">
                ✕
              </button>
            </div>
          )}
          {err && (
            <div className="alert alert-err admin-alert-dismiss">
              <span>{err}</span>
              <button type="button" onClick={() => setErr("")} aria-label="Tutup pesan">
                ✕
              </button>
            </div>
          )}

          {/* ===================================================== */}
          {/* SECTION 1: RINGKASAN (OVERVIEW DASHBOARD)             */}
          {/* ===================================================== */}
          {tab === "overview" && (
            <div className="admin-stack">
              {/* Executive KPI Strip */}
              <div className="admin-kpi-grid">
                <div className="admin-kpi-card admin-kpi-accent">
                  <div className="admin-kpi-label">Pendapatan Terkonfirmasi</div>
                  <div className="admin-kpi-val" style={{ color: "var(--go-green-dark)" }}>
                    {formatRupiah(overviewStats.paidRevenue)}
                  </div>
                  <div className="admin-kpi-sub">
                    Dari <strong>{overviewStats.paidCount}</strong> pesanan lunas/selesai
                  </div>
                </div>

                <div
                  className="admin-kpi-card admin-kpi-clickable"
                  onClick={() => selectTab("orders")}
                >
                  <div className="admin-kpi-label">Perlu Diproses</div>
                  <div
                    className="admin-kpi-val"
                    style={{
                      color:
                        overviewStats.needActionCount > 0 ? "#d97706" : "var(--go-dark)",
                    }}
                  >
                    {overviewStats.needActionCount}
                  </div>
                  <div className="admin-kpi-sub">
                    Total {orders.length} pesanan &bull; {overviewStats.shippingCount} dikirim
                  </div>
                </div>

                <div
                  className="admin-kpi-card admin-kpi-clickable"
                  onClick={() => selectTab("products")}
                >
                  <div className="admin-kpi-label">Katalog Produk</div>
                  <div className="admin-kpi-val">{products.length}</div>
                  <div className="admin-kpi-sub">
                    <strong style={{ color: "var(--ok-text)" }}>
                      {overviewStats.activeProducts} Aktif
                    </strong>{" "}
                    &bull; {overviewStats.lowStockProducts.length} stok menipis
                  </div>
                </div>

                <div
                  className="admin-kpi-card admin-kpi-clickable"
                  onClick={() => selectTab("users")}
                >
                  <div className="admin-kpi-label">Pengguna Terdaftar</div>
                  <div className="admin-kpi-val">{users.length}</div>
                  <div className="admin-kpi-sub">
                    {overviewStats.buyersCount} pembeli &bull; {overviewStats.adminsCount} admin
                  </div>
                </div>
              </div>

              {/* 2-Column Overview Grid */}
              <div className="admin-overview-grid">
                {/* Recent Orders Card */}
                <div className="card card-pad">
                  <div className="admin-card-header-row">
                    <div>
                      <h2 className="section-title" style={{ marginBottom: 2 }}>
                        Pesanan Terbaru
                      </h2>
                      <p style={{ fontSize: "0.82rem", color: "var(--go-subtle)" }}>
                        Update status pesanan langsung dari sini atau buka tab Pesanan.
                      </p>
                    </div>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => selectTab("orders")}
                    >
                      Lihat Semua &rarr;
                    </button>
                  </div>

                  {orders.length === 0 ? (
                    <div className="admin-empty-box">Belum ada pesanan masuk.</div>
                  ) : (
                    <div className="table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>Invoice</th>
                            <th>Pembeli</th>
                            <th>Total</th>
                            <th>Status</th>
                            <th style={{ textAlign: "right" }}>Aksi</th>
                          </tr>
                        </thead>
                        <tbody>
                          {orders.slice(0, 6).map((o) => {
                            const st = statusLabel(o.status);
                            return (
                              <tr key={o.id}>
                                <td>
                                  <div style={{ fontWeight: 800, color: "var(--go-dark)" }}>
                                    {o.id}
                                  </div>
                                  <div style={{ fontSize: "0.74rem", color: "var(--go-subtle)" }}>
                                    {formatDateTime(o.created_at)}
                                  </div>
                                </td>
                                <td>
                                  <div style={{ fontWeight: 700 }}>{o.buyer?.nama}</div>
                                  <div style={{ fontSize: "0.76rem", color: "var(--go-subtle)" }}>
                                    {o.shipping?.courier_name} {o.shipping?.service}
                                  </div>
                                </td>
                                <td>
                                  <strong style={{ color: "var(--go-green-dark)" }}>
                                    {formatRupiah(o.grand_total)}
                                  </strong>
                                </td>
                                <td>
                                  <span className={`badge ${st.cls}`}>{st.text}</span>
                                </td>
                                <td style={{ textAlign: "right" }}>
                                  <button
                                    type="button"
                                    className="btn btn-outline btn-sm"
                                    onClick={() => openOrderModal(o)}
                                  >
                                    Kelola
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Right Column: System Health + Low Stock */}
                <div className="admin-stack">
                  <div className="card card-pad">
                    <div className="admin-card-header-row">
                      <h2 className="section-title" style={{ marginBottom: 0 }}>
                        Status Integrasi
                      </h2>
                      <button
                        type="button"
                        className="btn-inline-link"
                        onClick={() => selectTab("integrations")}
                      >
                        Atur &rarr;
                      </button>
                    </div>
                    <div className="sys-checklist">
                      <div className="sys-check-row">
                        <span>Database MySQL</span>
                        <span className={`badge ${dbStats?.connected ? "badge-ok" : "badge-err"}`}>
                          {dbStats?.connected ? "Terhubung" : "Offline"}
                        </span>
                      </div>
                      <div className="sys-check-row">
                        <span>Slider Banner Tayang</span>
                        <span
                          className={`badge ${liveSlidersCount > 0 ? "badge-ok" : "badge-warn"}`}
                          style={{ cursor: "pointer" }}
                          onClick={() => selectTab("sliders")}
                        >
                          {liveSlidersCount} Tayang / {sliders.length} Total
                        </span>
                      </div>
                      <div className="sys-check-row">
                        <span>Login Gmail / Google</span>
                        <span
                          className={`badge ${
                            settings?.google_oauth?.enabled ? "badge-ok" : "badge-warn"
                          }`}
                        >
                          {settings?.google_oauth?.enabled
                            ? settings?.google_oauth?.client_id
                              ? "Live OAuth"
                              : "Mode Demo"
                            : "Nonaktif"}
                        </span>
                      </div>
                      <div className="sys-check-row">
                        <span>Ongkir RajaOngkir</span>
                        <span
                          className={`badge ${
                            settings?.rajaongkir?.api_key ? "badge-ok" : "badge-info"
                          }`}
                        >
                          {settings?.rajaongkir?.api_key ? "API Terpasang" : "Database Wilayah"}
                        </span>
                      </div>
                      <div className="sys-check-row">
                        <span>Midtrans Snap</span>
                        <span
                          className={`badge ${
                            settings?.midtrans?.enabled ? "badge-ok" : "badge-warn"
                          }`}
                        >
                          {settings?.midtrans?.enabled ? "Aktif" : "Nonaktif"}
                        </span>
                      </div>
                      <div className="sys-check-row">
                        <span>Xendit Invoice</span>
                        <span
                          className={`badge ${
                            settings?.xendit?.enabled ? "badge-ok" : "badge-warn"
                          }`}
                        >
                          {settings?.xendit?.enabled ? "Aktif" : "Nonaktif"}
                        </span>
                      </div>
                      <div className="sys-check-row">
                        <span>Email Company (SMTP)</span>
                        <span
                          className={`badge ${
                            settings?.smtp?.enabled && settings?.smtp?.host
                              ? "badge-ok"
                              : "badge-warn"
                          }`}
                        >
                          {settings?.smtp?.enabled && settings?.smtp?.host ? "Siap Kirim" : "Belum Aktif"}
                        </span>
                      </div>
                      <div className="sys-check-row">
                        <span>WhatsApp Gateway</span>
                        <span
                          className={`badge ${
                            settings?.wa_gateway?.enabled &&
                            (settings?.wa_gateway?.api_key || settings?.wa_gateway?.device_id)
                              ? "badge-ok"
                              : "badge-warn"
                          }`}
                        >
                          {settings?.wa_gateway?.enabled &&
                          (settings?.wa_gateway?.api_key || settings?.wa_gateway?.device_id)
                            ? (settings?.wa_gateway?.provider || "WA").toUpperCase()
                            : "Belum Aktif"}
                        </span>
                      </div>
                      <div className="sys-check-row">
                        <span>Transfer Bank Manual</span>
                        <span
                          className={`badge ${
                            settings?.manual?.enabled ? "badge-ok" : "badge-warn"
                          }`}
                        >
                          {settings?.manual?.enabled
                            ? `${settings?.manual?.banks?.length || 0} Rekening`
                            : "Nonaktif"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="card card-pad">
                    <div className="admin-card-header-row">
                      <h2 className="section-title" style={{ marginBottom: 0 }}>
                        Stok Menipis (&le; 10)
                      </h2>
                      <button
                        type="button"
                        className="btn-inline-link"
                        onClick={() => selectTab("products")}
                      >
                        Katalog &rarr;
                      </button>
                    </div>
                    {overviewStats.lowStockProducts.length === 0 ? (
                      <p style={{ fontSize: "0.84rem", color: "var(--ok-text)", fontWeight: 600 }}>
                        Semua stok produk dalam kondisi aman (&gt; 10 unit).
                      </p>
                    ) : (
                      <div className="low-stock-list">
                        {overviewStats.lowStockProducts.slice(0, 5).map((p) => (
                          <div key={p.id} className="low-stock-item">
                            <img
                              src={resolveMediaUrl(p.foto, DEFAULT_PRODUCT_IMAGE)}
                              alt={p.nama}
                              className="low-stock-thumb"
                              onError={(e) => {
                                e.currentTarget.src = DEFAULT_PRODUCT_IMAGE;
                              }}
                            />
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <div className="low-stock-name">{p.nama}</div>
                              <div style={{ fontSize: "0.75rem", color: "var(--go-subtle)" }}>
                                {p.kategori} &bull; {formatRupiah(p.harga)}
                              </div>
                            </div>
                            <span
                              className={`badge ${
                                p.stok <= 0 ? "badge-err" : "badge-warn"
                              }`}
                            >
                              {p.stok <= 0 ? "Habis" : `${p.stok} unit`}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ===================================================== */}
          {/* SECTION 2: PESANAN                                    */}
          {/* ===================================================== */}
          {tab === "orders" && (
            <div className="card card-pad">
              <div className="admin-toolbar">
                <div className="admin-search-box">
                  <span style={{ color: "var(--go-subtle)", fontWeight: 700 }}>⌕</span>
                  <input
                    placeholder="Cari No. Invoice, nama pembeli, HP, kurir, atau resi..."
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                  />
                  {orderSearch && (
                    <button
                      type="button"
                      className="clear-mini-btn"
                      onClick={() => setOrderSearch("")}
                    >
                      ✕
                    </button>
                  )}
                </div>
                <span style={{ fontSize: "0.82rem", color: "var(--go-subtle)", fontWeight: 600 }}>
                  Menampilkan <strong>{filteredOrders.length}</strong> dari {orders.length} pesanan
                </span>
              </div>

              <div className="order-filter-tabs" style={{ marginBottom: 16 }}>
                {[
                  { key: "ALL", label: "Semua" },
                  { key: "PENDING_PAYMENT", label: "Menunggu Bayar" },
                  { key: "WAITING_VERIFICATION", label: "Verifikasi" },
                  { key: "PAID", label: "Belum Di-packing" },
                  { key: "PROCESSING", label: "Sedang Disiapkan" },
                  { key: "SHIPPED", label: "Dikirim" },
                  { key: "DELIVERED", label: "Terkirim" },
                  { key: "COMPLETED", label: "Diterima" },
                ].map((f) => {
                  const cnt =
                    f.key === "ALL"
                      ? orders.length
                      : orders.filter((x) => x.status === f.key).length;
                  return (
                    <button
                      key={f.key}
                      type="button"
                      className={`filter-chip ${orderFilter === f.key ? "active" : ""}`}
                      onClick={() => setOrderFilter(f.key)}
                    >
                      <span>{f.label}</span>
                      <span className="filter-chip-count">{cnt}</span>
                    </button>
                  );
                })}
              </div>

              {filteredOrders.length === 0 ? (
                <div className="admin-empty-box">
                  <p style={{ fontWeight: 700 }}>Tidak ada pesanan yang cocok.</p>
                </div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Invoice</th>
                        <th>Pembeli</th>
                        <th>Kurir &amp; Resi</th>
                        <th>Metode &amp; Total</th>
                        <th>Status Saat Ini</th>
                        <th>Update Tahap Cepat</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredOrders.map((o) => {
                        const st = statusLabel(o.status);
                        return (
                          <tr key={o.id}>
                            <td>
                              <Link
                                href={`/order/${o.id}`}
                                target="_blank"
                                style={{ fontWeight: 800, color: "var(--go-green-dark)" }}
                              >
                                {o.id}
                              </Link>
                              <div style={{ fontSize: "0.74rem", color: "var(--go-subtle)" }}>
                                {formatDateTime(o.created_at)}
                              </div>
                            </td>
                            <td>
                              <div>
                                <strong>{o.buyer?.nama}</strong>
                              </div>
                              <div style={{ fontSize: "0.78rem", color: "var(--go-subtle)" }}>
                                {o.buyer?.no_hp || "-"}
                              </div>
                            </td>
                            <td>
                              <div>
                                {o.shipping?.courier_name} {o.shipping?.service}
                              </div>
                              {o.shipping?.resi ? (
                                <div style={{ fontSize: "0.78rem", color: "var(--ok-text)" }}>
                                  Resi: <strong>{o.shipping.resi}</strong>
                                </div>
                              ) : (
                                <div style={{ fontSize: "0.76rem", color: "var(--go-subtle)" }}>
                                  Belum ada resi
                                </div>
                              )}
                            </td>
                            <td>
                              <strong>{formatRupiah(o.grand_total)}</strong> (
                              {(o.payment?.method || "").toUpperCase()})
                              {o.payment?.manual_proof && (
                                <div style={{ fontSize: "0.78rem", color: "var(--info-text)" }}>
                                  Bukti: {o.payment.manual_proof.nama_pengirim} (
                                  {o.payment.manual_proof.bank_asal})
                                </div>
                              )}
                            </td>
                            <td>
                              <span className={`badge ${st.cls}`}>{st.text}</span>
                            </td>
                            <td>
                              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                                {(o.status === "PENDING_PAYMENT" ||
                                  o.status === "WAITING_VERIFICATION") && (
                                  <button
                                    type="button"
                                    className="btn btn-primary btn-sm"
                                    onClick={() =>
                                      updateOrderStatus(o.id, {
                                        status: "PAID",
                                        payment_status: "PAID",
                                      })
                                    }
                                  >
                                    Konfirmasi Lunas
                                  </button>
                                )}

                                {o.status === "PAID" && (
                                  <button
                                    type="button"
                                    className="btn btn-primary btn-sm"
                                    onClick={() =>
                                      updateOrderStatus(o.id, { status: "PROCESSING" })
                                    }
                                  >
                                    Mulai Packing
                                  </button>
                                )}

                                {o.status === "PROCESSING" && (
                                  <button
                                    type="button"
                                    className="btn btn-primary btn-sm"
                                    onClick={() => openOrderModal(o, "SHIPPED")}
                                  >
                                    Kirim + Resi
                                  </button>
                                )}

                                {o.status === "SHIPPED" && (
                                  <button
                                    type="button"
                                    className="btn btn-primary btn-sm"
                                    onClick={() =>
                                      updateOrderStatus(o.id, { status: "DELIVERED" })
                                    }
                                  >
                                    Tandai Terkirim
                                  </button>
                                )}

                                {o.status === "DELIVERED" && (
                                  <button
                                    type="button"
                                    className="btn btn-primary btn-sm"
                                    onClick={() =>
                                      updateOrderStatus(o.id, { status: "COMPLETED" })
                                    }
                                  >
                                    Selesaikan
                                  </button>
                                )}

                                <button
                                  type="button"
                                  className="btn btn-outline btn-sm"
                                  onClick={() => openOrderModal(o)}
                                >
                                  Kelola / Log
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* ===================================================== */}
          {/* SECTION 3: PRODUK                                     */}
          {/* ===================================================== */}
          {tab === "products" && (
            <AdminProductsPanel
              products={products}
              categories={categories}
              token={token}
              onProductsChange={setProducts}
              onNotify={(m) => {
                setErr("");
                setMsg(m);
              }}
              onError={(e) => {
                setMsg("");
                setErr(e);
              }}
            />
          )}

          {/* ===================================================== */}
          {/* SECTION 3B: SLIDER BANNER TERJADWAL                   */}
          {/* ===================================================== */}
          {tab === "sliders" && (
            <AdminSlidersPanel
              sliders={sliders}
              token={token}
              onSlidersChange={setSliders}
              onNotify={(m) => {
                setErr("");
                setMsg(m);
              }}
              onError={(e) => {
                setMsg("");
                setErr(e);
              }}
            />
          )}

          {/* ===================================================== */}
          {/* SECTION 3C: CAMPAIGN & BROADCAST (EMAIL + WA)         */}
          {/* ===================================================== */}
          {tab === "campaigns" && (
            <AdminCampaignsPanel
              campaigns={campaigns}
              settings={settings}
              token={token}
              onCampaignsChange={setCampaigns}
              onOpenIntegration={(sub) => {
                setIntegrationTab(sub);
                setTab("integrations");
              }}
              onNotify={(m) => {
                setErr("");
                setMsg(m);
              }}
              onError={(e) => {
                setMsg("");
                setErr(e);
              }}
            />
          )}

          {/* ===================================================== */}
          {/* SECTION 4: PENGGUNA                                   */}
          {/* ===================================================== */}
          {tab === "users" && (
            <div className="card card-pad">
              <div className="admin-toolbar">
                <div className="admin-search-box">
                  <span style={{ color: "var(--go-subtle)", fontWeight: 700 }}>⌕</span>
                  <input
                    placeholder="Cari nama, email, atau nomor HP pengguna..."
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                  />
                </div>
                <div className="admin-toolbar-filters">
                  {[
                    { key: "ALL", label: `Semua (${users.length})` },
                    { key: "user", label: `Pembeli (${overviewStats.buyersCount})` },
                    { key: "admin", label: `Admin (${overviewStats.adminsCount})` },
                  ].map((r) => (
                    <button
                      key={r.key}
                      type="button"
                      className={`filter-chip ${userRoleFilter === r.key ? "active" : ""}`}
                      onClick={() => setUserRoleFilter(r.key)}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Pengguna</th>
                      <th>Email</th>
                      <th>No. HP</th>
                      <th>Role</th>
                      <th>Metode Daftar</th>
                      <th>Bergabung</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredUsers.map((u) => {
                      const av = resolveAvatarUrl(u.avatar);
                      return (
                        <tr key={u.id}>
                          <td>
                            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                              <span className="user-avatar" style={{ width: 34, height: 34 }}>
                                {av ? (
                                  <img
                                    src={av}
                                    alt={u.nama}
                                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                                  />
                                ) : (
                                  (u.nama || "U").charAt(0).toUpperCase()
                                )}
                              </span>
                              <strong>{u.nama}</strong>
                            </div>
                          </td>
                          <td>{u.email}</td>
                          <td>{u.no_hp || "-"}</td>
                          <td>
                            <span className={`badge ${u.role === "admin" ? "badge-err" : "badge-ok"}`}>
                              {u.role.toUpperCase()}
                            </span>
                          </td>
                          <td>
                            <span
                              className={`badge ${
                                u.auth_provider === "google" ? "badge-info" : "badge-warn"
                              }`}
                            >
                              {u.auth_provider === "google" ? "Gmail / Google" : "Email Manual"}
                            </span>
                          </td>
                          <td style={{ fontSize: "0.8rem", color: "var(--go-subtle)" }}>
                            {formatDateTime(u.created_at)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ===================================================== */}
          {/* SECTION 5: IDENTITAS & LOGO BRAND                     */}
          {/* ===================================================== */}
          {tab === "branding" && settings && (
            <form onSubmit={saveSettings} className="admin-stack">
              <div className="card card-pad">
                {/* Live Navbar Preview */}
                <div className="brand-preview-box">
                  <div className="brand-preview-label">Pratinjau Langsung Header Navbar</div>
                  <div className="brand-preview-navbar">
                    <div className="brand">
                      {settings.store_logo && !previewLogoErr ? (
                        <img
                          src={resolveMediaUrl(settings.store_logo, "")}
                          alt={settings.store_name || "Logo"}
                          className="brand-logo-img"
                          style={{ height: `${settings.logo_height || 36}px` }}
                          onError={() => setPreviewLogoErr(true)}
                        />
                      ) : (
                        <span className="brand-mark" />
                      )}
                      {(!settings.hide_store_name || !settings.store_logo || previewLogoErr) && (
                        <span className="brand-text">
                          {settings.store_name || "Nama Toko"}
                        </span>
                      )}
                    </div>
                    <div className="brand-preview-nav-dummy">
                      <span>Beranda</span>
                      <span>Pesanan Saya</span>
                      <span className="brand-preview-cart-dummy">Keranjang</span>
                    </div>
                  </div>
                </div>

                <div className="brand-editor-grid">
                  {/* Left: Logo Manager */}
                  <div className="brand-logo-controls">
                    <label className="brand-sublabel">Logo Brand (PNG, JPG, WebP, SVG)</label>
                    <div className="brand-logo-actions">
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={uploadingLogo}
                        onClick={() => logoFileRef.current?.click()}
                      >
                        <UploadIcon size={14} />
                        <span>{uploadingLogo ? "Mengunggah..." : "Upload / Ganti Logo"}</span>
                      </button>
                      {settings.store_logo && (
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          disabled={deletingLogo}
                          onClick={handleDeleteLogo}
                        >
                          {deletingLogo ? "Menghapus..." : "Hapus Logo"}
                        </button>
                      )}
                      <input
                        ref={logoFileRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/svg+xml"
                        style={{ display: "none" }}
                        onChange={(e) => handleUploadLogo(e.target.files?.[0])}
                      />
                    </div>
                    <div style={{ fontSize: "0.76rem", color: "var(--go-subtle)", marginTop: 6 }}>
                      Disarankan PNG atau SVG transparan (maks. 3 MB). Jika kosong, otomatis memakai ikon lingkaran hijau bawaan.
                    </div>

                    <div className="form-group" style={{ marginTop: 14, marginBottom: 14 }}>
                      <label>Atau URL / Path Logo Manual</label>
                      <input
                        className="input"
                        placeholder="https://... atau /uploads/brand/..."
                        value={settings.store_logo || ""}
                        onChange={(e) => {
                          setPreviewLogoErr(false);
                          setSettings({ ...settings, store_logo: e.target.value });
                        }}
                      />
                    </div>

                    <div className="form-group" style={{ marginBottom: 14 }}>
                      <label>Icon Tab Browser (Favicon)</label>
                      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginTop: 6 }}>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          disabled={uploadingFavicon}
                          onClick={() => faviconFileRef.current?.click()}
                        >
                          <UploadIcon size={14} />
                          <span>{uploadingFavicon ? "Mengunggah icon..." : settings.favicon_url ? "Ganti Icon" : "Upload Icon"}</span>
                        </button>
                        {settings.favicon_url && (
                          <span style={{ fontSize: "0.76rem", color: "var(--go-subtle)" }}>Icon sudah dipilih</span>
                        )}
                        <input
                          ref={faviconFileRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/svg+xml,image/x-icon,.ico"
                          style={{ display: "none" }}
                          onChange={(e) => handleUploadFavicon(e.target.files?.[0])}
                        />
                      </div>
                      <div style={{ fontSize: "0.76rem", color: "var(--go-subtle)", marginTop: 7, lineHeight: 1.5 }}>
                        Klik Upload Icon untuk memilih gambar dari komputer. Format PNG, JPG, WebP, SVG, atau ICO; maksimal 3 MB. Disarankan gambar persegi 64 × 64 px.
                      </div>
                      <div className="form-group" style={{ marginTop: 12, marginBottom: 10 }}>
                        <label>Atau masukkan URL / Path secara manual</label>
                        <input
                          className="input"
                          placeholder="/uploads/brand/favicon.png atau https://..."
                          value={settings.favicon_url || ""}
                          onChange={(e) => setSettings({ ...settings, favicon_url: e.target.value })}
                        />
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 8 }}>
                        <img
                          src={resolveMediaUrl(settings.favicon_url || "/icon.svg")}
                          alt="Pratinjau favicon"
                          width="40"
                          height="40"
                          style={{ objectFit: "contain", border: "1px solid var(--go-border)", borderRadius: 8, padding: 4, background: "#fff" }}
                          onError={(e) => { e.currentTarget.src = "/icon.svg"; }}
                        />
                        <span style={{ fontSize: "0.78rem", color: "var(--go-subtle)" }}>Pratinjau icon tab browser</span>
                      </div>
                    </div>

                    <div className="form-group" style={{ marginBottom: 14 }}>
                      <label>
                        Tinggi Logo di Navbar: <strong>{settings.logo_height || 36} px</strong>
                      </label>
                      <input
                        type="range"
                        min={24}
                        max={56}
                        step={2}
                        value={settings.logo_height || 36}
                        onChange={(e) =>
                          setSettings({ ...settings, logo_height: Number(e.target.value) })
                        }
                        style={{ width: "100%", accentColor: "var(--go-green)" }}
                      />
                    </div>

                    <label className="admin-toggle-row">
                      <input
                        type="checkbox"
                        checked={!settings.hide_store_name}
                        onChange={(e) =>
                          setSettings({ ...settings, hide_store_name: !e.target.checked })
                        }
                      />
                      <span className="admin-toggle-track" />
                      <div>
                        <div className="admin-toggle-title">
                          Tampilkan teks Nama Toko di samping logo
                        </div>
                        <div className="admin-toggle-desc">
                          Matikan jika file logo Anda sudah berupa wordmark (sudah berisi teks nama brand).
                        </div>
                      </div>
                    </label>
                  </div>

                  {/* Right: Name & Tagline */}
                  <div>
                    <div className="form-group">
                      <label>Nama Toko / Brand *</label>
                      <input
                        className="input"
                        required
                        placeholder="Contoh: BEDILER INDONESIA"
                        value={settings.store_name || ""}
                        onChange={(e) =>
                          setSettings({ ...settings, store_name: e.target.value })
                        }
                      />
                    </div>
                    <div className="form-group">
                      <label>Slogan / Tagline Toko</label>
                      <textarea
                        className="textarea"
                        rows={4}
                        placeholder="Contoh: Rumah Perlengkapan Bediler Indonesia"
                        value={settings.store_tagline || ""}
                        onChange={(e) =>
                          setSettings({ ...settings, store_tagline: e.target.value })
                        }
                      />
                    </div>
                    <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 14 }}>
                      <button
                        type="submit"
                        className="btn btn-primary"
                        disabled={savingSettings}
                      >
                        {savingSettings ? "Menyimpan..." : "Simpan Identitas Brand"}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </form>
          )}

          {/* ===================================================== */}
          {/* SECTION 6: INTEGRASI & PEMBAYARAN (SUB-TABBED)        */}
          {/* ===================================================== */}
          {tab === "integrations" && settings && (
            <form onSubmit={saveSettings} className="admin-stack">
              {/* Clean Sub-tab Pills */}
              <div className="admin-subtabs-bar">
                <div className="order-filter-tabs" style={{ marginBottom: 0 }}>
                  <button
                    type="button"
                    className={`filter-chip ${integrationTab === "payment" ? "active" : ""}`}
                    onClick={() => setIntegrationTab("payment")}
                  >
                    Metode Pembayaran
                  </button>
                  <button
                    type="button"
                    className={`filter-chip ${integrationTab === "shipping" ? "active" : ""}`}
                    onClick={() => setIntegrationTab("shipping")}
                  >
                    Pengiriman (RajaOngkir)
                  </button>
                  <button
                    type="button"
                    className={`filter-chip ${integrationTab === "oauth" ? "active" : ""}`}
                    onClick={() => setIntegrationTab("oauth")}
                  >
                    Login Google / Gmail
                  </button>
                  <button
                    type="button"
                    className={`filter-chip ${integrationTab === "smtp" ? "active" : ""}`}
                    onClick={() => setIntegrationTab("smtp")}
                  >
                    Email Company (SMTP)
                  </button>
                  <button
                    type="button"
                    className={`filter-chip ${integrationTab === "whatsapp" ? "active" : ""}`}
                    onClick={() => setIntegrationTab("whatsapp")}
                  >
                    WhatsApp Gateway
                  </button>
                </div>

                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={savingSettings}
                >
                  {savingSettings ? "Menyimpan..." : "Simpan Semua Pengaturan"}
                </button>
              </div>

              {/* SUBTAB A: PAYMENT GATEWAYS + MANUAL TRANSFER */}
              {integrationTab === "payment" && (
                <div className="admin-stack">
                  <div className="admin-two-equal">
                    {/* Midtrans */}
                    <div className="card card-pad">
                      <div className="admin-card-header-row">
                        <div>
                          <h2 className="section-title" style={{ marginBottom: 2 }}>
                            Midtrans Snap
                          </h2>
                          <p style={{ fontSize: "0.8rem", color: "var(--go-subtle)" }}>
                            QRIS, GoPay, Virtual Account, &amp; Kartu Kredit otomatis.
                          </p>
                        </div>
                        <span
                          className={`badge ${
                            settings.midtrans?.enabled ? "badge-ok" : "badge-warn"
                          }`}
                        >
                          {settings.midtrans?.enabled ? "Aktif" : "Nonaktif"}
                        </span>
                      </div>

                      <div className="admin-toggle-stack">
                        <label className="admin-toggle-row compact">
                          <input
                            type="checkbox"
                            checked={Boolean(settings.midtrans?.enabled)}
                            onChange={(e) =>
                              setSettings({
                                ...settings,
                                midtrans: { ...settings.midtrans, enabled: e.target.checked },
                              })
                            }
                          />
                          <span className="admin-toggle-track" />
                          <span className="admin-toggle-title">Aktifkan Midtrans</span>
                        </label>

                        <label className="admin-toggle-row compact">
                          <input
                            type="checkbox"
                            checked={Boolean(settings.midtrans?.is_production)}
                            onChange={(e) =>
                              setSettings({
                                ...settings,
                                midtrans: {
                                  ...settings.midtrans,
                                  is_production: e.target.checked,
                                },
                              })
                            }
                          />
                          <span className="admin-toggle-track" />
                          <span className="admin-toggle-title">Mode Production</span>
                        </label>
                      </div>

                      <div className="form-group">
                        <label>Midtrans Server Key</label>
                        <input
                          className="input"
                          value={settings.midtrans?.server_key || ""}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              midtrans: { ...settings.midtrans, server_key: e.target.value },
                            })
                          }
                          placeholder="SB-Mid-server-... atau Mid-server-..."
                        />
                      </div>
                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label>Midtrans Client Key</label>
                        <input
                          className="input"
                          value={settings.midtrans?.client_key || ""}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              midtrans: { ...settings.midtrans, client_key: e.target.value },
                            })
                          }
                          placeholder="SB-Mid-client-... atau Mid-client-..."
                        />
                      </div>
                    </div>

                    {/* Xendit */}
                    <div className="card card-pad">
                      <div className="admin-card-header-row">
                        <div>
                          <h2 className="section-title" style={{ marginBottom: 2 }}>
                            Xendit Invoice API
                          </h2>
                          <p style={{ fontSize: "0.8rem", color: "var(--go-subtle)" }}>
                            VA Bank, QRIS, OVO, DANA, &amp; Gerai Retail otomatis.
                          </p>
                        </div>
                        <span
                          className={`badge ${
                            settings.xendit?.enabled ? "badge-ok" : "badge-warn"
                          }`}
                        >
                          {settings.xendit?.enabled ? "Aktif" : "Nonaktif"}
                        </span>
                      </div>

                      <div className="admin-toggle-stack">
                        <label className="admin-toggle-row compact">
                          <input
                            type="checkbox"
                            checked={Boolean(settings.xendit?.enabled)}
                            onChange={(e) =>
                              setSettings({
                                ...settings,
                                xendit: { ...settings.xendit, enabled: e.target.checked },
                              })
                            }
                          />
                          <span className="admin-toggle-track" />
                          <span className="admin-toggle-title">Aktifkan Xendit</span>
                        </label>
                      </div>

                      <div className="form-group">
                        <label>Xendit Secret Key</label>
                        <input
                          className="input"
                          value={settings.xendit?.secret_key || ""}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              xendit: { ...settings.xendit, secret_key: e.target.value },
                            })
                          }
                          placeholder="xnd_development_... atau xnd_production_..."
                        />
                      </div>
                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label>Xendit Callback Token</label>
                        <input
                          className="input"
                          value={settings.xendit?.callback_token || ""}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              xendit: {
                                ...settings.xendit,
                                callback_token: e.target.value,
                              },
                            })
                          }
                          placeholder="Token verifikasi webhook Xendit"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Manual Transfer */}
                  <div className="card card-pad">
                    <div className="admin-card-header-row">
                      <div>
                        <h2 className="section-title" style={{ marginBottom: 2 }}>
                          Transfer Bank Manual
                        </h2>
                        <p style={{ fontSize: "0.82rem", color: "var(--go-subtle)" }}>
                          Pembayaran ke rekening toko dengan kode unik 3 digit &amp; verifikasi admin.
                        </p>
                      </div>
                      <label className="admin-toggle-row compact" style={{ margin: 0 }}>
                        <input
                          type="checkbox"
                          checked={Boolean(settings.manual?.enabled)}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              manual: { ...settings.manual, enabled: e.target.checked },
                            })
                          }
                        />
                        <span className="admin-toggle-track" />
                        <span className="admin-toggle-title">Aktifkan</span>
                      </label>
                    </div>

                    <div className="bank-cards-grid">
                      {(settings.manual?.banks || []).map((b) => (
                        <div key={b.id} className="bank-account-card">
                          <div>
                            <div className="bank-account-name">{b.bank}</div>
                            <div className="bank-account-num">{b.no_rek}</div>
                            <div className="bank-account-owner">a.n. {b.atas_nama}</div>
                          </div>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => removeManualBank(b.id)}
                          >
                            Hapus
                          </button>
                        </div>
                      ))}
                    </div>

                    <div className="bank-add-bar">
                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label>Nama Bank</label>
                        <input
                          className="input"
                          placeholder="BCA / BRI / Mandiri"
                          value={newBank.bank}
                          onChange={(e) => setNewBank({ ...newBank, bank: e.target.value })}
                        />
                      </div>
                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label>No. Rekening</label>
                        <input
                          className="input"
                          placeholder="1234567890"
                          value={newBank.no_rek}
                          onChange={(e) => setNewBank({ ...newBank, no_rek: e.target.value })}
                        />
                      </div>
                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label>Atas Nama</label>
                        <input
                          className="input"
                          placeholder="Nama Pemilik Rekening"
                          value={newBank.atas_nama}
                          onChange={(e) =>
                            setNewBank({ ...newBank, atas_nama: e.target.value })
                          }
                        />
                      </div>
                      <button type="button" className="btn btn-outline" onClick={addManualBank}>
                        + Tambah Rekening
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* SUBTAB B: SHIPPING / RAJAONGKIR */}
              {integrationTab === "shipping" && (
                <div className="card card-pad">
                  <h2 className="section-title">
                    Pengiriman Indonesia &mdash; RajaOngkir API V2 (Komerce)
                  </h2>
                  <p style={{ fontSize: "0.84rem", color: "var(--go-muted)", marginBottom: 18 }}>
                    Pencarian alamat otomatis menggunakan database 6.994 kecamatan MySQL (<code>blw_kec</code>) sebagai cadangan jika API Key RajaOngkir V2 belum aktif.
                  </p>
                  <div className="form-row">
                    <div className="form-group">
                      <label>API Key RajaOngkir V2</label>
                      <input
                        className="input"
                        value={settings.rajaongkir?.api_key || ""}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            rajaongkir: { ...settings.rajaongkir, api_key: e.target.value },
                          })
                        }
                        placeholder="API Key dari collaborator.komerce.id"
                      />
                    </div>
                    <div className="form-group">
                      <label>Kurir Aktif (pisahkan dengan :)</label>
                      <input
                        className="input"
                        value={settings.rajaongkir?.active_couriers || ""}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            rajaongkir: {
                              ...settings.rajaongkir,
                              active_couriers: e.target.value,
                            },
                          })
                        }
                        placeholder="jne:jnt:sicepat:pos:anteraja"
                      />
                    </div>
                  </div>
                  <div className="form-row">
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label>Origin Subdistrict ID</label>
                      <input
                        className="input"
                        value={settings.rajaongkir?.origin_id || ""}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            rajaongkir: { ...settings.rajaongkir, origin_id: e.target.value },
                          })
                        }
                      />
                    </div>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label>Alamat / Label Kota Asal Pengiriman</label>
                      <input
                        className="input"
                        value={settings.rajaongkir?.origin_label || ""}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            rajaongkir: {
                              ...settings.rajaongkir,
                              origin_label: e.target.value,
                            },
                          })
                        }
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* SUBTAB C: GOOGLE / GMAIL OAUTH */}
              {integrationTab === "oauth" && (
                <div className="card card-pad">
                  <h2 className="section-title">Login via Gmail (Google OAuth 2.0)</h2>
                  <p style={{ fontSize: "0.84rem", color: "var(--go-muted)", marginBottom: 16 }}>
                    Buat OAuth Web Client ID di <strong>console.cloud.google.com</strong> (tambahkan{" "}
                    <code>http://localhost:3000</code> pada Authorized JavaScript origins). Jika dikosongkan, tombol Gmail berjalan dalam Mode Demo Lokal.
                  </p>

                  <label className="admin-toggle-row" style={{ marginBottom: 16 }}>
                    <input
                      type="checkbox"
                      checked={settings.google_oauth?.enabled ?? true}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          google_oauth: {
                            ...(settings.google_oauth || {}),
                            enabled: e.target.checked,
                          },
                        })
                      }
                    />
                    <span className="admin-toggle-track" />
                    <div>
                      <div className="admin-toggle-title">
                        Aktifkan Login &amp; Daftar via Gmail / Google
                      </div>
                      <div className="admin-toggle-desc">
                        Menampilkan tombol Masuk dengan Google di halaman Login dan Register pembeli.
                      </div>
                    </div>
                  </label>

                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label>Google OAuth Client ID</label>
                    <input
                      className="input"
                      value={settings.google_oauth?.client_id || ""}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          google_oauth: {
                            ...(settings.google_oauth || {}),
                            client_id: e.target.value,
                          },
                        })
                      }
                      placeholder="xxxx-xxxx.apps.googleusercontent.com"
                    />
                  </div>
                </div>
              )}

              {/* SUBTAB D: EMAIL COMPANY (SMTP) */}
              {integrationTab === "smtp" && (
                <div className="card card-pad">
                  <div className="admin-card-header-row">
                    <div>
                      <h2 className="section-title" style={{ marginBottom: 2 }}>
                        Email Perusahaan (SMTP) untuk Campaign
                      </h2>
                      <p style={{ fontSize: "0.84rem", color: "var(--go-muted)" }}>
                        Hubungkan email domain perusahaan Anda (mis. <code>no-reply@bedilerindonesia.com</code> / cPanel Mail / Google Workspace / Zoho) untuk mengirim broadcast promo.
                      </p>
                    </div>
                    <label className="admin-toggle-row compact" style={{ margin: 0 }}>
                      <input
                        type="checkbox"
                        checked={Boolean(settings.smtp?.enabled)}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            smtp: { ...(settings.smtp || {}), enabled: e.target.checked },
                          })
                        }
                      />
                      <span className="admin-toggle-track" />
                      <span className="admin-toggle-title">Aktifkan SMTP</span>
                    </label>
                  </div>

                  <div className="form-row">
                    <div className="form-group">
                      <label>SMTP Host *</label>
                      <input
                        className="input"
                        placeholder="mail.bedilerindonesia.com atau smtp.gmail.com"
                        value={settings.smtp?.host || ""}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            smtp: { ...(settings.smtp || {}), host: e.target.value },
                          })
                        }
                      />
                    </div>
                    <div className="form-group">
                      <label>SMTP Port *</label>
                      <input
                        type="number"
                        className="input"
                        placeholder="465 (SSL/TLS) atau 587 (STARTTLS)"
                        value={settings.smtp?.port || 465}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            smtp: {
                              ...(settings.smtp || {}),
                              port: Number(e.target.value) || 465,
                              use_tls: Number(e.target.value) === 465,
                            },
                          })
                        }
                      />
                    </div>
                  </div>

                  <div className="form-row">
                    <div className="form-group">
                      <label>Username SMTP (Email Login) *</label>
                      <input
                        className="input"
                        placeholder="no-reply@bedilerindonesia.com"
                        value={settings.smtp?.username || ""}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            smtp: { ...(settings.smtp || {}), username: e.target.value },
                          })
                        }
                      />
                    </div>
                    <div className="form-group">
                      <label>Password SMTP / App Password *</label>
                      <input
                        type="password"
                        className="input"
                        placeholder="Masukkan password email company"
                        value={settings.smtp?.password || ""}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            smtp: { ...(settings.smtp || {}), password: e.target.value },
                          })
                        }
                      />
                    </div>
                  </div>

                  <div className="form-row">
                    <div className="form-group">
                      <label>Nama Pengirim (From Name)</label>
                      <input
                        className="input"
                        placeholder="BEDILER INDONESIA"
                        value={settings.smtp?.from_name || ""}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            smtp: { ...(settings.smtp || {}), from_name: e.target.value },
                          })
                        }
                      />
                    </div>
                    <div className="form-group">
                      <label>Email Pengirim (From Email)</label>
                      <input
                        type="email"
                        className="input"
                        placeholder="no-reply@bedilerindonesia.com"
                        value={settings.smtp?.from_email || ""}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            smtp: { ...(settings.smtp || {}), from_email: e.target.value },
                          })
                        }
                      />
                    </div>
                  </div>

                  <label className="admin-toggle-row compact" style={{ marginBottom: 18 }}>
                    <input
                      type="checkbox"
                      checked={Boolean(settings.smtp?.use_tls)}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          smtp: { ...(settings.smtp || {}), use_tls: e.target.checked },
                        })
                      }
                    />
                    <span className="admin-toggle-track" />
                    <span className="admin-toggle-title">
                      Gunakan SSL/TLS Langsung (aktif untuk Port 465; matikan untuk STARTTLS Port 587)
                    </span>
                  </label>

                  {/* Uji Koneksi Email */}
                  <div className="test-gateway-box">
                    <div className="test-gateway-title">Uji Kirim Email Company</div>
                    <div className="test-gateway-row">
                      <input
                        type="email"
                        className="input"
                        placeholder="Masukkan email tujuan tes (mis. emailanda@gmail.com)"
                        value={testEmailTo}
                        onChange={(e) => setTestEmailTo(e.target.value)}
                      />
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={testingChannel === "email"}
                        onClick={() => handleTestChannel("email", testEmailTo)}
                      >
                        {testingChannel === "email" ? "Mengirim..." : "Kirim Email Tes"}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* SUBTAB E: WHATSAPP GATEWAY */}
              {integrationTab === "whatsapp" && (
                <div className="card card-pad">
                  <div className="admin-card-header-row">
                    <div>
                      <h2 className="section-title" style={{ marginBottom: 2 }}>
                        Koneksi WhatsApp Gateway
                      </h2>
                      <p style={{ fontSize: "0.84rem", color: "var(--go-muted)" }}>
                        Mendukung <strong>Fonnte</strong>, <strong>Wablas</strong>, <strong>Whacenter / Watzap</strong>, atau <strong>Custom Webhook/API</strong> pilihan Anda.
                      </p>
                    </div>
                    <label className="admin-toggle-row compact" style={{ margin: 0 }}>
                      <input
                        type="checkbox"
                        checked={Boolean(settings.wa_gateway?.enabled)}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            wa_gateway: {
                              ...(settings.wa_gateway || {}),
                              enabled: e.target.checked,
                            },
                          })
                        }
                      />
                      <span className="admin-toggle-track" />
                      <span className="admin-toggle-title">Aktifkan WA Gateway</span>
                    </label>
                  </div>

                  <div className="form-row">
                    <div className="form-group">
                      <label>Provider WhatsApp Gateway *</label>
                      <select
                        className="select"
                        value={settings.wa_gateway?.provider || "fonnte"}
                        onChange={(e) => {
                          const prov = e.target.value;
                          const defUrls = {
                            fonnte: "https://api.fonnte.com/send",
                            wablas: "https://jkt.wablas.com",
                            whacenter: "https://app.whacenter.com",
                            custom: "",
                          };
                          setSettings({
                            ...settings,
                            wa_gateway: {
                              ...(settings.wa_gateway || {}),
                              provider: prov,
                              api_url: defUrls[prov] ?? settings.wa_gateway?.api_url ?? "",
                            },
                          });
                        }}
                      >
                        <option value="fonnte">Fonnte (api.fonnte.com)</option>
                        <option value="wablas">Wablas (wablas.com)</option>
                        <option value="whacenter">Whacenter / Watzap (whacenter.com)</option>
                        <option value="custom">Custom WA Gateway (JSON POST API)</option>
                      </select>
                    </div>
                    <div className="form-group">
                      <label>Endpoint / Domain API URL</label>
                      <input
                        className="input"
                        placeholder="https://api.fonnte.com/send atau https://jkt.wablas.com"
                        value={settings.wa_gateway?.api_url || ""}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            wa_gateway: {
                              ...(settings.wa_gateway || {}),
                              api_url: e.target.value,
                            },
                          })
                        }
                      />
                    </div>
                  </div>

                  <div className="form-row">
                    <div className="form-group">
                      <label>API Key / Token Gateway *</label>
                      <input
                        type="password"
                        className="input"
                        placeholder="Tempel Token API dari dashboard WA Gateway Anda"
                        value={settings.wa_gateway?.api_key || ""}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            wa_gateway: {
                              ...(settings.wa_gateway || {}),
                              api_key: e.target.value,
                            },
                          })
                        }
                      />
                    </div>
                    <div className="form-group">
                      <label>Device ID (Khusus Whacenter / Custom)</label>
                      <input
                        className="input"
                        placeholder="Opsional (wajib jika menggunakan Whacenter)"
                        value={settings.wa_gateway?.device_id || ""}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            wa_gateway: {
                              ...(settings.wa_gateway || {}),
                              device_id: e.target.value,
                            },
                          })
                        }
                      />
                    </div>
                  </div>

                  <div className="form-group">
                    <label>Nomor WhatsApp Pengirim (Info Referensi)</label>
                    <input
                      className="input"
                      placeholder="Contoh: 082317569636"
                      value={settings.wa_gateway?.sender_number || ""}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          wa_gateway: {
                            ...(settings.wa_gateway || {}),
                            sender_number: e.target.value,
                          },
                        })
                      }
                    />
                  </div>

                  {/* Uji Koneksi WA */}
                  <div className="test-gateway-box">
                    <div className="test-gateway-title">Uji Kirim WhatsApp Gateway</div>
                    <div className="test-gateway-row">
                      <input
                        type="tel"
                        className="input"
                        placeholder="Masukkan nomor WA tes (contoh: 081234567890)"
                        value={testWATo}
                        onChange={(e) => setTestWATo(e.target.value)}
                      />
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={testingChannel === "whatsapp"}
                        onClick={() => handleTestChannel("whatsapp", testWATo)}
                      >
                        {testingChannel === "whatsapp" ? "Mengirim..." : "Kirim WA Tes"}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </form>
          )}

          {/* ===================================================== */}
          {/* SECTION 7: DATABASE MYSQL & SINKRONISASI              */}
          {/* ===================================================== */}
          {tab === "database" && (
            <div className="admin-stack">
              <div className="card card-pad">
                <div className="admin-card-header-row">
                  <div>
                    <h2 className="section-title" style={{ marginBottom: 4 }}>
                      Status Koneksi Database
                    </h2>
                    <p style={{ fontSize: "0.84rem", color: "var(--go-muted)" }}>
                      Pengaturan koneksi database dibaca dari file <code>backend/.env</code>.
                    </p>
                  </div>
                  <span className={`live-pill ${dbStats?.connected ? "connected" : ""}`}>
                    <span className="live-dot" />
                    {dbStats?.connected ? "Terhubung Aktif" : "Terputus"}
                  </span>
                </div>

                {dbStats && (
                  <div className="db-info-grid">
                    <div className="db-info-item">
                      <span>Driver</span>
                      <strong>{String(dbStats.driver || "").toUpperCase()}</strong>
                    </div>
                    <div className="db-info-item">
                      <span>Database</span>
                      <strong>{dbStats.database || dbStats.file || "-"}</strong>
                    </div>
                    <div className="db-info-item">
                      <span>Host &amp; Port</span>
                      <strong>
                        {dbStats.host ? `${dbStats.host}:${dbStats.port}` : "Lokal"}
                      </strong>
                    </div>
                    <div className="db-info-item">
                      <span>Tabel Aktif (gm_*)</span>
                      <strong>
                        {dbStats.products_count} produk &bull; {dbStats.orders_count} pesanan &bull;{" "}
                        {dbStats.users_count} user
                      </strong>
                    </div>
                  </div>
                )}
              </div>

              {dbStats?.driver === "mysql" && (
                <div className="card card-pad">
                  <div className="admin-card-header-row">
                    <div>
                      <h2 className="section-title" style={{ marginBottom: 4 }}>
                        Sinkronisasi Tabel Legacy (bedileri_toko.sql / blw_*)
                      </h2>
                      <p style={{ fontSize: "0.84rem", color: "var(--go-muted)" }}>
                        Menarik kategori, produk, rekening bank, pengguna, dan riwayat pesanan dari tabel <code>blw_*</code> ke tabel modern <code>gm_*</code>.
                      </p>
                    </div>
                    <span
                      className={`badge ${
                        dbStats.legacy_detected ? "badge-ok" : "badge-warn"
                      }`}
                    >
                      {dbStats.legacy_detected ? "Tabel blw_* Terdeteksi" : "Belum Diimpor"}
                    </span>
                  </div>

                  {dbStats.legacy_detected ? (
                    <>
                      <div className="admin-kpi-grid" style={{ marginBottom: 18 }}>
                        <div className="admin-kpi-card">
                          <div className="admin-kpi-label">Produk blw_produk</div>
                          <div className="admin-kpi-val">{dbStats.legacy_products}</div>
                        </div>
                        <div className="admin-kpi-card">
                          <div className="admin-kpi-label">Kategori blw_kategori</div>
                          <div className="admin-kpi-val">{dbStats.legacy_categories}</div>
                        </div>
                        <div className="admin-kpi-card">
                          <div className="admin-kpi-label">Kecamatan blw_kec</div>
                          <div className="admin-kpi-val">
                            {Number(dbStats.legacy_regions || 0).toLocaleString("id-ID")}
                          </div>
                        </div>
                        <div className="admin-kpi-card">
                          <div className="admin-kpi-label">Transaksi blw_transaksi</div>
                          <div className="admin-kpi-val">{dbStats.legacy_orders}</div>
                        </div>
                      </div>

                      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={syncingLegacy}
                          onClick={() => handleSyncLegacy(false)}
                        >
                          {syncingLegacy
                            ? "Menyinkronkan..."
                            : "↻ Sinkronkan Data Baru (Aman)"}
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline"
                          disabled={syncingLegacy}
                          onClick={() => {
                            if (
                              confirm(
                                "Timpa ulang data produk gm_products dari tabel blw_produk?"
                              )
                            ) {
                              handleSyncLegacy(true);
                            }
                          }}
                        >
                          Sinkronkan &amp; Timpa Ulang Produk
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="alert alert-info" style={{ marginBottom: 0 }}>
                      Jalankan <code>import-database.bat</code> atau impor file{" "}
                      <code>backend/database/bedileri_toko.sql</code> melalui phpMyAdmin ke database{" "}
                      <strong>{dbStats.database}</strong>, lalu klik Refresh.
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* GLOBAL ORDER MANAGE MODAL (Accessible from Overview & Orders tab) */}
      {editOrder && (
        <div
          className="modal-backdrop"
          onClick={() => !savingOrder && setEditOrder(null)}
        >
          <div
            className="modal-box"
            style={{ maxWidth: 640, maxHeight: "90vh", overflowY: "auto" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-start",
                gap: 12,
                marginBottom: 14,
              }}
            >
              <div>
                <h3 style={{ fontSize: "1.15rem" }}>
                  Kelola Pesanan {editOrder.id}
                </h3>
                <p style={{ fontSize: "0.82rem", color: "var(--go-subtle)" }}>
                  {editOrder.buyer?.nama} &bull; {editOrder.shipping?.courier_name}{" "}
                  {editOrder.shipping?.service}
                </p>
              </div>
              <button
                type="button"
                className="profile-close-btn"
                onClick={() => setEditOrder(null)}
                aria-label="Tutup"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveOrderModal}>
              <div className="form-row">
                <div className="form-group">
                  <label>Tahap Status Pesanan</label>
                  <select
                    className="select"
                    value={orderForm.status}
                    onChange={(e) =>
                      setOrderForm({ ...orderForm, status: e.target.value })
                    }
                  >
                    {ADMIN_ORDER_STATUSES.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label>Nomor Resi Pengiriman</label>
                  <input
                    className="input"
                    placeholder="Contoh: POS123456789ID"
                    value={orderForm.resi}
                    onChange={(e) =>
                      setOrderForm({ ...orderForm, resi: e.target.value })
                    }
                  />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>Judul Log (Opsional)</label>
                  <input
                    className="input"
                    placeholder="Kosongkan untuk otomatis sesuai status"
                    value={orderForm.tracking_title}
                    onChange={(e) =>
                      setOrderForm({ ...orderForm, tracking_title: e.target.value })
                    }
                  />
                </div>
                <div className="form-group">
                  <label>Lokasi Paket (Opsional)</label>
                  <input
                    className="input"
                    placeholder="Contoh: Gudang Kemayoran / Hub Bekasi"
                    value={orderForm.location}
                    onChange={(e) =>
                      setOrderForm({ ...orderForm, location: e.target.value })
                    }
                  />
                </div>
              </div>

              <div className="form-group">
                <label>Catatan Tracking (Opsional)</label>
                <input
                  className="input"
                  placeholder="Contoh: Paket sedang dibungkus bubble wrap / Kurir menuju alamat"
                  value={orderForm.note}
                  onChange={(e) =>
                    setOrderForm({ ...orderForm, note: e.target.value })
                  }
                />
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: 10,
                  marginBottom: 18,
                }}
              >
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setEditOrder(null)}
                  disabled={savingOrder}
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={savingOrder}
                >
                  {savingOrder ? "Menyimpan..." : "Simpan & Update ke Customer"}
                </button>
              </div>
            </form>

            <OrderTracker order={editOrder} showTimeline compact />
          </div>
        </div>
      )}
    </div>
  );
}
