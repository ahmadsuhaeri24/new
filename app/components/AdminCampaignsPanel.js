"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { API_URL, formatDateTime, resolveMediaUrl } from "../lib/api";
import { MailIcon, SendIcon, UploadIcon, WhatsAppIcon } from "./AdminIcons";

const EMPTY_CAMPAIGN = {
  judul: "",
  pesan: "Halo {nama},\n\nAda promo spesial minggu ini di {toko}! Dapatkan penawaran terbaik untuk perlengkapan pilihan Anda sebelum kehabisan.",
  channel: "both",
  target: "all",
  custom_targets: "",
  gambar: "",
  link_url: "/#katalog",
  cta_text: "Lihat Promo Sekarang",
};

const CHANNEL_LABELS = {
  email: "Email Company",
  whatsapp: "WhatsApp Gateway",
  both: "Email + WhatsApp",
};

const TARGET_LABELS = {
  all: "Semua Pelanggan",
  buyers: "Sudah Pernah Belanja",
  non_buyers: "Belum Pernah Belanja",
  custom: "Daftar Manual (Custom)",
};

function campaignStatusMeta(status) {
  switch (status) {
    case "SENT":
      return { label: "Terkirim", cls: "badge-ok" };
    case "PARTIAL":
      return { label: "Sebagian Terkirim", cls: "badge-warn" };
    case "FAILED":
      return { label: "Gagal", cls: "badge-err" };
    default:
      return { label: "Draft", cls: "badge-info" };
  }
}

