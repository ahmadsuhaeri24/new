"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  API_URL,
  clearCart,
  DEFAULT_PRODUCT_IMAGE,
  formatRupiah,
  resolveMediaUrl,
  getCart,
  getUserSession,
  updateCartQty,
} from "../lib/api";

export default function CheckoutPage() {
  const router = useRouter();
  const [cart, setCart] = useState([]);
  const [settings, setSettings] = useState(null);
  const [userToken, setUserToken] = useState("");
  const [loggedUser, setLoggedUser] = useState(null);

  const [buyer, setBuyer] = useState({
    nama: "",
    email: "",
    no_hp: "",
    alamat: "",
    catatan: "",
  });

  const [destQuery, setDestQuery] = useState("");
  const [destResults, setDestResults] = useState([]);
  const [destMode, setDestMode] = useState("");
  const [selectedDest, setSelectedDest] = useState(null);
  const [shippingRates, setShippingRates] = useState([]);
  const [shippingMode, setShippingMode] = useState("");
  const [loadingRates, setLoadingRates] = useState(false);
  const [selectedRate, setSelectedRate] = useState(null);

  const [paymentMethod, setPaymentMethod] = useState("");
  const [manualBankID, setManualBankID] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [voucherCode, setVoucherCode] = useState("");
  const [appliedVoucher, setAppliedVoucher] = useState("");
  const [pricingPreview, setPricingPreview] = useState(null);
  const [voucherBusy, setVoucherBusy] = useState(false);
  const [voucherError, setVoucherError] = useState("");

  useEffect(() => {
    setCart(getCart());
    const syncUser = () => {
      const { token, user } = getUserSession();
      if (token && user) {
        setUserToken(token);
        setLoggedUser(user);
        setBuyer((prev) => ({
          ...prev,
          nama: user.nama || prev.nama || "",
          email: user.email || prev.email || "",
          no_hp: user.no_hp || prev.no_hp || "",
        }));
      } else {
        setUserToken("");
        setLoggedUser(null);
      }
    };
    syncUser();
    window.addEventListener("auth-updated", syncUser);

    fetch(`${API_URL}/api/settings/public`)
      .then((r) => r.json())
      .then((data) => {
        setSettings(data);
        if (data.midtrans_enabled) setPaymentMethod("midtrans");
        else if (data.xendit_enabled) setPaymentMethod("xendit");
        else if (data.manual_enabled) setPaymentMethod("manual");
        if (data.manual_banks?.length > 0) setManualBankID(data.manual_banks[0].id);
      })
      .catch(() => setError("Gagal terhubung ke backend Go di " + API_URL));

    return () => {
      window.removeEventListener("auth-updated", syncUser);
    };
  }, []);

  const subtotal = cart.reduce((s, i) => s + i.harga * i.qty, 0);
  const totalWeight = cart.reduce((s, i) => s + (i.berat_gram || 500) * i.qty, 0);
  const shippingFee = selectedRate ? selectedRate.cost : 0;
  const grandTotal = subtotal + shippingFee;

  useEffect(() => {
    if (selectedDest && destQuery === selectedDest.label) return;
    const t = setTimeout(() => {
      if (destQuery.trim().length < 2) {
        setDestResults([]);
        return;
      }
      fetch(
        `${API_URL}/api/shipping/destinations?search=${encodeURIComponent(
          destQuery.trim()
        )}`
      )
        .then((r) => r.json())
        .then((res) => {
          setDestMode(res.mode || "");
          setDestResults(Array.isArray(res.data) ? res.data : []);
        })
        .catch(() => {});
    }, 300);
    return () => clearTimeout(t);
  }, [destQuery, selectedDest]);

  useEffect(() => {
    if (!selectedDest || totalWeight <= 0) {
      setShippingRates([]);
      setSelectedRate(null);
      return;
    }
    setLoadingRates(true);
    setSelectedRate(null);
    fetch(`${API_URL}/api/shipping/cost`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        destination_id: selectedDest.id,
        weight_gram: totalWeight,
      }),
    })
      .then((r) => r.json())
      .then((res) => {
        if (res.error) throw new Error(res.error);
        setShippingMode(res.mode || "");
        const list = Array.isArray(res.data) ? res.data : [];
        setShippingRates(list);
        if (list.length > 0) setSelectedRate(list[0]);
      })
      .catch((e) => setError("Ongkir: " + e.message))
      .finally(() => setLoadingRates(false));
  }, [selectedDest, totalWeight]);

  useEffect(() => {
    setPricingPreview(null);
    setAppliedVoucher("");
  }, [selectedDest, selectedRate]);

  const handleApplyVoucher = async () => {
    const code = voucherCode.trim().toUpperCase();
    if (!code) { setVoucherError("Masukkan kode voucher terlebih dahulu."); return; }
    setVoucherBusy(true);
    setVoucherError("");
    try {
      const headers = { "Content-Type": "application/json" };
      if (userToken) headers.Authorization = `Bearer ${userToken}`;
      const payload = {
        items: cart.map((item) => ({
          product_id: item.id,
          variant_id: item.variant_id || "",
          qty: item.qty,
        })),
        voucher_code: code,
        buyer_email: buyer.email,
      };
      if (selectedDest && selectedRate) {
        payload.shipping = {
          destination_id: selectedDest.id,
          courier_code: selectedRate.code,
          service: selectedRate.service,
        };
      }
      const response = await fetch(`${API_URL}/api/cart/calculate`, {
        method: "POST", headers, body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Voucher tidak dapat digunakan.");
      setAppliedVoucher(code);
      setPricingPreview(data);
      setVoucherError("");
    } catch (e) {
      setAppliedVoucher("");
      setPricingPreview(null);
      setVoucherError(e.message);
    } finally {
      setVoucherBusy(false);
    }
  };

  const handleQtyChange = (item, nextQty) => {
    setCart(updateCartQty(item.id, nextQty, item.variant_id || ""));
    setPricingPreview(null);
    setAppliedVoucher("");
  };

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    setError("");
    if (!selectedDest || !selectedRate) {
      setError("Pilih kecamatan/kota tujuan dan layanan kurir RajaOngkir.");
      return;
    }
    if (!paymentMethod) {
      setError("Pilih metode pembayaran.");
      return;
    }

    setSubmitting(true);
    try {
      const headers = { "Content-Type": "application/json" };
      if (userToken) headers["Authorization"] = `Bearer ${userToken}`;

      const res = await fetch(`${API_URL}/api/checkout`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          items: cart.map((c) => ({ product_id: c.id, variant_id: c.variant_id || "", qty: c.qty })),
          voucher_code: appliedVoucher,
          buyer: {
            ...buyer,
            destination_id: selectedDest.id,
            destination_label: selectedDest.label,
          },
          shipping: {
            courier_code: selectedRate.code,
            courier_name: selectedRate.name,
            service: selectedRate.service,
            description: selectedRate.description,
            etd: selectedRate.etd,
            cost: selectedRate.cost,
            weight_gram: totalWeight,
          },
          payment_method: paymentMethod,
          manual_bank_id: manualBankID,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Checkout gagal");
      clearCart();
      router.push(`/order/${data.id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (cart.length === 0) {
    return (
      <div className="card card-pad" style={{ marginTop: 28, textAlign: "center" }}>
        <h2 style={{ marginBottom: 8 }}>Keranjang Belanja Kosong</h2>
        <p style={{ color: "var(--go-muted)", marginBottom: 18 }}>
          Yuk pilih produk terlebih dahulu untuk mencoba checkout, RajaOngkir, dan
          pembayaran.
        </p>
        <Link href="/" className="btn btn-primary">
          Mulai Belanja
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handlePlaceOrder} style={{ marginTop: 26 }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 10,
          marginBottom: 18,
        }}
      >
        <h1 style={{ fontSize: "1.6rem" }}>Checkout Pesanan</h1>
        {!loggedUser && (
          <Link href="/login" className="btn btn-outline btn-sm">
            Masuk / Login Gmail agar pesanan tersimpan di akun
          </Link>
        )}
      </div>

      {error && <div className="alert alert-err">{error}</div>}

      <div className="two-col">
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          {/* 1. Produk */}
          <div className="card card-pad">
            <h2 className="section-title">1. Produk di Keranjang</h2>
            {cart.map((item) => (
              <div
                key={item.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                  padding: "12px 0",
                  borderBottom: "1px solid var(--go-border)",
                }}
              >
                <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                  <img
                    src={resolveMediaUrl(item.foto, DEFAULT_PRODUCT_IMAGE)} onError={(e) => { e.currentTarget.src = DEFAULT_PRODUCT_IMAGE; }}
                    alt={item.nama}
                    style={{
                      width: 58,
                      height: 58,
                      objectFit: "cover",
                      borderRadius: 12,
                    }}
                  />
                  <div>
                    <div style={{ fontWeight: 800, fontSize: "0.94rem" }}>{item.nama}{item.variant_name ? ` — ${item.variant_name}` : ""}</div>
                    <div style={{ fontSize: "0.82rem", color: "var(--go-subtle)" }}>
                      {formatRupiah(item.harga)} &bull; {item.berat_gram}g
                    </div>
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => handleQtyChange(item, item.qty - 1)}
                  >
                    -
                  </button>
                  <span style={{ minWidth: 24, textAlign: "center", fontWeight: 800 }}>
                    {item.qty}
                  </span>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => handleQtyChange(item, item.qty + 1)}
                  >
                    +
                  </button>
                </div>
              </div>
            ))}
            <div style={{ marginTop: 12, fontSize: "0.85rem", color: "var(--go-subtle)" }}>
              Total berat paket: <strong>{totalWeight} gram</strong> (
              {(totalWeight / 1000).toFixed(2)} kg)
            </div>
          </div>

          {/* 2. Alamat & RajaOngkir V2 */}
          <div className="card card-pad">
            <h2 className="section-title">2. Alamat &amp; Pengiriman RajaOngkir V2</h2>
            {settings && !settings.rajaongkir_live && (
              <div className="alert alert-info">
                <strong>Mode Simulasi Ongkir Aktif:</strong> Ketik kota seperti{" "}
                <em>Cikarang</em>, <em>Cianjur</em>, <em>Bandung</em>, <em>Surabaya</em>.
                Untuk tarif live seluruh kecamatan, isi API Key RajaOngkir V2 di{" "}
                <strong>Portal Admin</strong>.
              </div>
            )}

            <div className="form-row">
              <div className="form-group">
                <label>Nama Lengkap *</label>
                <input
                  className="input"
                  required
                  value={buyer.nama}
                  onChange={(e) => setBuyer({ ...buyer, nama: e.target.value })}
                  placeholder="Nama penerima"
                />
              </div>
              <div className="form-group">
                <label>No. HP / WhatsApp *</label>
                <input
                  className="input"
                  required
                  value={buyer.no_hp}
                  onChange={(e) => setBuyer({ ...buyer, no_hp: e.target.value })}
                  placeholder="0812xxxxxxxx"
                />
              </div>
            </div>

            <div className="form-group">
              <label>Email *</label>
              <input
                type="email"
                className="input"
                required
                value={buyer.email}
                onChange={(e) => setBuyer({ ...buyer, email: e.target.value })}
                placeholder="email@gmail.com"
              />
            </div>

            <div className="form-group">
              <label>
                Cari Kecamatan / Kota Tujuan (RajaOngkir V2) *{" "}
                {destMode && (
                  <span className="badge badge-info" style={{ marginLeft: 6 }}>
                    {destMode === "live" ? "Live Komerce" : "Mode Demo"}
                  </span>
                )}
              </label>
              <input
                className="input"
                value={destQuery}
                onChange={(e) => {
                  setDestQuery(e.target.value);
                  setSelectedDest(null);
                }}
                placeholder="Ketik minimal 2 huruf, misal: Cikarang, Cianjur, Bandung..."
              />
              {destResults.length > 0 && !selectedDest && (
                <div className="dropdown-results">
                  {destResults.map((d) => (
                    <div
                      key={d.id}
                      className="dropdown-item"
                      onClick={() => {
                        setSelectedDest(d);
                        setDestQuery(d.label);
                        setDestResults([]);
                      }}
                    >
                      {d.label}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="form-group">
              <label>Alamat Lengkap *</label>
              <textarea
                className="textarea"
                rows={2}
                required
                value={buyer.alamat}
                onChange={(e) => setBuyer({ ...buyer, alamat: e.target.value })}
                placeholder="Jalan, nomor rumah, blok, patokan..."
              />
            </div>

            <div className="form-group">
              <label>
                Pilih Kurir &amp; Layanan{" "}
                {shippingMode && (
                  <span className="badge badge-ok" style={{ marginLeft: 6 }}>
                    {shippingMode === "live" ? "Tarif Live" : "Tarif Simulasi"}
                  </span>
                )}
              </label>
              {!selectedDest ? (
                <p style={{ fontSize: "0.86rem", color: "var(--go-subtle)" }}>
                  Pilih kecamatan/kota tujuan terlebih dahulu.
                </p>
              ) : loadingRates ? (
                <p style={{ fontSize: "0.86rem", color: "var(--go-subtle)" }}>
                  Menghitung ongkir...
                </p>
              ) : (
                <div className="option-list">
                  {shippingRates.map((rate, idx) => {
                    const isSel =
                      selectedRate &&
                      selectedRate.code === rate.code &&
                      selectedRate.service === rate.service;
                    return (
                      <div
                        key={`${rate.code}-${rate.service}-${idx}`}
                        className={`option-card ${isSel ? "selected" : ""}`}
                        onClick={() => setSelectedRate(rate)}
                      >
                        <div>
                          <div style={{ fontWeight: 800 }}>
                            {rate.name} &mdash; {rate.service}
                          </div>
                          <div style={{ fontSize: "0.82rem", color: "var(--go-subtle)" }}>
                            {rate.description} &bull; Estimasi {rate.etd || "-"}
                          </div>
                        </div>
                        <div style={{ fontWeight: 800, color: "var(--go-green-dark)" }}>
                          {formatRupiah(rate.cost)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* 3. Metode Pembayaran */}
          <div className="card card-pad">
            <h2 className="section-title">3. Metode Pembayaran</h2>
            {!settings ? (
              <p>Memuat metode pembayaran...</p>
            ) : (
              <div className="option-list">
                {settings.midtrans_enabled && (
                  <div
                    className={`option-card ${paymentMethod === "midtrans" ? "selected" : ""}`}
                    onClick={() => setPaymentMethod("midtrans")}
                  >
                    <div>
                      <div style={{ fontWeight: 800 }}>
                        Midtrans Snap (QRIS, GoPay, VA Bank, Kartu Kredit)
                      </div>
                      <div style={{ fontSize: "0.82rem", color: "var(--go-subtle)" }}>
                        Konfirmasi otomatis via Webhook Midtrans
                      </div>
                    </div>
                    <span className="badge badge-ok">Otomatis</span>
                  </div>
                )}

                {settings.xendit_enabled && (
                  <div
                    className={`option-card ${paymentMethod === "xendit" ? "selected" : ""}`}
                    onClick={() => setPaymentMethod("xendit")}
                  >
                    <div>
                      <div style={{ fontWeight: 800 }}>
                        Xendit Invoice (VA, QRIS, OVO, DANA, Alfamart)
                      </div>
                      <div style={{ fontSize: "0.82rem", color: "var(--go-subtle)" }}>
                        Konfirmasi otomatis via Callback Xendit
                      </div>
                    </div>
                    <span className="badge badge-ok">Otomatis</span>
                  </div>
                )}

                {settings.manual_enabled && (
                  <div>
                    <div
                      className={`option-card ${paymentMethod === "manual" ? "selected" : ""}`}
                      onClick={() => setPaymentMethod("manual")}
                    >
                      <div>
                        <div style={{ fontWeight: 800 }}>
                          Transfer Bank Manual (Verifikasi Admin)
                        </div>
                        <div style={{ fontSize: "0.82rem", color: "var(--go-subtle)" }}>
                          Pilih rekening bank tujuan &amp; kirim konfirmasi transfer
                        </div>
                      </div>
                      <span className="badge badge-warn">Manual</span>
                    </div>

                    {paymentMethod === "manual" && settings.manual_banks?.length > 0 && (
                      <div
                        style={{
                          marginTop: 10,
                          padding: 14,
                          background: "#f8f9fa",
                          borderRadius: 16,
                          border: "1px solid var(--go-border)",
                        }}
                      >
                        <label
                          style={{
                            fontSize: "0.83rem",
                            fontWeight: 800,
                            display: "block",
                            marginBottom: 8,
                          }}
                        >
                          Pilih Rekening Tujuan:
                        </label>
                        <div className="option-list">
                          {settings.manual_banks.map((b) => (
                            <div
                              key={b.id}
                              className={`option-card ${manualBankID === b.id ? "selected" : ""}`}
                              onClick={() => setManualBankID(b.id)}
                            >
                              <div>
                                <strong>{b.bank}</strong> &mdash; {b.no_rek}
                                <div style={{ fontSize: "0.8rem", color: "var(--go-subtle)" }}>
                                  a.n. {b.atas_nama}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Ringkasan */}
        <div className="card card-pad" style={{ position: "sticky", top: 94 }}>
          <h2 className="section-title">Ringkasan Tagihan</h2>
          <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
            <input
              className="input"
              value={voucherCode}
              onChange={(e) => { setVoucherCode(e.target.value.toUpperCase()); setAppliedVoucher(""); setPricingPreview(null); }}
              placeholder="Masukkan kode voucher"
              aria-label="Kode voucher"
            />
            <button type="button" className="btn btn-outline btn-sm" onClick={handleApplyVoucher} disabled={voucherBusy}>
              {voucherBusy ? "Cek..." : "Pakai"}
            </button>
          </div>
          {voucherError && <div className="alert alert-err" style={{ marginBottom: 10 }}>{voucherError}</div>}
          {appliedVoucher && <div className="alert alert-ok" style={{ marginBottom: 10 }}>Voucher {appliedVoucher} berhasil diterapkan.</div>}
          <div className="summary-row">
            <span>Subtotal Harga Normal</span>
            <span>{formatRupiah(pricingPreview?.subtotal ?? subtotal)}</span>
          </div>
          {(pricingPreview?.product_discount ?? 0) > 0 && (
            <div className="summary-row" style={{ color: "var(--go-green-dark)" }}>
              <span>Diskon Produk</span>
              <span>-{formatRupiah(pricingPreview.product_discount)}</span>
            </div>
          )}
          {(pricingPreview?.voucher_discount ?? 0) > 0 && (
            <div className="summary-row" style={{ color: "var(--go-green-dark)" }}>
              <span>Voucher ({appliedVoucher})</span>
              <span>-{formatRupiah(pricingPreview.voucher_discount)}</span>
            </div>
          )}
          <div className="summary-row">
            <span>
              Ongkir {selectedRate ? `(${selectedRate.name} ${selectedRate.service})` : ""}
            </span>
            <span>{pricingPreview?.shipping_verified ? formatRupiah(pricingPreview.shipping_fee) : (shippingFee ? formatRupiah(shippingFee) : "-")}</span>
          </div>
          {paymentMethod === "manual" && (
            <div className="summary-row" style={{ color: "var(--go-subtle)", fontSize: "0.82rem" }}>
              <span>Kode Unik Transfer</span>
              <span>+3 digit acak</span>
            </div>
          )}
          <div className="summary-row summary-total">
            <span>Total Bayar</span>
            <span style={{ color: "var(--go-green-dark)" }}>{formatRupiah(pricingPreview ? (pricingPreview.shipping_verified ? pricingPreview.grand_total : pricingPreview.discounted_subtotal + shippingFee) : grandTotal)}</span>
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: "100%", marginTop: 18, padding: "14px 18px" }}
            disabled={submitting}
          >
            {submitting ? "Memproses Pesanan..." : "Buat Pesanan & Bayar"}
          </button>
        </div>
      </div>
    </form>
  );
}
