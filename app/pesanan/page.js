"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  API_URL,
  formatDateTime,
  DEFAULT_PRODUCT_IMAGE,
  formatRupiah,
  resolveMediaUrl,
  getUserSession,
  statusLabel,
} from "../lib/api";
import OrderTracker from "../components/OrderTracker";

const FILTER_TABS = [
  { key: "ALL", label: "Semua" },
  { key: "UNPAID", label: "Belum Bayar", statuses: ["PENDING_PAYMENT", "WAITING_VERIFICATION"] },
  { key: "PAID", label: "Belum Di-packing", statuses: ["PAID"] },
  { key: "PROCESSING", label: "Sedang Disiapkan", statuses: ["PROCESSING"] },
  { key: "SHIPPING", label: "Dikirim / Terkirim", statuses: ["SHIPPED", "DELIVERED"] },
  { key: "COMPLETED", label: "Diterima", statuses: ["COMPLETED"] },
  { key: "CANCELLED", label: "Dibatalkan", statuses: ["CANCELLED"] },
];

export default function MyOrdersPage() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loggedIn, setLoggedIn] = useState(false);
  const [filter, setFilter] = useState("ALL");
  const [expandedIds, setExpandedIds] = useState({});
  const [liveConnected, setLiveConnected] = useState(false);
  const [lastSynced, setLastSynced] = useState("");
  const [toast, setToast] = useState("");
  const [copiedId, setCopiedId] = useState("");

  const [confirmTarget, setConfirmTarget] = useState(null);
  const [confirmNote, setConfirmNote] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");

  const statusMapRef = useRef({});
  const toastTimerRef = useRef(null);

  const showToast = useCallback((message) => {
    setToast(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(""), 5000);
  }, []);

  const mergeOrders = useCallback(
    (incomingList, notifyDiff = false) => {
      const list = Array.isArray(incomingList) ? incomingList : [];
      if (notifyDiff && Object.keys(statusMapRef.current).length > 0) {
        for (const o of list) {
          const prev = statusMapRef.current[o.id];
          if (prev && prev !== o.status) {
            const nextLabel = statusLabel(o.status).text;
            showToast(`Status ${o.id} diperbarui otomatis: ${nextLabel}`);
          }
        }
      }
      const nextMap = {};
      for (const o of list) {
        nextMap[o.id] = o.status;
      }
      statusMapRef.current = nextMap;
      setOrders(list);
      setLastSynced(
        new Intl.DateTimeFormat("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }).format(new Date())
      );
    },
    [showToast]
  );

  const upsertSingleOrder = useCallback(
    (updatedOrder) => {
      if (!updatedOrder?.id) return;
      const prevStatus = statusMapRef.current[updatedOrder.id];
      if (prevStatus && prevStatus !== updatedOrder.status) {
        showToast(
          `Status ${updatedOrder.id} diperbarui otomatis: ${
            statusLabel(updatedOrder.status).text
          }`
        );
      } else if (!prevStatus) {
        showToast(`Pesanan baru ${updatedOrder.id} tercatat.`);
      }
      statusMapRef.current[updatedOrder.id] = updatedOrder.status;

      setOrders((prev) => {
        const idx = prev.findIndex((x) => x.id === updatedOrder.id);
        if (idx === -1) return [updatedOrder, ...prev];
        const copy = [...prev];
        copy[idx] = updatedOrder;
        return copy;
      });
      setLastSynced(
        new Intl.DateTimeFormat("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }).format(new Date())
      );
    },
    [showToast]
  );

  const fetchMyOrders = useCallback(
    async (notifyDiff = false) => {
      const { token } = getUserSession();
      if (!token) {
        setLoggedIn(false);
        setLoading(false);
        return;
      }
      setLoggedIn(true);
      try {
        const res = await fetch(`${API_URL}/api/my-orders`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = await res.json();
        mergeOrders(data, notifyDiff);
      } catch {
        // biarkan polling berikutnya mencoba ulang
      } finally {
        setLoading(false);
      }
    },
    [mergeOrders]
  );

  useEffect(() => {
    const { token } = getUserSession();
    if (!token) {
      setLoggedIn(false);
      setLoading(false);
      return;
    }

    fetchMyOrders(false);

    // 1. Live Stream (SSE) untuk update seketika tanpa refresh
    let es = null;
    try {
      es = new EventSource(
        `${API_URL}/api/my-orders/stream?token=${encodeURIComponent(token)}`
      );
      es.addEventListener("connected", () => setLiveConnected(true));
      es.addEventListener("order_updated", (evt) => {
        try {
          const updated = JSON.parse(evt.data);
          upsertSingleOrder(updated);
        } catch {}
      });
      es.onerror = () => {
        setLiveConnected(false);
      };
    } catch {
      setLiveConnected(false);
    }

    // 2. Fallback polling otomatis tiap 5 detik + saat tab difokuskan kembali
    const interval = setInterval(() => {
      fetchMyOrders(true);
    }, 5000);

    const onFocus = () => fetchMyOrders(true);
    window.addEventListener("focus", onFocus);

    return () => {
      if (es) es.close();
      clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, [fetchMyOrders, upsertSingleOrder]);

  const toggleExpand = (id) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const copyResi = async (orderId, resi) => {
    try {
      await navigator.clipboard.writeText(resi);
      setCopiedId(orderId);
      setTimeout(() => setCopiedId(""), 2000);
    } catch {}
  };

  const handleConfirmReceived = async () => {
    if (!confirmTarget) return;
    const { token } = getUserSession();
    setConfirming(true);
    setError("");
    try {
      const res = await fetch(
        `${API_URL}/api/orders/${confirmTarget.id}/confirm-received`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ catatan: confirmNote }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal mengonfirmasi penerimaan");
      upsertSingleOrder(data);
      setConfirmTarget(null);
      setConfirmNote("");
      showToast(`Pesanan ${data.id} berhasil ditandai Diterima Customer. Terima kasih!`);
    } catch (err) {
      setError(err.message);
    } finally {
      setConfirming(false);
    }
  };

  const countForTab = (tab) => {
    if (tab.key === "ALL") return orders.length;
    return orders.filter((o) => tab.statuses.includes(o.status)).length;
  };

  const activeTabObj = FILTER_TABS.find((t) => t.key === filter) || FILTER_TABS[0];
  const visibleOrders =
    activeTabObj.key === "ALL"
      ? orders
      : orders.filter((o) => activeTabObj.statuses.includes(o.status));

  if (loading) return <p style={{ padding: "32px 0" }}>Memuat pesanan Anda...</p>;

  if (!loggedIn) {
    return (
      <div className="card card-pad" style={{ marginTop: 32, textAlign: "center" }}>
        <h2 style={{ marginBottom: 8 }}>Masuk untuk melihat riwayat pesanan</h2>
        <p style={{ color: "var(--go-muted)", marginBottom: 18 }}>
          Pantau status packing, pengiriman, dan nomor resi secara otomatis dari akun Anda.
        </p>
        <Link href="/login" className="btn btn-primary">
          Masuk ke Akun Pembeli
        </Link>
      </div>
    );
  }

  return (
    <div style={{ marginTop: 28 }}>
      <div className="orders-page-head">
        <div>
          <h1 style={{ fontSize: "1.65rem", marginBottom: 4 }}>Pesanan Saya</h1>
          <p style={{ fontSize: "0.86rem", color: "var(--go-subtle)" }}>
            Status pesanan diperbarui otomatis dari antrean packing hingga diterima.
          </p>
        </div>

        <div className="live-status-group">
          <span className={`live-pill ${liveConnected ? "connected" : ""}`}>
            <span className="live-dot" />
            {liveConnected ? "Update Otomatis Aktif" : "Sinkronisasi Otomatis (5 dtk)"}
            {lastSynced && <span className="live-time">&bull; {lastSynced}</span>}
          </span>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => fetchMyOrders(true)}
          >
            Perbarui
          </button>
        </div>
      </div>

      {toast && <div className="alert alert-ok">{toast}</div>}
      {error && <div className="alert alert-err">{error}</div>}

      {/* Tab Filter Status */}
      <div className="order-filter-tabs">
        {FILTER_TABS.map((t) => {
          const cnt = countForTab(t);
          return (
            <button
              key={t.key}
              type="button"
              className={`filter-chip ${filter === t.key ? "active" : ""}`}
              onClick={() => setFilter(t.key)}
            >
              <span>{t.label}</span>
              <span className="filter-chip-count">{cnt}</span>
            </button>
          );
        })}
      </div>

      {visibleOrders.length === 0 ? (
        <div className="card card-pad" style={{ textAlign: "center" }}>
          <p style={{ color: "var(--go-muted)", marginBottom: 14 }}>
            {orders.length === 0
              ? "Anda belum memiliki transaksi."
              : `Tidak ada pesanan pada kategori "${activeTabObj.label}".`}
          </p>
          {orders.length === 0 ? (
            <Link href="/" className="btn btn-primary">
              Mulai Belanja
            </Link>
          ) : (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setFilter("ALL")}
            >
              Lihat Semua Pesanan
            </button>
          )}
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {visibleOrders.map((o) => {
            const st = statusLabel(o.status);
            const isExpanded = Boolean(expandedIds[o.id]);
            const trackingList = Array.isArray(o.tracking) ? o.tracking : [];
            const latestEvent =
              trackingList.length > 0 ? trackingList[trackingList.length - 1] : null;
            const canConfirm = o.status === "SHIPPED" || o.status === "DELIVERED";

            return (
              <div key={o.id} className="card order-card">
                {/* Header Kartu */}
                <div className="order-card-head">
                  <div>
                    <div className="order-inv-row">
                      <span className="order-inv-id">{o.id}</span>
                      <span className="order-date">{formatDateTime(o.created_at)}</span>
                    </div>
                    <div className="order-meta-sub">
                      {o.items.length} produk &bull; {o.shipping.courier_name}{" "}
                      {o.shipping.service} &bull; {o.payment.method.toUpperCase()}
                    </div>
                  </div>
                  <div className="order-head-right">
                    <span className={`badge ${st.cls}`}>{st.text}</span>
                    <strong className="order-total-price">
                      {formatRupiah(o.grand_total)}
                    </strong>
                  </div>
                </div>

                {/* Progress Stepper 5 Tahap */}
                <div className="order-card-stepper">
                  <OrderTracker order={o} compact />
                </div>

                {/* Ringkasan Produk + Resi */}
                <div className="order-card-products">
                  <div className="order-items-preview">
                    {o.items.map((it, idx) => (
                      <div key={`${it.product_id}-${idx}`} className="order-item-mini">
                        {it.foto && (
                          <img
                            src={resolveMediaUrl(it.foto, DEFAULT_PRODUCT_IMAGE)} onError={(e) => { e.currentTarget.src = DEFAULT_PRODUCT_IMAGE; }}
                            alt={it.nama}
                            className="order-item-thumb"
                          />
                        )}
                        <div className="order-item-info">
                          <div className="order-item-name">{it.nama}</div>
                          <div className="order-item-sub">
                            {it.qty} &times; {formatRupiah(it.harga)}
                          </div>
                        </div>
                        <div className="order-item-subtotal">
                          {formatRupiah(it.subtotal)}
                        </div>
                      </div>
                    ))}
                  </div>

                  {o.shipping?.resi && (
                    <div className="resi-pill">
                      <span>
                        No. Resi ({o.shipping.courier_name}):{" "}
                        <strong>{o.shipping.resi}</strong>
                      </span>
                      <button
                        type="button"
                        className="copy-btn"
                        onClick={() => copyResi(o.id, o.shipping.resi)}
                      >
                        {copiedId === o.id ? "Tersalin ✓" : "Salin Resi"}
                      </button>
                    </div>
                  )}

                  {latestEvent && (
                    <div className="order-latest-log">
                      <span className="latest-log-dot" />
                      <div style={{ flex: 1 }}>
                        <span className="latest-log-title">{latestEvent.title}</span>
                        {latestEvent.description && (
                          <span className="latest-log-desc">
                            {" "}
                            &mdash; {latestEvent.description}
                          </span>
                        )}
                      </div>
                      <span className="latest-log-time">
                        {formatDateTime(latestEvent.timestamp)}
                      </span>
                    </div>
                  )}
                </div>

                {/* Expandable Detail & Timeline Tracking Lengkap */}
                {isExpanded && (
                  <div className="order-expanded-panel">
                    <div className="order-expanded-grid">
                      <div>
                        <OrderTracker order={o} showTimeline />
                      </div>
                      <div className="order-expanded-side">
                        <div className="expanded-box">
                          <h4>Alamat Pengiriman</h4>
                          <p style={{ fontWeight: 700, fontSize: "0.9rem" }}>
                            {o.buyer.nama}
                          </p>
                          <p style={{ fontSize: "0.82rem", color: "var(--go-subtle)" }}>
                            {o.buyer.no_hp} &bull; {o.buyer.email}
                          </p>
                          <p style={{ fontSize: "0.84rem", marginTop: 6 }}>
                            {o.buyer.alamat}
                          </p>
                          {o.buyer.destination_label && (
                            <p
                              style={{
                                fontSize: "0.8rem",
                                color: "var(--go-subtle)",
                                marginTop: 4,
                              }}
                            >
                              {o.buyer.destination_label}
                            </p>
                          )}
                        </div>

                        <div className="expanded-box">
                          <h4>Rincian Pembayaran</h4>
                          <div className="summary-row" style={{ fontSize: "0.84rem" }}>
                            <span>Subtotal Produk</span>
                            <span>{formatRupiah(o.subtotal)}</span>
                          </div>
                          <div className="summary-row" style={{ fontSize: "0.84rem" }}>
                            <span>
                              Ongkir ({o.shipping.courier_name} {o.shipping.service})
                            </span>
                            <span>{formatRupiah(o.shipping_fee)}</span>
                          </div>
                          {o.unique_code > 0 && (
                            <div className="summary-row" style={{ fontSize: "0.84rem" }}>
                              <span>Kode Unik</span>
                              <span>{formatRupiah(o.unique_code)}</span>
                            </div>
                          )}
                          <div
                            className="summary-row summary-total"
                            style={{ fontSize: "0.95rem", marginBottom: 0 }}
                          >
                            <span>Total</span>
                            <span style={{ color: "var(--go-green-dark)" }}>
                              {formatRupiah(o.grand_total)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Footer Tombol Aksi */}
                <div className="order-card-footer">
                  <button
                    type="button"
                    className="btn-link-toggle"
                    onClick={() => toggleExpand(o.id)}
                  >
                    {isExpanded
                      ? "Tutup Detail Pelacakan ▲"
                      : "Lihat Detail & Riwayat Tracking ▼"}
                  </button>

                  <div className="order-footer-actions">
                    {o.status === "PENDING_PAYMENT" && (
                      <Link href={`/order/${o.id}`} className="btn btn-primary btn-sm">
                        Bayar Sekarang
                      </Link>
                    )}

                    {canConfirm && (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => {
                          setConfirmTarget(o);
                          setConfirmNote("");
                          setError("");
                        }}
                      >
                        ✓ Pesanan Diterima
                      </button>
                    )}

                    <Link href={`/order/${o.id}`} className="btn btn-outline btn-sm">
                      Detail Invoice
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Konfirmasi Pesanan Diterima */}
      {confirmTarget && (
        <div
          className="modal-backdrop"
          onClick={() => !confirming && setConfirmTarget(null)}
        >
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ fontSize: "1.18rem", marginBottom: 6 }}>
              Konfirmasi Pesanan Diterima
            </h3>
            <p
              style={{
                fontSize: "0.86rem",
                color: "var(--go-muted)",
                marginBottom: 14,
              }}
            >
              Pastikan paket <strong>{confirmTarget.id}</strong> sudah Anda terima
              dalam kondisi baik dan lengkap sebelum menyelesaikan pesanan.
            </p>
            <div className="form-group">
              <label>Catatan Penerimaan (Opsional)</label>
              <input
                className="input"
                placeholder="Contoh: Paket diterima dengan aman dan sesuai pesanan"
                value={confirmNote}
                onChange={(e) => setConfirmNote(e.target.value)}
              />
            </div>
            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setConfirmTarget(null)}
                disabled={confirming}
              >
                Batal
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handleConfirmReceived}
                disabled={confirming}
              >
                {confirming ? "Menyimpan..." : "Ya, Sudah Diterima"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
