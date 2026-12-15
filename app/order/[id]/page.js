"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  API_URL,
  formatDateTime,
  formatRupiah,
  getUserSession,
  statusLabel,
} from "../../lib/api";
import OrderTracker from "../../components/OrderTracker";

export default function OrderDetailPage() {
  const params = useParams();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [liveConnected, setLiveConnected] = useState(false);
  const [lastSynced, setLastSynced] = useState("");
  const [copiedResi, setCopiedResi] = useState(false);

  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [confirmNote, setConfirmNote] = useState("");
  const [confirming, setConfirming] = useState(false);

  const [proof, setProof] = useState({
    bank_asal: "",
    nama_pengirim: "",
    nominal: "",
    bukti_url: "",
    catatan: "",
  });

  const prevStatusRef = useRef("");

  const applyOrderUpdate = useCallback((data, notifyChange = false) => {
    if (!data?.id) return;
    if (notifyChange && prevStatusRef.current && prevStatusRef.current !== data.status) {
      setMsg(`Status pesanan diperbarui otomatis: ${statusLabel(data.status).text}`);
    }
    prevStatusRef.current = data.status;
    setOrder(data);
    setProof((p) => ({ ...p, nominal: p.nominal || String(data.grand_total) }));
    setLastSynced(
      new Intl.DateTimeFormat("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      }).format(new Date())
    );
  }, []);

  const fetchOrder = useCallback(
    async (notifyChange = false) => {
      if (!params?.id) return;
      try {
        const r = await fetch(`${API_URL}/api/orders/${params.id}`, {
          cache: "no-store",
        });
        if (!r.ok) throw new Error("Pesanan tidak ditemukan");
        const data = await r.json();
        applyOrderUpdate(data, notifyChange);
      } catch (e) {
        if (!notifyChange) setError(e.message);
      } finally {
        setLoading(false);
      }
    },
    [params?.id, applyOrderUpdate]
  );

  useEffect(() => {
    if (!params?.id) return;
    fetchOrder(false);

    // 1. Live Stream SSE untuk pesanan ini
    let es = null;
    try {
      es = new EventSource(`${API_URL}/api/orders/${params.id}/stream`);
      es.addEventListener("connected", () => setLiveConnected(true));
      es.addEventListener("order_updated", (evt) => {
        try {
          const updated = JSON.parse(evt.data);
          applyOrderUpdate(updated, true);
        } catch {}
      });
      es.onerror = () => setLiveConnected(false);
    } catch {
      setLiveConnected(false);
    }

    // 2. Fallback polling tiap 5 detik + focus refresh
    const interval = setInterval(() => fetchOrder(true), 5000);
    const onFocus = () => fetchOrder(true);
    window.addEventListener("focus", onFocus);

    return () => {
      if (es) es.close();
      clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, [params?.id, fetchOrder, applyOrderUpdate]);

  const submitProof = async (e) => {
    e.preventDefault();
    setError("");
    setMsg("");
    const res = await fetch(`${API_URL}/api/orders/${order.id}/manual-proof`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...proof,
        nominal: Number(proof.nominal || order.grand_total),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Gagal mengirim konfirmasi");
      return;
    }
    applyOrderUpdate(data, false);
    setMsg("Konfirmasi transfer diterima! Menunggu verifikasi admin.");
  };

  const simulatePaid = async () => {
    setError("");
    const res = await fetch(`${API_URL}/api/orders/${order.id}/simulate-paid`, {
      method: "POST",
    });
    const data = await res.json();
    if (res.ok) {
      applyOrderUpdate(data, false);
      setMsg("Pembayaran simulasi berhasil! Status pesanan kini Belum Di-packing (Lunas).");
    } else {
      setError(data.error || "Gagal simulasi");
    }
  };

  const handleConfirmReceived = async () => {
    setConfirming(true);
    setError("");
    try {
      const { token } = getUserSession();
      const res = await fetch(`${API_URL}/api/orders/${order.id}/confirm-received`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ catatan: confirmNote }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal mengonfirmasi penerimaan");
      applyOrderUpdate(data, false);
      setShowConfirmModal(false);
      setConfirmNote("");
      setMsg("Terima kasih! Pesanan berhasil ditandai Diterima Customer (Selesai).");
    } catch (err) {
      setError(err.message);
    } finally {
      setConfirming(false);
    }
  };

  const copyResi = async () => {
    if (!order?.shipping?.resi) return;
    try {
      await navigator.clipboard.writeText(order.shipping.resi);
      setCopiedResi(true);
      setTimeout(() => setCopiedResi(false), 2000);
    } catch {}
  };

  if (loading) return <p style={{ padding: "30px 0" }}>Memuat detail pesanan...</p>;
  if (!order) {
    return (
      <div style={{ padding: "30px 0" }}>
        <div className="alert alert-err">{error || "Pesanan tidak ditemukan"}</div>
        <Link href="/" className="btn btn-outline">
          Kembali ke Beranda
        </Link>
      </div>
    );
  }

  const st = statusLabel(order.status);
  const canConfirm = order.status === "SHIPPED" || order.status === "DELIVERED";

  return (
    <div style={{ marginTop: 26 }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
          marginBottom: 18,
        }}
      >
        <div>
          <Link
            href="/pesanan"
            style={{
              fontSize: "0.84rem",
              fontWeight: 700,
              color: "var(--go-green-dark)",
              display: "inline-block",
              marginBottom: 4,
            }}
          >
            &larr; Kembali ke Pesanan Saya
          </Link>
          <h1 style={{ fontSize: "1.5rem" }}>Invoice {order.id}</h1>
          <div style={{ fontSize: "0.84rem", color: "var(--go-subtle)" }}>
            Dibuat {formatDateTime(order.created_at)} &bull; Metode:{" "}
            <strong>{order.payment.method.toUpperCase()}</strong> ({order.payment.gateway_mode})
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span className={`live-pill ${liveConnected ? "connected" : ""}`}>
            <span className="live-dot" />
            {liveConnected ? "Live Update" : "Auto Sync"}
            {lastSynced && <span className="live-time">&bull; {lastSynced}</span>}
          </span>
          <span className={`badge ${st.cls}`}>{st.text}</span>
        </div>
      </div>

      {msg && <div className="alert alert-ok">{msg}</div>}
      {error && <div className="alert alert-err">{error}</div>}

      {/* Kartu Utama Status & Pelacakan Real-Time */}
      <div className="card card-pad" style={{ marginBottom: 20 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 12,
            marginBottom: 16,
          }}
        >
          <div>
            <h2 className="section-title" style={{ marginBottom: 2 }}>
              Pelacakan Status Pesanan
            </h2>
            <p style={{ fontSize: "0.84rem", color: "var(--go-subtle)" }}>
              {st.desc}
            </p>
          </div>
          {canConfirm && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                setShowConfirmModal(true);
                setConfirmNote("");
              }}
            >
              ✓ Konfirmasi Pesanan Diterima
            </button>
          )}
        </div>

        <OrderTracker order={order} showTimeline />
      </div>

      <div className="two-col">
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div className="card card-pad">
            <h2 className="section-title">Pembayaran</h2>
            <div
              style={{
                fontSize: "1.65rem",
                fontWeight: 800,
                color: "var(--go-green-dark)",
                marginBottom: 14,
              }}
            >
              {formatRupiah(order.grand_total)}
            </div>

            {order.payment.status === "PAID" ? (
              <div className="alert alert-ok" style={{ marginBottom: 0 }}>
                Pembayaran telah lunas
                {order.payment.paid_at
                  ? ` pada ${formatDateTime(order.payment.paid_at)}`
                  : ""}
                .
              </div>
            ) : order.payment.method === "manual" ? (
              <div>
                {order.payment.manual_bank && (
                  <div
                    style={{
                      padding: 16,
                      background: "var(--go-green-soft)",
                      borderRadius: 16,
                      marginBottom: 16,
                    }}
                  >
                    <div
                      style={{
                        fontSize: "0.82rem",
                        color: "var(--go-green-dark)",
                        fontWeight: 700,
                      }}
                    >
                      Transfer ke Rekening:
                    </div>
                    <div style={{ fontSize: "1.15rem", fontWeight: 800, marginTop: 2 }}>
                      {order.payment.manual_bank.bank} &mdash;{" "}
                      {order.payment.manual_bank.no_rek}
                    </div>
                    <div style={{ fontSize: "0.9rem" }}>
                      a.n. <strong>{order.payment.manual_bank.atas_nama}</strong>
                    </div>
                  </div>
                )}

                {order.payment.manual_proof ? (
                  <div className="alert alert-info">
                    Konfirmasi dari{" "}
                    <strong>{order.payment.manual_proof.nama_pengirim}</strong> (
                    {order.payment.manual_proof.bank_asal}) sudah diterima dan menunggu
                    verifikasi Admin.
                  </div>
                ) : (
                  <form onSubmit={submitProof}>
                    <h3 style={{ fontSize: "1rem", marginBottom: 12 }}>
                      Konfirmasi Sudah Transfer
                    </h3>
                    <div className="form-row">
                      <div className="form-group">
                        <label>Bank Pengirim *</label>
                        <input
                          className="input"
                          required
                          placeholder="BCA / Mandiri / BRI"
                          value={proof.bank_asal}
                          onChange={(e) =>
                            setProof({ ...proof, bank_asal: e.target.value })
                          }
                        />
                      </div>
                      <div className="form-group">
                        <label>Nama Pemilik Rekening *</label>
                        <input
                          className="input"
                          required
                          value={proof.nama_pengirim}
                          onChange={(e) =>
                            setProof({ ...proof, nama_pengirim: e.target.value })
                          }
                        />
                      </div>
                    </div>
                    <div className="form-row">
                      <div className="form-group">
                        <label>Nominal Transfer (Rp) *</label>
                        <input
                          type="number"
                          className="input"
                          required
                          value={proof.nominal}
                          onChange={(e) =>
                            setProof({ ...proof, nominal: e.target.value })
                          }
                        />
                      </div>
                      <div className="form-group">
                        <label>Link Bukti / No. Ref (Opsional)</label>
                        <input
                          className="input"
                          value={proof.bukti_url}
                          onChange={(e) =>
                            setProof({ ...proof, bukti_url: e.target.value })
                          }
                        />
                      </div>
                    </div>
                    <button type="submit" className="btn btn-primary">
                      Kirim Konfirmasi Transfer
                    </button>
                  </form>
                )}
              </div>
            ) : (
              <div>
                {order.payment.payment_url ? (
                  <a
                    href={order.payment.payment_url}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-primary"
                  >
                    Bayar Sekarang via {order.payment.method.toUpperCase()} &rarr;
                  </a>
                ) : (
                  <div>
                    <div className="alert alert-info">
                      <strong>Mode Demo ({order.payment.method.toUpperCase()}):</strong> API
                      Key belum diisi di Admin. Klik tombol di bawah untuk simulasi
                      pembayaran lunas.
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={simulatePaid}
                    >
                      Simulasi Bayar Lunas (Demo)
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="card card-pad">
            <h2 className="section-title">Rincian Produk</h2>
            {order.items.map((it, idx) => (
              <div
                key={idx}
                className="summary-row"
                style={{ padding: "8px 0", borderBottom: "1px solid var(--go-border)" }}
              >
                <span>
                  {it.nama} &times; {it.qty}
                </span>
                <strong>{formatRupiah(it.subtotal)}</strong>
              </div>
            ))}
            <div className="summary-row" style={{ marginTop: 10 }}>
              <span>
                Ongkir ({order.shipping.courier_name} {order.shipping.service})
              </span>
              <span>{formatRupiah(order.shipping_fee)}</span>
            </div>
            {order.unique_code > 0 && (
              <div className="summary-row">
                <span>Kode Unik Transfer</span>
                <span>{formatRupiah(order.unique_code)}</span>
              </div>
            )}
            <div className="summary-row summary-total">
              <span>Grand Total</span>
              <span style={{ color: "var(--go-green-dark)" }}>
                {formatRupiah(order.grand_total)}
              </span>
            </div>
          </div>
        </div>

        <div className="card card-pad">
          <h2 className="section-title">Pengiriman</h2>
          <p style={{ fontWeight: 800 }}>{order.buyer.nama}</p>
          <p style={{ fontSize: "0.88rem", color: "var(--go-subtle)" }}>
            {order.buyer.no_hp} &bull; {order.buyer.email}
          </p>
          <p style={{ fontSize: "0.92rem", marginTop: 8 }}>{order.buyer.alamat}</p>
          <p style={{ fontSize: "0.84rem", color: "var(--go-subtle)", marginTop: 4 }}>
            Tujuan: {order.buyer.destination_label}
          </p>
          <hr
            style={{
              margin: "16px 0",
              border: "none",
              borderTop: "1px solid var(--go-border)",
            }}
          />
          <div style={{ fontSize: "0.9rem" }}>
            Kurir:{" "}
            <strong>
              {order.shipping.courier_name} ({order.shipping.service})
            </strong>
          </div>
          <div style={{ fontSize: "0.85rem", color: "var(--go-subtle)" }}>
            Estimasi: {order.shipping.etd || "-"} &bull; Berat: {order.shipping.weight_gram}g
          </div>
          {order.shipping.resi && (
            <div className="resi-pill" style={{ marginTop: 14 }}>
              <span>
                Nomor Resi: <strong>{order.shipping.resi}</strong>
              </span>
              <button type="button" className="copy-btn" onClick={copyResi}>
                {copiedResi ? "Tersalin ✓" : "Salin"}
              </button>
            </div>
          )}
        </div>
      </div>

      {showConfirmModal && (
        <div
          className="modal-backdrop"
          onClick={() => !confirming && setShowConfirmModal(false)}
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
              Pastikan paket <strong>{order.id}</strong> sudah Anda terima dalam kondisi
              baik dan lengkap.
            </p>
            <div className="form-group">
              <label>Catatan Penerimaan (Opsional)</label>
              <input
                className="input"
                placeholder="Contoh: Paket diterima lengkap dan aman"
                value={confirmNote}
                onChange={(e) => setConfirmNote(e.target.value)}
              />
            </div>
            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setShowConfirmModal(false)}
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