async function parseJsonSafe(res) {
  const text = await res.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Respon server tidak valid (HTTP ${res.status})`);
  }
}

export default function AdminCampaignsPanel({
  campaigns = [],
  settings,
  token,
  onCampaignsChange,
  onOpenIntegration,
  onNotify,
  onError,
}) {
  const fileInputRef = useRef(null);
  const [statusFilter, setStatusFilter] = useState("ALL");

  // Modal Create/Edit
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_CAMPAIGN);
  const [previewTab, setPreviewTab] = useState("email");
  const [audienceInfo, setAudienceInfo] = useState(null);
  const [loadingAudience, setLoadingAudience] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [modalErr, setModalErr] = useState("");

  // Sending / Logs / Delete modals
  const [sendingId, setSendingId] = useState("");
  const [logModal, setLogModal] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const smtpReady = Boolean(settings?.smtp?.enabled && settings?.smtp?.host);
  const waReady = Boolean(
    settings?.wa_gateway?.enabled &&
      (settings?.wa_gateway?.api_key || settings?.wa_gateway?.device_id)
  );
  const storeName = settings?.store_name || "BEDILER INDONESIA";

  const stats = useMemo(() => {
    const total = campaigns.length;
    const sent = campaigns.filter((c) => c.status === "SENT" || c.status === "PARTIAL").length;
    const totalEmail = campaigns.reduce((s, c) => s + Number(c.sent_email || 0), 0);
    const totalWA = campaigns.reduce((s, c) => s + Number(c.sent_wa || 0), 0);
    return { total, sent, totalEmail, totalWA };
  }, [campaigns]);

  const visibleCampaigns = useMemo(() => {
    if (statusFilter === "ALL") return campaigns;
    return campaigns.filter((c) => c.status === statusFilter);
  }, [campaigns, statusFilter]);

  // Fetch live audience estimate whenever modal target changes
  useEffect(() => {
    if (!modalOpen || !token) return;
    let active = true;
    setLoadingAudience(true);
    const params = new URLSearchParams({ target: form.target });
    if (form.target === "custom") params.set("custom", form.custom_targets || "");

    const timer = setTimeout(() => {
      fetch(`${API_URL}/api/admin/campaigns/audience?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (active && d) setAudienceInfo(d);
        })
        .catch(() => {})
        .finally(() => {
          if (active) setLoadingAudience(false);
        });
    }, 220);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [modalOpen, form.target, form.custom_targets, token]);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...EMPTY_CAMPAIGN });
    setPreviewTab("email");
    setModalErr("");
    setModalOpen(true);
  };

  const openEdit = (c) => {
    setEditing(c);
    setForm({
      judul: c.judul || "",
      pesan: c.pesan || "",
      channel: c.channel || "both",
      target: c.target || "all",
      custom_targets: c.custom_targets || "",
      gambar: c.gambar || "",
      link_url: c.link_url || "",
      cta_text: c.cta_text || "",
    });
    setPreviewTab(c.channel === "whatsapp" ? "whatsapp" : "email");
    setModalErr("");
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving || uploading) return;
    setModalOpen(false);
    setEditing(null);
    setModalErr("");
  };

  const insertVariable = (tokenStr) => {
    setForm((prev) => ({ ...prev, pesan: `${prev.pesan}${tokenStr}` }));
  };

  const handleUploadImage = async (file) => {
    if (!file) return;
    setModalErr("");
    if (file.size > 5 * 1024 * 1024) {
      setModalErr("Ukuran gambar campaign maksimal 5 MB.");
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("image", file);
      const res = await fetch(`${API_URL}/api/admin/campaigns/upload`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const data = await parseJsonSafe(res);
      if (!res.ok) throw new Error(data.error || "Gagal mengunggah gambar");
      setForm((prev) => ({ ...prev, gambar: data.url }));
    } catch (err) {
      setModalErr(err.message);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const saveAndOptionallySend = async (sendNow = false) => {
    setModalErr("");
    if (!form.judul.trim() || !form.pesan.trim()) {
      setModalErr("Judul campaign dan isi pesan wajib diisi.");
      return;
    }
    if (form.target === "custom" && !form.custom_targets.trim()) {
      setModalErr("Masukkan minimal 1 email atau nomor WhatsApp pada Daftar Manual.");
      return;
    }

    setSaving(true);
    try {
      const isEdit = Boolean(editing);
      const url = isEdit
        ? `${API_URL}/api/admin/campaigns/${editing.id}`
        : `${API_URL}/api/admin/campaigns`;
      const res = await fetch(url, {
        method: isEdit ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(form),
      });
      let saved = await parseJsonSafe(res);
      if (!res.ok) throw new Error(saved.error || "Gagal menyimpan campaign");

      let nextList = isEdit
        ? campaigns.map((c) => (c.id === saved.id ? saved : c))
        : [saved, ...campaigns];
      onCampaignsChange(nextList);

      if (sendNow) {
        const sendRes = await fetch(`${API_URL}/api/admin/campaigns/${saved.id}/send`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        });
        const sendData = await parseJsonSafe(sendRes);
        if (!sendRes.ok) {
          throw new Error(sendData.error || "Campaign tersimpan sebagai Draft, namun pengiriman gagal.");
        }
        saved = sendData;
        nextList = nextList.map((c) => (c.id === saved.id ? saved : c));
        onCampaignsChange(nextList);
        onNotify(
          `Campaign "${saved.judul}" diproses! Email terkirim: ${saved.sent_email}, WA terkirim: ${saved.sent_wa}.`
        );
      } else {
        onNotify(`Campaign "${saved.judul}" disimpan sebagai Draft.`);
      }

      setModalOpen(false);
      setEditing(null);
    } catch (err) {
      setModalErr(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleSendNow = async (c) => {
    if (
      !confirm(
        `Kirim campaign "${c.judul}" melalui ${CHANNEL_LABELS[c.channel] || c.channel} ke target ${TARGET_LABELS[c.target] || c.target}?`
      )
    ) {
      return;
    }
    setSendingId(c.id);
    try {
      const res = await fetch(`${API_URL}/api/admin/campaigns/${c.id}/send`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await parseJsonSafe(res);
      if (!res.ok) throw new Error(data.error || "Gagal mengirim campaign");
      onCampaignsChange(campaigns.map((x) => (x.id === data.id ? data : x)));
      onNotify(
        `Broadcast "${data.judul}" selesai! Email: ${data.sent_email} terkirim (${data.failed_email} gagal), WA: ${data.sent_wa} terkirim (${data.failed_wa} gagal).`
      );
    } catch (err) {
      onError(err.message);
    } finally {
      setSendingId("");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`${API_URL}/api/admin/campaigns/${deleteTarget.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await parseJsonSafe(res);
      if (!res.ok) throw new Error(data.error || "Gagal menghapus campaign");
      onCampaignsChange(campaigns.filter((c) => c.id !== deleteTarget.id));
      onNotify(`Campaign "${deleteTarget.judul}" berhasil dihapus.`);
      setDeleteTarget(null);
    } catch (err) {
      onError(err.message);
    } finally {
      setDeleting(false);
    }
  };

  const renderedPreviewMsg = (form.pesan || "")
    .replace(/\{nama\}/gi, "Budi Santoso")
    .replace(/\{toko\}/gi, storeName);
  const renderedPreviewTitle = (form.judul || "Judul Campaign Promo Anda")
    .replace(/\{nama\}/gi, "Budi Santoso")
    .replace(/\{toko\}/gi, storeName);

  return (
    <div className="admin-stack">
      {/* 1. Channel Readiness Bar */}
      <div className="campaign-channel-strip">
        <div className="channel-status-card">
          <div className="channel-status-icon email">
            <MailIcon size={18} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="channel-status-title">Email Company (SMTP)</div>
            <div className="channel-status-sub">
              {smtpReady
                ? `${settings.smtp.from_email || settings.smtp.username} (${settings.smtp.host}:${settings.smtp.port || 465})`
                : "Belum dikonfigurasi atau nonaktif"}
            </div>
          </div>
          <span className={`badge ${smtpReady ? "badge-ok" : "badge-warn"}`}>
            {smtpReady ? "Siap Kirim" : "Perlu Setup"}
          </span>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => onOpenIntegration && onOpenIntegration("smtp")}
          >
            Atur SMTP
          </button>
        </div>

        <div className="channel-status-card">
          <div className="channel-status-icon wa">
            <WhatsAppIcon size={18} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="channel-status-title">WhatsApp Gateway</div>
            <div className="channel-status-sub">
              {waReady
                ? `Provider: ${(settings.wa_gateway.provider || "fonnte").toUpperCase()} ${settings.wa_gateway.sender_number ? `• ${settings.wa_gateway.sender_number}` : ""}`
                : "Belum dikonfigurasi atau nonaktif"}
            </div>
          </div>
          <span className={`badge ${waReady ? "badge-ok" : "badge-warn"}`}>
            {waReady ? "Terhubung" : "Perlu Setup"}
          </span>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => onOpenIntegration && onOpenIntegration("whatsapp")}
          >
            Atur WA Gateway
          </button>
        </div>
      </div>

      {/* 2. KPI Summary */}
      <div className="admin-kpi-grid">
        <div className="admin-kpi-card">
          <div className="admin-kpi-label">Total Campaign</div>
          <div className="admin-kpi-val">{stats.total}</div>
          <div className="admin-kpi-sub">{stats.sent} sudah dikirim</div>
        </div>
        <div className="admin-kpi-card admin-kpi-accent">
          <div className="admin-kpi-label">Email Terkirim</div>
          <div className="admin-kpi-val" style={{ color: "var(--info-text)" }}>
            {stats.totalEmail}
          </div>
          <div className="admin-kpi-sub">Via SMTP Email Company</div>
        </div>
        <div className="admin-kpi-card">
          <div className="admin-kpi-label">WhatsApp Terkirim</div>
          <div className="admin-kpi-val" style={{ color: "var(--go-green-dark)" }}>
            {stats.totalWA}
          </div>
          <div className="admin-kpi-sub">Via WhatsApp Gateway</div>
        </div>
        <div className="admin-kpi-card">
          <div className="admin-kpi-label">Total Jangkauan</div>
          <div className="admin-kpi-val">{stats.totalEmail + stats.totalWA}</div>
          <div className="admin-kpi-sub">Akumulasi pesan terkirim</div>
        </div>
      </div>

      {/* 3. Campaigns List Card */}
      <div className="card card-pad">
        <div className="admin-prod-head">
          <div>
            <h2 className="section-title" style={{ marginBottom: 2 }}>
              Daftar Campaign &amp; Broadcast Promo
            </h2>
            <p style={{ fontSize: "0.84rem", color: "var(--go-subtle)" }}>
              Kirim info promo, diskon, atau produk baru serentak ke pelanggan melalui Email Perusahaan (SMTP) dan WhatsApp Gateway.
            </p>
          </div>
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            + Buat Campaign Baru
          </button>
        </div>

        <div className="order-filter-tabs" style={{ marginBottom: 18 }}>
          {[
            { key: "ALL", label: "Semua", count: campaigns.length },
            { key: "DRAFT", label: "Draft", count: campaigns.filter((c) => c.status === "DRAFT").length },
            { key: "SENT", label: "Terkirim", count: campaigns.filter((c) => c.status === "SENT").length },
            { key: "PARTIAL", label: "Sebagian", count: campaigns.filter((c) => c.status === "PARTIAL").length },
            { key: "FAILED", label: "Gagal", count: campaigns.filter((c) => c.status === "FAILED").length },
          ].map((f) => (
            <button
              key={f.key}
              type="button"
              className={`filter-chip ${statusFilter === f.key ? "active" : ""}`}
              onClick={() => setStatusFilter(f.key)}
            >
              <span>{f.label}</span>
              <span className="filter-chip-count">{f.count}</span>
            </button>
          ))}
        </div>

        {visibleCampaigns.length === 0 ? (
          <div className="admin-empty-box">
            <p style={{ fontWeight: 700, marginBottom: 6 }}>
              Belum ada campaign yang dibuat.
            </p>
            <p style={{ fontSize: "0.84rem", color: "var(--go-subtle)", marginBottom: 14 }}>
              Buat campaign promo pertama Anda dan kirim lewat Email Perusahaan atau WhatsApp Gateway.
            </p>
            <button type="button" className="btn btn-primary btn-sm" onClick={openCreate}>
              + Buat Campaign Pertama
            </button>
          </div>
        ) : (
          <div className="admin-campaign-list">
            {visibleCampaigns.map((c) => {
              const st = campaignStatusMeta(c.status);
              const isSending = sendingId === c.id;
              return (
                <div key={c.id} className="admin-campaign-item">
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="admin-slider-top-row">
                      <span className={`badge ${st.cls}`}>{st.label}</span>
                      <span className="badge badge-info">
                        {CHANNEL_LABELS[c.channel] || c.channel}
                      </span>
                      <span className="admin-slider-link-tag">
                        Target: {TARGET_LABELS[c.target] || c.target}
                      </span>
                    </div>

                    <h3 className="admin-slider-title" style={{ marginTop: 4 }}>
                      {c.judul}
                    </h3>
                    <p className="admin-slider-sub">{c.pesan}</p>

                    <div className="campaign-metrics-row">
                      <span>
                        Email: <strong>{c.sent_email || 0}</strong> terkirim
                        {c.failed_email > 0 ? ` (${c.failed_email} gagal)` : ""}
                      </span>
                      <span className="meta-sep">&bull;</span>
                      <span>
                        WhatsApp: <strong>{c.sent_wa || 0}</strong> terkirim
                        {c.failed_wa > 0 ? ` (${c.failed_wa} gagal)` : ""}
                      </span>
                      <span className="meta-sep">&bull;</span>
                      <span>
                        {c.last_sent_at
                          ? `Terakhir dikirim: ${formatDateTime(c.last_sent_at)}`
                          : `Dibuat: ${formatDateTime(c.created_at)}`}
                      </span>
                    </div>
                  </div>

                  <div className="admin-slider-actions">
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={isSending}
                      onClick={() => handleSendNow(c)}
                    >
                      <SendIcon size={14} />
                      <span>
                        {isSending
                          ? "Mengirim..."
                          : c.status === "DRAFT"
                          ? "Kirim Sekarang"
                          : "Kirim Ulang"}
                      </span>
                    </button>

                    {Array.isArray(c.logs) && c.logs.length > 0 && (
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => setLogModal(c)}
                      >
                        Log ({c.logs.length})
                      </button>
                    )}

                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => openEdit(c)}
                    >
                      Edit
                    </button>

                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => setDeleteTarget(c)}
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 4. CREATE / EDIT CAMPAIGN MODAL */}
      {modalOpen && (
        <div className="modal-backdrop" onClick={closeModal}>
          <div
            className="modal-box slider-modal-box"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="prod-modal-head">
              <div>
                <h3>{editing ? "Edit Campaign" : "Buat Campaign Baru"}</h3>
                <p>
                  Susun pesan promo, pilih channel Email Company / WhatsApp Gateway, dan lihat pratinjau sebelum dikirim.
                </p>
              </div>
              <button
                type="button"
                className="profile-close-btn"
                onClick={closeModal}
                aria-label="Tutup modal"
              >
                ✕
              </button>
            </div>

            {modalErr && <div className="alert alert-err">{modalErr}</div>}

            <div className="slider-modal-grid">
              {/* LEFT: FORM */}
              <div>
                <div className="form-group">
                  <label>Channel Pengiriman *</label>
                  <div className="channel-selector-grid">
                    {[
                      { key: "email", label: "Email Company", desc: "Via SMTP" },
                      { key: "whatsapp", label: "WhatsApp", desc: "Via WA Gateway" },
                      { key: "both", label: "Email + WA", desc: "Kirim keduanya" },
                    ].map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        className={`channel-pick-btn ${
                          form.channel === opt.key ? "selected" : ""
                        }`}
                        onClick={() => {
                          setForm({ ...form, channel: opt.key });
                          if (opt.key === "whatsapp") setPreviewTab("whatsapp");
                          else if (opt.key === "email") setPreviewTab("email");
                        }}
                      >
                        <strong>{opt.label}</strong>
                        <span>{opt.desc}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="form-group">
                  <label>Target Penerima *</label>
                  <select
                    className="select"
                    value={form.target}
                    onChange={(e) => setForm({ ...form, target: e.target.value })}
                  >
                    <option value="all">Semua Pelanggan Terdaftar &amp; Pembeli</option>
                    <option value="buyers">Pelanggan yang Sudah Pernah Belanja</option>
                    <option value="non_buyers">Pelanggan Terdaftar Belum Belanja</option>
                    <option value="custom">Daftar Manual (Input Email / No. WA)</option>
                  </select>
                </div>

                {form.target === "custom" && (
                  <div className="form-group">
                    <label>Daftar Email / Nomor WhatsApp Manual *</label>
                    <textarea
                      className="textarea"
                      rows={3}
                      placeholder={"Pisahkan dengan koma atau baris baru, contoh:\nbudi@gmail.com\n081234567890"}
                      value={form.custom_targets}
                      onChange={(e) =>
                        setForm({ ...form, custom_targets: e.target.value })
                      }
                    />
                  </div>
                )}

                <div className="audience-summary-pill">
                  {loadingAudience ? (
                    <span>Menghitung jangkauan penerima...</span>
                  ) : audienceInfo ? (
                    <span>
                      Estimasi Penerima: <strong>{audienceInfo.total_contacts} kontak</strong>{" "}
                      ({audienceInfo.email_count} Email &bull; {audienceInfo.wa_count} WhatsApp)
                    </span>
                  ) : (
                    <span>Siap mengirim ke segmen terpilih</span>
                  )}
                </div>

                <div className="form-group">
                  <label>Judul Campaign / Subjek Email *</label>
                  <input
                    className="input"
                    required
                    placeholder="Contoh: Promo Akhir Tahun BEDILER INDONESIA — Diskon 20%!"
                    value={form.judul}
                    onChange={(e) => setForm({ ...form, judul: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: 6,
                    }}
                  >
                    <label style={{ marginBottom: 0 }}>Isi Pesan Promo *</label>
                    <div className="var-chips">
                      <button type="button" onClick={() => insertVariable(" {nama}")}>
                        + {"{nama}"}
                      </button>
                      <button type="button" onClick={() => insertVariable(" {toko}")}>
                        + {"{toko}"}
                      </button>
                    </div>
                  </div>
                  <textarea
                    className="textarea"
                    rows={5}
                    required
                    placeholder="Tulis pesan promo menarik... Gunakan {nama} untuk menyapa nama pelanggan otomatis."
                    value={form.pesan}
                    onChange={(e) => setForm({ ...form, pesan: e.target.value })}
                  />
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Teks Tombol CTA (Email)</label>
                    <input
                      className="input"
                      placeholder="Lihat Promo Sekarang"
                      value={form.cta_text}
                      onChange={(e) => setForm({ ...form, cta_text: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label>Link Tujuan Promo (Opsional)</label>
                    <input
                      className="input"
                      placeholder="/#katalog atau https://..."
                      value={form.link_url}
                      onChange={(e) => setForm({ ...form, link_url: e.target.value })}
                    />
                  </div>
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>Gambar Promo (Opsional)</label>
                  <div style={{ display: "flex", gap: 8 }}>
                    <input
                      className="input"
                      placeholder="URL gambar atau klik Upload"
                      value={form.gambar}
                      onChange={(e) => setForm({ ...form, gambar: e.target.value })}
                    />
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      style={{ whiteSpace: "nowrap" }}
                      disabled={uploading}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <UploadIcon size={14} />
                      <span>{uploading ? "..." : "Upload"}</span>
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      style={{ display: "none" }}
                      onChange={(e) => handleUploadImage(e.target.files?.[0])}
                    />
                  </div>
                </div>
              </div>

              {/* RIGHT: LIVE PREVIEW (EMAIL + WHATSAPP) */}
              <div>
                <div className="campaign-preview-box">
                  <div className="campaign-preview-tabs">
                    <button
                      type="button"
                      className={previewTab === "email" ? "active" : ""}
                      onClick={() => setPreviewTab("email")}
                    >
                      <MailIcon size={14} />
                      <span>Pratinjau Email</span>
                    </button>
                    <button
                      type="button"
                      className={previewTab === "whatsapp" ? "active" : ""}
                      onClick={() => setPreviewTab("whatsapp")}
                    >
                      <WhatsAppIcon size={14} />
                      <span>Pratinjau WhatsApp</span>
                    </button>
                  </div>

                  {previewTab === "email" ? (
                    <div className="email-mockup">
                      <div className="email-mockup-head">
                        <div>
                          <strong>{storeName}</strong>
                        </div>
                        <div style={{ fontSize: "0.7rem", opacity: 0.78 }}>
                          Info Promo &amp; Penawaran Resmi
                        </div>
                      </div>
                      <div className="email-mockup-body">
                        {form.gambar && (
                          <img
                            src={resolveMediaUrl(form.gambar, "")}
                            alt="Banner promo"
                            className="email-mockup-img"
                          />
                        )}
                        <div className="email-mockup-subject">
                          {renderedPreviewTitle}
                        </div>
                        <div className="email-mockup-text">
                          {renderedPreviewMsg || "Isi pesan promo Anda akan tampil di sini..."}
                        </div>
                        {form.link_url && (
                          <span className="email-mockup-btn">
                            {form.cta_text || "Lihat Promo Sekarang"} &rarr;
                          </span>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="wa-mockup">
                      <div className="wa-mockup-header">
                        <span className="wa-avatar-dot">WA</span>
                        <div>
                          <div style={{ fontWeight: 800, fontSize: "0.82rem" }}>
                            {storeName}
                          </div>
                          <div style={{ fontSize: "0.68rem", opacity: 0.8 }}>
                            Official WhatsApp Gateway
                          </div>
                        </div>
                      </div>
                      <div className="wa-mockup-chat">
                        <div className="wa-bubble">
                          {form.gambar && (
                            <img
                              src={resolveMediaUrl(form.gambar, "")}
                              alt="Lampiran WA"
                              className="wa-bubble-img"
                            />
                          )}
                          <div className="wa-bubble-title">{renderedPreviewTitle}</div>
                          <div className="wa-bubble-text">
                            {renderedPreviewMsg || "Isi pesan WhatsApp tampil di sini..."}
                          </div>
                          {form.link_url && (
                            <div className="wa-bubble-link">{form.link_url}</div>
                          )}
                          <div className="wa-bubble-time">Baru saja ✓✓</div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="prod-modal-footer">
              <button
                type="button"
                className="btn btn-outline"
                onClick={closeModal}
                disabled={saving || uploading}
              >
                Batal
              </button>
              <button
                type="button"
                className="btn btn-outline"
                disabled={saving || uploading}
                onClick={() => saveAndOptionallySend(false)}
              >
                {saving ? "Menyimpan..." : "Simpan sebagai Draft"}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={saving || uploading}
                onClick={() => saveAndOptionallySend(true)}
              >
                <SendIcon size={14} />
                <span>{saving ? "Mengirim..." : "Simpan & Kirim Sekarang"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. DELIVERY LOGS MODAL */}
      {logModal && (
        <div className="modal-backdrop" onClick={() => setLogModal(null)}>
          <div
            className="modal-box"
            style={{ maxWidth: 740, maxHeight: "88vh", overflowY: "auto" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="prod-modal-head">
              <div>
                <h3>Log Pengiriman: {logModal.judul}</h3>
                <p>
                  Email: {logModal.sent_email} terkirim / {logModal.failed_email} gagal &bull;{" "}
                  WhatsApp: {logModal.sent_wa} terkirim / {logModal.failed_wa} gagal
                </p>
              </div>
              <button
                type="button"
                className="profile-close-btn"
                onClick={() => setLogModal(null)}
              >
                ✕
              </button>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Penerima</th>
                    <th>Channel</th>
                    <th>Status</th>
                    <th>Keterangan</th>
                    <th>Waktu</th>
                  </tr>
                </thead>
                <tbody>
                  {(logModal.logs || []).map((lg, idx) => (
                    <tr key={`${lg.recipient}-${lg.channel}-${idx}`}>
                      <td>
                        <strong>{lg.recipient}</strong>
                        {lg.name && (
                          <div style={{ fontSize: "0.74rem", color: "var(--go-subtle)" }}>
                            {lg.name}
                          </div>
                        )}
                      </td>
                      <td>
                        <span className="badge badge-info">
                          {lg.channel === "whatsapp" ? "WhatsApp" : "Email"}
                        </span>
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            lg.status === "SENT" ? "badge-ok" : "badge-err"
                          }`}
                        >
                          {lg.status === "SENT" ? "Terkirim" : "Gagal"}
                        </span>
                      </td>
                      <td style={{ fontSize: "0.78rem", color: "var(--go-muted)" }}>
                        {lg.error || "Berhasil dikirim"}
                      </td>
                      <td style={{ fontSize: "0.76rem", color: "var(--go-subtle)" }}>
                        {formatDateTime(lg.sent_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 6. DELETE MODAL */}
      {deleteTarget && (
        <div
          className="modal-backdrop"
          onClick={() => !deleting && setDeleteTarget(null)}
        >
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ fontSize: "1.18rem", marginBottom: 8 }}>Hapus Campaign?</h3>
            <p style={{ fontSize: "0.86rem", color: "var(--go-muted)", marginBottom: 14 }}>
              Campaign <strong>{deleteTarget.judul}</strong> beserta riwayat log pengirimannya akan dihapus permanen.
            </p>
            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
              >
                Batal
              </button>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={handleConfirmDelete}
                disabled={deleting}
              >
                {deleting ? "Menghapus..." : "Ya, Hapus"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
