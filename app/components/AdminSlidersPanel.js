"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { API_URL, resolveMediaUrl } from "../lib/api";
import { CalendarIcon, UploadIcon } from "./AdminIcons";

const PRESET_BANNERS = [
  {
    label: "Tactical Olive",
    url: "/images/sliders/banner-tactical-olive.svg",
  },
  {
    label: "Forest Outdoor",
    url: "/images/sliders/banner-forest-gear.svg",
  },
  {
    label: "Charcoal Gold",
    url: "/images/sliders/banner-charcoal-gold.svg",
  },
];

function pad2(n) {
  return String(n).padStart(2, "0");
}

function toDateInputValue(d) {
  if (!d) return "";
  const dt = d instanceof Date ? d : new Date(d);
  if (Number.isNaN(dt.getTime())) return "";
  return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
}

function toTimeInputValue(d, fallback = "") {
  if (!d) return fallback;
  const dt = d instanceof Date ? d : new Date(d);
  if (Number.isNaN(dt.getTime())) return fallback;
  return `${pad2(dt.getHours())}:${pad2(dt.getMinutes())}`;
}

function formatDateID(iso) {
  if (!iso) return "Tanpa batas";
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

function formatLongDatePreview(dateStr, timeStr) {
  if (!dateStr) return "Tanpa batas waktu (tayang terus sampai dinonaktifkan)";
  const d = new Date(`${dateStr}T${timeStr || "23:59"}:00`);
  if (Number.isNaN(d.getTime())) return "-";
  const datePart = new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(d);
  return `${datePart}, pukul ${timeStr || "23:59"}`;
}

export function getSliderScheduleState(slider, nowMs) {
  if (!slider) return { code: "INACTIVE", label: "Nonaktif", cls: "badge-warn", hint: "" };
  if (slider.aktif === false) {
    return {
      code: "INACTIVE",
      label: "Nonaktif",
      cls: "badge-warn",
      hint: "Dimatikan manual oleh admin",
    };
  }
  const startMs = slider.start_at ? new Date(slider.start_at).getTime() : null;
  const endMs = slider.end_at ? new Date(slider.end_at).getTime() : null;

  if (endMs && !Number.isNaN(endMs) && nowMs > endMs) {
    const daysAgo = Math.max(0, Math.floor((nowMs - endMs) / 86400000));
    return {
      code: "EXPIRED",
      label: "Kedaluwarsa (Otomatis Hilang)",
      cls: "badge-err",
      hint:
        daysAgo === 0
          ? "Baru saja melewati batas waktu — sudah tidak tampil di frontend"
          : `Sudah lewat ${daysAgo} hari — otomatis disembunyikan di frontend`,
    };
  }
  if (startMs && !Number.isNaN(startMs) && nowMs < startMs) {
    const daysTo = Math.ceil((startMs - nowMs) / 86400000);
    return {
      code: "SCHEDULED",
      label: "Terjadwal",
      cls: "badge-info",
      hint: `Akan tayang otomatis dalam ${daysTo} hari lagi`,
    };
  }
  if (endMs && !Number.isNaN(endMs)) {
    const diffMs = endMs - nowMs;
    const hours = Math.floor(diffMs / 3600000);
    const days = Math.floor(hours / 24);
    const hint =
      days >= 1
        ? `Sedang tayang • sisa ${days} hari lagi`
        : hours >= 1
        ? `Sedang tayang • berakhir dalam ${hours} jam`
        : "Sedang tayang • berakhir kurang dari 1 jam";
    return { code: "LIVE", label: "Tayang Sekarang", cls: "badge-ok", hint };
  }
  return {
    code: "LIVE",
    label: "Tayang Sekarang",
    cls: "badge-ok",
    hint: "Tayang aktif tanpa tanggal berakhir",
  };
}

function makeDefaultForm() {
  const now = new Date();
  const nextWeek = new Date(now.getTime() + 7 * 86400000);
  return {
    judul: "",
    subjudul: "",
    badge: "PROMO SPESIAL",
    gambar: "/images/sliders/banner-tactical-olive.svg",
    link_url: "/#katalog",
    cta_text: "Belanja Sekarang",
    show_overlay: true,
    urutan: "1",
    aktif: true,
    start_date: toDateInputValue(now),
    start_time: "00:00",
    end_date: toDateInputValue(nextWeek),
    end_time: "23:59",
  };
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

export default function AdminSlidersPanel({
  sliders = [],
  token,
  onSlidersChange,
  onNotify,
  onError,
}) {
  const fileInputRef = useRef(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [filter, setFilter] = useState("ALL");

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(makeDefaultForm);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [modalErr, setModalErr] = useState("");

  // Delete & Busy state
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [busyId, setBusyId] = useState("");

  // Perbarui jam lokal tiap 30 detik agar status kedaluwarsa di admin ikut akurat otomatis
  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  const enriched = useMemo(
    () =>
      sliders.map((sl) => ({
        ...sl,
        scheduleState: getSliderScheduleState(sl, nowMs),
      })),
    [sliders, nowMs]
  );

  const stats = useMemo(() => {
    const total = enriched.length;
    const live = enriched.filter((s) => s.scheduleState.code === "LIVE").length;
    const scheduled = enriched.filter((s) => s.scheduleState.code === "SCHEDULED").length;
    const expired = enriched.filter((s) => s.scheduleState.code === "EXPIRED").length;
    const inactive = enriched.filter((s) => s.scheduleState.code === "INACTIVE").length;
    return { total, live, scheduled, expired, inactive };
  }, [enriched]);

  const visibleSliders = useMemo(() => {
    if (filter === "ALL") return enriched;
    return enriched.filter((s) => s.scheduleState.code === filter);
  }, [enriched, filter]);

  const openCreateModal = () => {
    setEditing(null);
    const base = makeDefaultForm();
    base.urutan = String(sliders.length + 1);
    setForm(base);
    setModalErr("");
    setModalOpen(true);
  };

  const openEditModal = (sl) => {
    setEditing(sl);
    setForm({
      judul: sl.judul || "",
      subjudul: sl.subjudul || "",
      badge: sl.badge || "",
      gambar: sl.gambar || "/images/sliders/banner-tactical-olive.svg",
      link_url: sl.link_url || "",
      cta_text: sl.cta_text || "",
      show_overlay: sl.show_overlay !== false,
      urutan: String(sl.urutan || 1),
      aktif: sl.aktif !== false,
      start_date: sl.start_at ? toDateInputValue(sl.start_at) : "",
      start_time: sl.start_at ? toTimeInputValue(sl.start_at, "00:00") : "00:00",
      end_date: sl.end_at ? toDateInputValue(sl.end_at) : "",
      end_time: sl.end_at ? toTimeInputValue(sl.end_at, "23:59") : "23:59",
    });
    setModalErr("");
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving || uploading) return;
    setModalOpen(false);
    setEditing(null);
    setModalErr("");
  };

  const applyEndPreset = (days) => {
    const baseDate = form.start_date
      ? new Date(`${form.start_date}T00:00:00`)
      : new Date();
    const startRef = Number.isNaN(baseDate.getTime()) ? new Date() : baseDate;
    if (days === "END_OF_MONTH") {
      const eom = new Date(startRef.getFullYear(), startRef.getMonth() + 1, 0);
      setForm((prev) => ({
        ...prev,
        start_date: prev.start_date || toDateInputValue(new Date()),
        end_date: toDateInputValue(eom),
        end_time: "23:59",
      }));
      return;
    }
    if (days === "NONE") {
      setForm((prev) => ({ ...prev, end_date: "", end_time: "23:59" }));
      return;
    }
    const target = new Date(startRef.getTime() + days * 86400000);
    setForm((prev) => ({
      ...prev,
      start_date: prev.start_date || toDateInputValue(new Date()),
      end_date: toDateInputValue(target),
      end_time: "23:59",
    }));
  };

  const handleUploadImage = async (file) => {
    if (!file) return;
    setModalErr("");
    const valid = ["image/jpeg", "image/png", "image/webp", "image/svg+xml"];
    if (!valid.includes(file.type) && !file.name.toLowerCase().endsWith(".svg")) {
      setModalErr("Format gambar slider harus JPG, PNG, WebP, atau SVG.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setModalErr("Ukuran gambar slider maksimal 5 MB.");
      return;
    }

    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("image", file);
      const res = await fetch(`${API_URL}/api/admin/sliders/upload`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const data = await parseJsonSafe(res);
      if (!res.ok) throw new Error(data.error || "Gagal mengunggah gambar slider");
      setForm((prev) => ({ ...prev, gambar: data.url }));
    } catch (err) {
      setModalErr(err.message);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setModalErr("");

    if (form.show_overlay && !form.judul.trim()) {
      setModalErr(
        "Judul slider wajib diisi (atau matikan Tampilkan Teks Overlay untuk banner gambar saja)."
      );
      return;
    }

    const startPayload = form.start_date
      ? `${form.start_date}T${form.start_time || "00:00"}`
      : "";
    const endPayload = form.end_date
      ? `${form.end_date}T${form.end_time || "23:59"}`
      : "";

    if (startPayload && endPayload) {
      const sMs = new Date(`${startPayload}:00`).getTime();
      const eMs = new Date(`${endPayload}:59`).getTime();
      if (eMs < sMs) {
        setModalErr("Tanggal berakhir tidak boleh lebih awal dari tanggal mulai.");
        return;
      }
    }

    const payload = {
      judul: form.judul.trim(),
      subjudul: form.subjudul.trim(),
      badge: form.badge.trim(),
      gambar: form.gambar.trim(),
      link_url: form.link_url.trim(),
      cta_text: form.cta_text.trim(),
      show_overlay: Boolean(form.show_overlay),
      urutan: Math.max(1, Number(form.urutan) || 1),
      aktif: Boolean(form.aktif),
      start_at: startPayload,
      end_at: endPayload,
    };

    setSaving(true);
    try {
      const isEdit = Boolean(editing);
      const url = isEdit
        ? `${API_URL}/api/admin/sliders/${editing.id}`
        : `${API_URL}/api/admin/sliders`;
      const res = await fetch(url, {
        method: isEdit ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await parseJsonSafe(res);
      if (!res.ok) throw new Error(data.error || "Gagal menyimpan slider");

      const nextList = isEdit
        ? sliders.map((s) => (s.id === data.id ? data : s))
        : [data, ...sliders];
      nextList.sort((a, b) => (a.urutan || 1) - (b.urutan || 1));
      onSlidersChange(nextList);
      setNowMs(Date.now());
      window.dispatchEvent(new Event("sliders-updated"));

      const st = getSliderScheduleState(data, Date.now());
      if (st.code === "LIVE") {
        onNotify(
          `Slider "${data.judul || "Banner"}" berhasil disimpan dan langsung tayang di halaman depan!`
        );
      } else if (st.code === "SCHEDULED") {
        onNotify(
          `Slider "${data.judul || "Banner"}" dijadwalkan dan akan tayang otomatis sesuai tanggal mulai.`
        );
      } else {
        onNotify(`Slider "${data.judul || "Banner"}" berhasil diperbarui.`);
      }
      setModalOpen(false);
      setEditing(null);
    } catch (err) {
      setModalErr(err.message);
    } finally {
      setSaving(false);
    }
  };

  const quickPatch = async (sl, patch, successMsg) => {
    setBusyId(sl.id);
    try {
      const res = await fetch(`${API_URL}/api/admin/sliders/${sl.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(patch),
      });
      const data = await parseJsonSafe(res);
      if (!res.ok) throw new Error(data.error || "Gagal memperbarui slider");
      onSlidersChange(sliders.map((x) => (x.id === data.id ? data : x)));
      setNowMs(Date.now());
      window.dispatchEvent(new Event("sliders-updated"));
      if (successMsg) onNotify(successMsg);
    } catch (err) {
      onError(err.message);
    } finally {
      setBusyId("");
    }
  };

  const extendSevenDays = (sl) => {
    const now = new Date();
    const currentEnd = sl.end_at ? new Date(sl.end_at) : now;
    const base = currentEnd.getTime() > now.getTime() ? currentEnd : now;
    const nextEnd = new Date(base.getTime() + 7 * 86400000);
    const endStr = `${toDateInputValue(nextEnd)}T23:59`;
    quickPatch(
      sl,
      { aktif: true, end_at: endStr },
      `Masa tayang "${sl.judul || "Banner"}" diperpanjang hingga ${toDateInputValue(nextEnd)} dan aktif di frontend!`
    );
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`${API_URL}/api/admin/sliders/${deleteTarget.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await parseJsonSafe(res);
      if (!res.ok) throw new Error(data.error || "Gagal menghapus slider");
      onSlidersChange(sliders.filter((s) => s.id !== deleteTarget.id));
      window.dispatchEvent(new Event("sliders-updated"));
      onNotify(`Slider "${deleteTarget.judul || "Banner"}" berhasil dihapus.`);
      setDeleteTarget(null);
    } catch (err) {
      onError(err.message);
    } finally {
      setDeleting(false);
    }
  };

  const previewImg = resolveMediaUrl(
    form.gambar,
    "/images/sliders/banner-tactical-olive.svg"
  );

  return (
    <div className="admin-stack">
      {/* 1. KPI Summary */}
      <div className="admin-kpi-grid">
        <div className="admin-kpi-card">
          <div className="admin-kpi-label">Total Slider</div>
          <div className="admin-kpi-val">{stats.total}</div>
          <div className="admin-kpi-sub">Semua banner tersimpan</div>
        </div>
        <div className="admin-kpi-card admin-kpi-accent">
          <div className="admin-kpi-label">Sedang Tayang</div>
          <div className="admin-kpi-val" style={{ color: "var(--go-green-dark)" }}>
            {stats.live}
          </div>
          <div className="admin-kpi-sub">Aktif &amp; tampil di halaman depan</div>
        </div>
        <div className="admin-kpi-card">
          <div className="admin-kpi-label">Terjadwal</div>
          <div className="admin-kpi-val" style={{ color: "var(--info-text)" }}>
            {stats.scheduled}
          </div>
          <div className="admin-kpi-sub">Menunggu tanggal mulai tayang</div>
        </div>
        <div className="admin-kpi-card">
          <div className="admin-kpi-label">Kedaluwarsa</div>
          <div
            className="admin-kpi-val"
            style={{ color: stats.expired > 0 ? "var(--err-text)" : "var(--go-dark)" }}
          >
            {stats.expired}
          </div>
          <div className="admin-kpi-sub">Otomatis hilang di frontend</div>
        </div>
      </div>

      {/* 2. Main Slider List Card */}
      <div className="card card-pad">
        <div className="admin-prod-head">
          <div>
            <h2 className="section-title" style={{ marginBottom: 2 }}>
              Daftar Slider Banner Terjadwal
            </h2>
            <p style={{ fontSize: "0.84rem", color: "var(--go-subtle)" }}>
              Input slider baru langsung tampil otomatis di halaman depan, dan otomatis hilang sendiri begitu melewati tanggal berakhir.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={openCreateModal}
          >
            + Tambah Slider Baru
          </button>
        </div>

        {/* Filter Chips */}
        <div className="order-filter-tabs" style={{ marginBottom: 18 }}>
          {[
            { key: "ALL", label: "Semua", count: stats.total },
            { key: "LIVE", label: "Sedang Tayang", count: stats.live },
            { key: "SCHEDULED", label: "Terjadwal", count: stats.scheduled },
            { key: "EXPIRED", label: "Kedaluwarsa", count: stats.expired },
            { key: "INACTIVE", label: "Nonaktif", count: stats.inactive },
          ].map((f) => (
            <button
              key={f.key}
              type="button"
              className={`filter-chip ${filter === f.key ? "active" : ""}`}
              onClick={() => setFilter(f.key)}
            >
              <span>{f.label}</span>
              <span className="filter-chip-count">{f.count}</span>
            </button>
          ))}
        </div>

        {visibleSliders.length === 0 ? (
          <div className="admin-empty-box">
            <p style={{ fontWeight: 700, marginBottom: 6 }}>
              {sliders.length === 0
                ? "Belum ada slider banner."
                : "Tidak ada slider pada kategori filter ini."}
            </p>
            <p style={{ fontSize: "0.84rem", color: "var(--go-subtle)", marginBottom: 14 }}>
              Tambahkan banner promo dan tentukan tanggal mulai serta tanggal berakhirnya.
            </p>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={openCreateModal}
            >
              + Buat Slider Pertama
            </button>
          </div>
        ) : (
          <div className="admin-slider-list">
            {visibleSliders.map((sl) => {
              const st = sl.scheduleState;
              const imgSrc = resolveMediaUrl(
                sl.gambar,
                "/images/sliders/banner-tactical-olive.svg"
              );
              const isBusy = busyId === sl.id;
              return (
                <div
                  key={sl.id}
                  className={`admin-slider-item ${
                    st.code === "EXPIRED" ? "is-expired" : ""
                  } ${st.code === "INACTIVE" ? "is-inactive" : ""}`}
                >
                  {/* Visual Preview Thumbnail */}
                  <div className="admin-slider-thumb">
                    <img
                      src={imgSrc}
                      alt={sl.judul || "Banner"}
                      onError={(e) => {
                        e.currentTarget.src =
                          "/images/sliders/banner-tactical-olive.svg";
                      }}
                    />
                    {sl.show_overlay !== false && (
                      <div className="admin-slider-thumb-overlay">
                        {sl.badge && (
                          <span className="mini-slide-badge">{sl.badge}</span>
                        )}
                        <div className="mini-slide-title">
                          {sl.judul || "Tanpa Judul"}
                        </div>
                      </div>
                    )}
                    <span className="admin-slider-order">#{sl.urutan || 1}</span>
                  </div>

                  {/* Details & Schedule Info */}
                  <div className="admin-slider-info">
                    <div className="admin-slider-top-row">
                      <span className={`badge ${st.cls}`}>{st.label}</span>
                      {sl.show_overlay === false && (
                        <span className="badge badge-info">Gambar Penuh</span>
                      )}
                      {sl.link_url && (
                        <span className="admin-slider-link-tag">
                          Link: {sl.link_url}
                        </span>
                      )}
                    </div>

                    <h3 className="admin-slider-title">
                      {sl.judul || "(Banner Gambar Tanpa Teks)"}
                    </h3>
                    {sl.subjudul && (
                      <p className="admin-slider-sub">{sl.subjudul}</p>
                    )}

                    <div className="admin-slider-schedule-box">
                      <div className="schedule-row">
                        <CalendarIcon size={14} />
                        <span>
                          <strong>Mulai:</strong>{" "}
                          {sl.start_at ? formatDateID(sl.start_at) : "Langsung Tayang"}
                        </span>
                        <span className="meta-sep">&bull;</span>
                        <span>
                          <strong>Berakhir:</strong>{" "}
                          {sl.end_at ? formatDateID(sl.end_at) : "Tanpa Batas"}
                        </span>
                      </div>
                      <div className={`schedule-hint state-${st.code.toLowerCase()}`}>
                        {st.hint}
                      </div>
                    </div>
                  </div>

                  {/* Action Controls */}
                  <div className="admin-slider-actions">
                    <button
                      type="button"
                      className={`status-switch ${sl.aktif !== false ? "on" : "off"}`}
                      disabled={isBusy}
                      onClick={() =>
                        quickPatch(
                          sl,
                          { aktif: !(sl.aktif !== false) },
                          `Slider "${sl.judul || "Banner"}" kini ${
                            sl.aktif !== false ? "dinonaktifkan" : "diaktifkan"
                          }.`
                        )
                      }
                    >
                      <span className="status-switch-dot" />
                      <span>{sl.aktif !== false ? "Aktif" : "Nonaktif"}</span>
                    </button>

                    {(st.code === "EXPIRED" || sl.end_at) && (
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={isBusy}
                        onClick={() => extendSevenDays(sl)}
                      >
                        +7 Hari
                      </button>
                    )}

                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => openEditModal(sl)}
                    >
                      Edit
                    </button>

                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => setDeleteTarget(sl)}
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

      {/* 3. CREATE / EDIT SLIDER MODAL */}
      {modalOpen && (
        <div className="modal-backdrop" onClick={closeModal}>
          <div
            className="modal-box slider-modal-box"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="prod-modal-head">
              <div>
                <h3>{editing ? "Edit Slider Banner" : "Tambah Slider Banner Baru"}</h3>
                <p>
                  Tentukan gambar, teks promo, dan jadwal tanggal-bulan-tahun. Slider langsung tayang di frontend dan otomatis hilang setelah melewati tanggal berakhir.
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

            <form onSubmit={handleSave}>
              {/* LIVE FULL-WIDTH BANNER PREVIEW */}
              <div className="slider-live-preview-wrap">
                <div className="brand-preview-label">
                  Pratinjau Langsung di Halaman Depan (Frontend)
                </div>
                <div className="slider-live-preview">
                  <img
                    src={previewImg}
                    alt={form.judul || "Preview"}
                    className="hero-slide-bg"
                    onError={(e) => {
                      e.currentTarget.src =
                        "/images/sliders/banner-tactical-olive.svg";
                    }}
                  />
                  {form.show_overlay && (
                    <>
                      <div className="hero-slide-scrim" />
                      <div className="slider-preview-content">
                        <div className="hero-slide-top-chips">
                          {form.badge && (
                            <span className="hero-slide-badge">{form.badge}</span>
                          )}
                          {form.end_date && (
                            <span className="hero-slide-timer">
                              <span className="hero-slide-timer-dot" />
                              Berlaku s/d{" "}
                              {new Intl.DateTimeFormat("id-ID", {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              }).format(new Date(`${form.end_date}T00:00:00`))}
                            </span>
                          )}
                        </div>
                        <div className="slider-preview-title">
                          {form.judul || "Judul Promo Menarik Anda di Sini"}
                        </div>
                        {form.subjudul && (
                          <div className="slider-preview-sub">{form.subjudul}</div>
                        )}
                        {form.cta_text && (
                          <span className="slider-preview-cta">
                            {form.cta_text} &rarr;
                          </span>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </div>

              <div className="slider-modal-grid">
                {/* LEFT COLUMN: IMAGE + PRESETS */}
                <div>
                  <div
                    className={`upload-dropzone ${dragOver ? "dragover" : ""}`}
                    onClick={() => fileInputRef.current?.click()}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOver(true);
                    }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragOver(false);
                      const f = e.dataTransfer.files?.[0];
                      if (f) handleUploadImage(f);
                    }}
                  >
                    <div
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 6,
                        fontWeight: 800,
                        fontSize: "0.86rem",
                        color: "var(--go-dark)",
                      }}
                    >
                      <UploadIcon size={15} />
                      <span>
                        {uploading
                          ? "Sedang mengunggah banner..."
                          : "Klik atau tarik gambar banner ke sini"}
                      </span>
                    </div>
                    <div style={{ fontSize: "0.75rem", color: "var(--go-subtle)", marginTop: 4 }}>
                      Disarankan rasio lebar 16:6 (mis. 1440×520 px) &bull; JPG, PNG, WebP, SVG (maks. 5 MB)
                    </div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/svg+xml"
                      style={{ display: "none" }}
                      onChange={(e) => handleUploadImage(e.target.files?.[0])}
                    />
                  </div>

                  <div className="form-group">
                    <label>Atau URL / Path Gambar Banner</label>
                    <input
                      className="input"
                      placeholder="https://... atau /uploads/sliders/..."
                      value={form.gambar}
                      onChange={(e) => setForm({ ...form, gambar: e.target.value })}
                    />
                  </div>

                  <div style={{ marginBottom: 16 }}>
                    <div
                      style={{
                        fontSize: "0.78rem",
                        fontWeight: 700,
                        color: "var(--go-muted)",
                        marginBottom: 8,
                      }}
                    >
                      Pilih Cepat Background Studio:
                    </div>
                    <div className="preset-photo-grid">
                      {PRESET_BANNERS.map((pr) => (
                        <button
                          key={pr.url}
                          type="button"
                          className={`preset-photo-btn ${
                            form.gambar === pr.url ? "selected" : ""
                          }`}
                          onClick={() => setForm({ ...form, gambar: pr.url })}
                        >
                          <img src={pr.url} alt={pr.label} />
                          <span>{pr.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Highlighted Schedule Card: Tanggal / Bulan / Tahun */}
                  <div className="schedule-editor-card">
                    <div className="schedule-editor-title">
                      <CalendarIcon size={16} />
                      <span>Jadwal Tayang (Tanggal, Bulan, Tahun)</span>
                    </div>
                    <p className="schedule-editor-sub">
                      Begitu melewati tanggal &amp; jam berakhir, slider otomatis hilang dari halaman depan.
                    </p>

                    <div className="schedule-date-group">
                      <label>Mulai Tayang (Opsional)</label>
                      <div className="date-time-pair">
                        <input
                          type="date"
                          className="input"
                          value={form.start_date}
                          onChange={(e) =>
                            setForm({ ...form, start_date: e.target.value })
                          }
                        />
                        <input
                          type="time"
                          className="input"
                          value={form.start_time}
                          disabled={!form.start_date}
                          onChange={(e) =>
                            setForm({ ...form, start_time: e.target.value })
                          }
                        />
                      </div>
                    </div>

                    <div className="schedule-date-group">
                      <label>Berakhir / Otomatis Hilang Pada</label>
                      <div className="date-time-pair">
                        <input
                          type="date"
                          className="input"
                          value={form.end_date}
                          onChange={(e) =>
                            setForm({ ...form, end_date: e.target.value })
                          }
                        />
                        <input
                          type="time"
                          className="input"
                          value={form.end_time}
                          disabled={!form.end_date}
                          onChange={(e) =>
                            setForm({ ...form, end_time: e.target.value })
                          }
                        />
                      </div>
                    </div>

                    {/* Quick Duration Presets */}
                    <div className="schedule-presets">
                      <button type="button" onClick={() => applyEndPreset(3)}>
                        +3 Hari
                      </button>
                      <button type="button" onClick={() => applyEndPreset(7)}>
                        +7 Hari
                      </button>
                      <button type="button" onClick={() => applyEndPreset(14)}>
                        +14 Hari
                      </button>
                      <button type="button" onClick={() => applyEndPreset(30)}>
                        +30 Hari
                      </button>
                      <button type="button" onClick={() => applyEndPreset("END_OF_MONTH")}>
                        Akhir Bulan
                      </button>
                      <button type="button" onClick={() => applyEndPreset("NONE")}>
                        Tanpa Batas
                      </button>
                    </div>

                    <div className="schedule-preview-pill">
                      <strong>Otomatis hilang setelah:</strong>{" "}
                      {formatLongDatePreview(form.end_date, form.end_time)}
                    </div>
                  </div>
                </div>

                {/* RIGHT COLUMN: TEXT, CTA & OPTIONS */}
                <div>
                  <div className="form-group">
                    <label>Judul Utama Promo {form.show_overlay ? "*" : "(Opsional)"}</label>
                    <input
                      className="input"
                      required={form.show_overlay}
                      placeholder="Contoh: Promo Akhir Tahun — Diskon Teleskop & Aksesoris"
                      value={form.judul}
                      onChange={(e) => setForm({ ...form, judul: e.target.value })}
                    />
                  </div>

                  <div className="form-group">
                    <label>Subjudul / Keterangan Promo</label>
                    <textarea
                      className="textarea"
                      rows={3}
                      placeholder="Jelaskan promo singkat, keunggulan, atau penawaran terbatas..."
                      value={form.subjudul}
                      onChange={(e) => setForm({ ...form, subjudul: e.target.value })}
                    />
                  </div>

                  <div className="form-row">
                    <div className="form-group">
                      <label>Label Badge (Atas Judul)</label>
                      <input
                        className="input"
                        placeholder="PROMO SPESIAL / FLASH SALE"
                        value={form.badge}
                        onChange={(e) => setForm({ ...form, badge: e.target.value })}
                      />
                    </div>
                    <div className="form-group">
                      <label>Teks Tombol (CTA)</label>
                      <input
                        className="input"
                        placeholder="Belanja Sekarang"
                        value={form.cta_text}
                        onChange={(e) => setForm({ ...form, cta_text: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="form-row">
                    <div className="form-group">
                      <label>Link Tujuan Saat Diklik</label>
                      <input
                        className="input"
                        placeholder="/#katalog atau /produk/slug-produk"
                        value={form.link_url}
                        onChange={(e) => setForm({ ...form, link_url: e.target.value })}
                      />
                    </div>
                    <div className="form-group">
                      <label>Urutan Tampil</label>
                      <input
                        type="number"
                        className="input"
                        min={1}
                        value={form.urutan}
                        onChange={(e) => setForm({ ...form, urutan: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="admin-stack" style={{ gap: 12, marginTop: 6 }}>
                    <label className="admin-toggle-row">
                      <input
                        type="checkbox"
                        checked={form.show_overlay}
                        onChange={(e) =>
                          setForm({ ...form, show_overlay: e.target.checked })
                        }
                      />
                      <span className="admin-toggle-track" />
                      <div>
                        <div className="admin-toggle-title">
                          Tampilkan Teks Overlay di atas Gambar
                        </div>
                        <div className="admin-toggle-desc">
                          Matikan jika banner yang Anda unggah sudah berisi desain teks &amp; promo sendiri.
                        </div>
                      </div>
                    </label>

                    <label className="admin-toggle-row">
                      <input
                        type="checkbox"
                        checked={form.aktif}
                        onChange={(e) => setForm({ ...form, aktif: e.target.checked })}
                      />
                      <span className="admin-toggle-track" />
                      <div>
                        <div className="admin-toggle-title">Aktifkan Slider</div>
                        <div className="admin-toggle-desc">
                          Jika aktif &amp; masuk rentang tanggal, slider langsung muncul di halaman depan.
                        </div>
                      </div>
                    </label>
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
                  type="submit"
                  className="btn btn-primary"
                  disabled={saving || uploading}
                >
                  {saving
                    ? "Menyimpan..."
                    : editing
                    ? "Simpan Perubahan Slider"
                    : "+ Simpan & Tayangkan Slider"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4. DELETE CONFIRMATION MODAL */}
      {deleteTarget && (
        <div
          className="modal-backdrop"
          onClick={() => !deleting && setDeleteTarget(null)}
        >
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ fontSize: "1.18rem", marginBottom: 8 }}>Hapus Slider?</h3>
            <p style={{ fontSize: "0.86rem", color: "var(--go-muted)", marginBottom: 14 }}>
              Banner <strong>{deleteTarget.judul || deleteTarget.id}</strong> akan dihapus permanen dan langsung hilang dari halaman depan.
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
                {deleting ? "Menghapus..." : "Ya, Hapus Slider"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
