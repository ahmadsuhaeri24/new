"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  API_URL,
  DEFAULT_PRODUCT_IMAGE,
  formatRupiah,
  resolveMediaUrl,
} from "../lib/api";

const CATEGORIES = ["Outdoor", "Apparel", "Peralatan", "Aksesoris"];

const PRESET_PHOTOS = [
  {
    label: "Tas Ransel 45L",
    kategori: "Outdoor",
    url: "/images/products/tas-ransel-tactical-45l.svg",
  },
  {
    label: "Jaket Olive",
    kategori: "Apparel",
    url: "/images/products/jaket-windbreaker-olive.svg",
  },
  {
    label: "Headlamp LED",
    kategori: "Peralatan",
    url: "/images/products/headlamp-led-2000lm.svg",
  },
  {
    label: "Tumbler 1000ml",
    kategori: "Outdoor",
    url: "/images/products/tumbler-stainless-1000ml.svg",
  },
  {
    label: "Jam Chronograph",
    kategori: "Aksesoris",
    url: "/images/products/jam-chronograph-5atm.svg",
  },
  {
    label: "Sepatu Trekking",
    kategori: "Apparel",
    url: "/images/products/sepatu-trekking-highcut.svg",
  },
];

const EMPTY_FORM = {
  nama: "",
  kategori: "Outdoor",
  harga: "",
  original_price: "",
  variants: [],
  berat_gram: "500",
  stok: "20",
  toko_nama: "GoMarket Official",
  toko_kota: "Jakarta Pusat",
  foto: "",
  fotos: [],
  deskripsi: "",
  aktif: true,
};

async function parseJsonSafe(res) {
  const text = await res.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Respon server tidak valid (HTTP ${res.status})`);
  }
}

const ADMIN_PAGE_SIZE = 20;

export default function AdminProductsPanel({
  products,
  categories = [],
  token,
  onProductsChange,
  onNotify,
  onError,
}) {
  const fileInputRef = useRef(null);
  const bulkFileInputRef = useRef(null);
  const productGalleryInputRef = useRef(null);

  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("Semua");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState("newest");
  const [viewMode, setViewMode] = useState("table"); // "table" | "grid"
  const [page, setPage] = useState(1);

  const categoryOptions = useMemo(() => {
    const set = new Set();
    for (const c of categories) {
      if (c?.nama) set.add(c.nama);
    }
    for (const p of products) {
      if (p?.kategori) set.add(p.kategori);
    }
    if (set.size === 0) {
      for (const fallback of CATEGORIES) set.add(fallback);
    }
    return Array.from(set);
  }, [categories, products]);

  // Create / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProd, setEditingProd] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [modalErr, setModalErr] = useState("");
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkProgress, setBulkProgress] = useState("");
  const [bulkReport, setBulkReport] = useState(null);

  // Delete Modal & Photo Lightbox
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [lightboxProd, setLightboxProd] = useState(null);
  const [busyId, setBusyId] = useState("");

  // KPI Metrics
  const stats = useMemo(() => {
    const total = products.length;
    const aktif = products.filter((p) => p.aktif !== false).length;
    const nonaktif = total - aktif;
    const lowStock = products.filter((p) => (p.stok || 0) <= 10).length;
    const totalUnits = products.reduce((s, p) => s + Number(p.stok || 0), 0);
    const inventoryValue = products.reduce(
      (s, p) => s + Number(p.harga || 0) * Number(p.stok || 0),
      0
    );
    return { total, aktif, nonaktif, lowStock, totalUnits, inventoryValue };
  }, [products]);

  // Filtered & Sorted Products
  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = products.filter((p) => {
      if (catFilter !== "Semua" && p.kategori !== catFilter) return false;
      if (statusFilter === "ACTIVE" && p.aktif === false) return false;
      if (statusFilter === "INACTIVE" && p.aktif !== false) return false;
      if (statusFilter === "LOW_STOCK" && (p.stok || 0) > 10) return false;
      if (q) {
        const hay = `${p.nama} ${p.toko_nama} ${p.toko_kota} ${p.kategori} ${p.deskripsi}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list = [...list];
    switch (sortBy) {
      case "price_asc":
        list.sort((a, b) => (a.harga || 0) - (b.harga || 0));
        break;
      case "price_desc":
        list.sort((a, b) => (b.harga || 0) - (a.harga || 0));
        break;
      case "stock_asc":
        list.sort((a, b) => (a.stok || 0) - (b.stok || 0));
        break;
      case "name_asc":
        list.sort((a, b) => String(a.nama || "").localeCompare(String(b.nama || "")));
        break;
      default:
        break;
    }
    return list;
  }, [products, search, catFilter, statusFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / ADMIN_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedProducts = useMemo(
    () =>
      filteredProducts.slice(
        (safePage - 1) * ADMIN_PAGE_SIZE,
        safePage * ADMIN_PAGE_SIZE
      ),
    [filteredProducts, safePage]
  );

  const openCreateModal = () => {
    setEditingProd(null);
    setForm({ ...EMPTY_FORM, kategori: categoryOptions[0] || 'Sparepart' });
    setModalErr("");
    setModalOpen(true);
  };

  const openEditModal = (prod) => {
    setEditingProd(prod);
    setForm({
      nama: prod.nama || "",
      kategori: prod.kategori || "Outdoor",
      harga: String(prod.harga ?? ""),
      original_price: String(prod.original_price ?? ""),
      variants: (prod.variants || []).map((variant) => ({
        id: variant.id || "",
        name: variant.name || "",
        sku: variant.sku || "",
        price: String(variant.price ?? ""),
        original_price: String(variant.original_price ?? ""),
        stock: String(variant.stock ?? 0),
      })),
      berat_gram: String(prod.berat_gram ?? 500),
      stok: String(prod.stok ?? 0),
      toko_nama: prod.toko_nama || "",
      toko_kota: prod.toko_kota || "Jakarta Pusat",
      foto: prod.foto || "",
      fotos: Array.isArray(prod.fotos) && prod.fotos.length ? prod.fotos : (prod.foto ? [prod.foto] : []),
      deskripsi: prod.deskripsi || "",
      aktif: prod.aktif !== false,
    });
    setModalErr("");
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving || uploading) return;
    setModalOpen(false);
    setEditingProd(null);
    setModalErr("");
  };

  const handleUploadFile = async (file) => {
    if (!file) return;
    setModalErr("");

    const validTypes = ["image/jpeg", "image/png", "image/webp"];
    if (!validTypes.includes(file.type)) {
      setModalErr("Format foto harus JPG, PNG, atau WebP.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setModalErr("Ukuran file gambar maksimal 5 MB.");
      return;
    }

    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("image", file);
      const res = await fetch(`${API_URL}/api/admin/products/upload`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const data = await parseJsonSafe(res);
      if (!res.ok) throw new Error(data.error || "Gagal mengunggah foto produk");
      setForm((prev) => ({ ...prev, foto: data.url, fotos: [...new Set([...(prev.fotos || []), data.url])] }));
    } catch (err) {
      setModalErr(err.message);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleUploadMultipleFiles = async (fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    setUploading(true);
    setModalErr("");
    const uploaded = [];
    try {
      for (const file of files) {
        if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) {
          throw new Error(`${file.name}: format harus JPG/PNG/WebP dan maksimal 5 MB`);
        }
        const fd = new FormData();
        fd.append("image", file);
        const res = await fetch(`${API_URL}/api/admin/products/upload`, {
          method: "POST", headers: { Authorization: `Bearer ${token}` }, body: fd,
        });
        const data = await parseJsonSafe(res);
        if (!res.ok) throw new Error(data.error || `Gagal mengunggah ${file.name}`);
        uploaded.push(data.url);
      }
      setForm((prev) => {
        const all = [...(prev.fotos || []), ...uploaded];
        return { ...prev, foto: prev.foto || all[0] || "", fotos: [...new Set(all)] };
      });
      onNotify(`${uploaded.length} foto berhasil diunggah. Simpan perubahan untuk menerapkannya.`);
    } catch (err) {
      setModalErr(err.message);
    } finally {
      setUploading(false);
      if (bulkFileInputRef.current) bulkFileInputRef.current.value = "";
    }
  };

  const normalizePhotoKey = (value) =>
    String(value ?? "")
      .replace(/\.[^.]+$/, "")
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]/g, "");

  const handleBulkPhotoUpload = async (fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length || bulkBusy) return;

    setBulkBusy(true);
    setBulkReport(null);
    let success = 0;
    const failed = [];
    const updatedProducts = [...products];
    const assignedProductIds = new Set();

    try {
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        setBulkProgress(`Memproses ${i + 1}/${files.length}: ${file.name}`);

        const extension = String(file.name || "").split(".").pop().toLowerCase();
        const allowedExtensions = ["jpg", "jpeg", "png", "webp"];
        const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
        if (
          !allowedExtensions.includes(extension) ||
          (file.type && !allowedTypes.includes(file.type)) ||
          file.size > 5 * 1024 * 1024
        ) {
          failed.push(`${file.name}: gunakan JPG, PNG, atau WebP maksimal 5 MB.`);
          continue;
        }

        // Nama file tanpa ekstensi harus sama dengan ID, slug, atau nama produk.
        const key = normalizePhotoKey(file.name);
        if (!key) {
          failed.push(`${file.name}: nama file tidak dapat digunakan untuk pencocokan.`);
          continue;
        }

        const matches = products.filter((product) =>
          [product.id, product.slug, product.nama].some(
            (candidate) => normalizePhotoKey(candidate) === key
          )
        );

        if (matches.length !== 1) {
          failed.push(
            `${file.name}: ${
              matches.length > 1
                ? "cocok dengan lebih dari satu produk; gunakan ID produk."
                : "produk tidak ditemukan; samakan nama file dengan ID, slug, atau nama produk."
            }`
          );
          continue;
        }

        const product = matches[0];
        const productKey = String(product.id);
        if (assignedProductIds.has(productKey)) {
          failed.push(`${file.name}: produk "${product.nama}" sudah mendapat foto lain dalam batch ini.`);
          continue;
        }

        try {
          const fd = new FormData();
          fd.append("image", file);

          const uploadRes = await fetch(`${API_URL}/api/admin/products/upload`, {
            method: "POST",
            headers: { Authorization: `Bearer ${token}` },
            body: fd,
          });
          const uploadData = await parseJsonSafe(uploadRes);
          if (!uploadRes.ok || !uploadData.url) {
            throw new Error(uploadData.error || "server tidak mengembalikan alamat foto");
          }

          const updateRes = await fetch(`${API_URL}/api/admin/products/${product.id}`, {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ foto: uploadData.url }),
          });
          const updated = await parseJsonSafe(updateRes);
          if (!updateRes.ok) {
            throw new Error(updated.error || "foto terunggah tetapi gagal dipasangkan ke produk");
          }

          const index = updatedProducts.findIndex(
            (item) => String(item.id) === String(product.id)
          );
          if (index >= 0) updatedProducts[index] = updated;
          assignedProductIds.add(productKey);
          success += 1;
        } catch (err) {
          failed.push(`${file.name}: ${err.message || "gagal diproses"}`);
        }
      }

      if (success) onProductsChange(updatedProducts);
      setBulkReport({ success, failed, total: files.length });
      if (success) onNotify(`${success} foto berhasil dipasangkan ke produk.`);
    } finally {
      setBulkProgress("");
      setBulkBusy(false);
      if (bulkFileInputRef.current) bulkFileInputRef.current.value = "";
    }
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    setModalErr("");

    const hargaNum = Number(form.harga);
    const beratNum = Number(form.berat_gram);
    const stokNum = Number(form.stok);

    if (!form.nama.trim()) {
      setModalErr("Nama produk wajib diisi.");
      return;
    }
    if (!Number.isFinite(hargaNum) || hargaNum <= 0) {
      setModalErr("Harga produk harus lebih dari Rp 0.");
      return;
    }
    if (!Number.isFinite(beratNum) || beratNum <= 0) {
      setModalErr("Berat produk harus lebih dari 0 gram.");
      return;
    }
    if (!Number.isFinite(stokNum) || stokNum < 0) {
      setModalErr("Stok tidak boleh bernilai negatif.");
      return;
    }

    const originalPriceNum = Number(form.original_price || 0);
    const variants = (form.variants || []).map((variant, index) => {
      const generatedId = String(variant.name || `varian-${index + 1}`)
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      return {
        id: variant.id || `${generatedId || "varian"}-${index + 1}`,
        name: String(variant.name || "").trim(),
        sku: String(variant.sku || "").trim(),
        price: Number(variant.price),
        original_price: Number(variant.original_price || 0),
        stock: Number(variant.stock || 0),
      };
    });

    for (let index = 0; index < variants.length; index += 1) {
      const variant = variants[index];
      if (!variant.name) {
        setModalErr(`Nama varian ke-${index + 1} belum diisi. Contoh: Hitam / Ukuran M.`);
        return;
      }
      if (!Number.isFinite(variant.price) || variant.price <= 0) {
        setModalErr(`Harga jual varian "${variant.name}" harus lebih dari Rp0.`);
        return;
      }
      if (!Number.isFinite(variant.original_price) || variant.original_price < 0 ||
          (variant.original_price > 0 && variant.original_price < variant.price)) {
        setModalErr(`Harga coret varian "${variant.name}" harus kosong/0 atau lebih besar dari harga jual.`);
        return;
      }
      if (!Number.isFinite(variant.stock) || variant.stock < 0) {
        setModalErr(`Stok varian "${variant.name}" tidak boleh negatif.`);
        return;
      }
    }
    if (originalPriceNum < 0) {
      setModalErr("Harga coret tidak boleh bernilai negatif.");
      return;
    }
    if (originalPriceNum > 0 && originalPriceNum < hargaNum) {
      setModalErr(
        `Harga coret Rp${originalPriceNum.toLocaleString("id-ID")} lebih rendah dari harga jual Rp${hargaNum.toLocaleString("id-ID")}. Isi harga sebelum diskon yang lebih tinggi, atau kosongkan/isi 0 jika tidak ada diskon.`
      );
      return;
    }

    const payload = {
      nama: form.nama.trim(),
      kategori: form.kategori.trim() || "Outdoor",
      harga: Math.round(hargaNum),
      original_price: Math.round(originalPriceNum),
      variants,
      berat_gram: Math.round(beratNum),
      stok: Math.round(stokNum),
      toko_nama: form.toko_nama.trim(),
      toko_kota: form.toko_kota.trim() || "Jakarta Pusat",
      foto: form.foto.trim(),
      fotos: Array.from(new Set([form.foto.trim(), ...(form.fotos || [])].filter(Boolean))),
      deskripsi: form.deskripsi.trim(),
      aktif: Boolean(form.aktif),
    };

    setSaving(true);
    try {
      const isEdit = Boolean(editingProd);
      const url = isEdit
        ? `${API_URL}/api/admin/products/${editingProd.id}`
        : `${API_URL}/api/admin/products`;
      const res = await fetch(url, {
        method: isEdit ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await parseJsonSafe(res);
      if (!res.ok) throw new Error(data.error || "Gagal menyimpan data produk");

      if (isEdit) {
        onProductsChange(products.map((p) => (p.id === data.id ? data : p)));
        onNotify(`Produk "${data.nama}" berhasil diperbarui!`);
      } else {
        onProductsChange([data, ...products]);
        onNotify(`Produk baru "${data.nama}" berhasil ditambahkan!`);
      }
      setModalOpen(false);
      setEditingProd(null);
    } catch (err) {
      setModalErr(err.message);
    } finally {
      setSaving(false);
    }
  };

  const quickPatchProduct = async (prod, patch, successText) => {
    setBusyId(prod.id);
    try {
      const res = await fetch(`${API_URL}/api/admin/products/${prod.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(patch),
      });
      const data = await parseJsonSafe(res);
      if (!res.ok) throw new Error(data.error || "Gagal memperbarui produk");
      onProductsChange(products.map((p) => (p.id === data.id ? data : p)));
      if (successText) onNotify(successText);
    } catch (err) {
      onError(err.message);
    } finally {
      setBusyId("");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`${API_URL}/api/admin/products/${deleteTarget.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await parseJsonSafe(res);
      if (!res.ok) throw new Error(data.error || "Gagal menghapus produk");
      onProductsChange(products.filter((p) => p.id !== deleteTarget.id));
      onNotify(`Produk "${deleteTarget.nama}" berhasil dihapus.`);
      setDeleteTarget(null);
    } catch (err) {
      onError(err.message);
    } finally {
      setDeleting(false);
    }
  };

  const stockBadgeClass = (stok) => {
    if (stok <= 0) return "badge-err";
    if (stok <= 10) return "badge-warn";
    return "badge-ok";
  };

  const previewImageSrc = resolveMediaUrl(form.foto, DEFAULT_PRODUCT_IMAGE);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {/* 1. KPI Summary Strip */}
      <div className="admin-kpi-grid">
        <div className="admin-kpi-card">
          <div className="admin-kpi-label">Total Katalog Produk</div>
          <div className="admin-kpi-val">{stats.total}</div>
          <div className="admin-kpi-sub">
            <span style={{ color: "var(--ok-text)", fontWeight: 700 }}>
              {stats.aktif} Aktif
            </span>
            {stats.nonaktif > 0 && (
              <>
                {" "}
                &bull; <span>{stats.nonaktif} Nonaktif</span>
              </>
            )}
          </div>
        </div>

        <div className="admin-kpi-card">
          <div className="admin-kpi-label">Total Unit Stok</div>
          <div className="admin-kpi-val">
            {stats.totalUnits.toLocaleString("id-ID")}
          </div>
          <div className="admin-kpi-sub">Tersedia di seluruh katalog</div>
        </div>

        <div className="admin-kpi-card">
          <div className="admin-kpi-label">Stok Menipis / Habis</div>
          <div
            className="admin-kpi-val"
            style={{ color: stats.lowStock > 0 ? "#d97706" : "var(--go-green-dark)" }}
          >
            {stats.lowStock}
          </div>
          <div className="admin-kpi-sub">
            {stats.lowStock > 0 ? "Produk dengan stok ≤ 10 unit" : "Semua stok aman"}
          </div>
        </div>

        <div className="admin-kpi-card">
          <div className="admin-kpi-label">Nilai Inventaris</div>
          <div className="admin-kpi-val" style={{ fontSize: "1.25rem" }}>
            {formatRupiah(stats.inventoryValue)}
          </div>
          <div className="admin-kpi-sub">Estimasi harga &times; stok aktif</div>
        </div>
      </div>

      {/* 2. Main Catalog Card */}
      <div className="card card-pad">
        {/* Top Header + CTA */}
        <div className="admin-prod-head">
          <div>
            <h2 className="section-title" style={{ marginBottom: 2 }}>
              Manajemen Katalog Produk
            </h2>
            <p style={{ fontSize: "0.84rem", color: "var(--go-subtle)" }}>
              Tambah, perbarui detail &amp; foto produk, atur stok cepat, atau nonaktifkan item dari etalase.
            </p>
          </div>
          <div style={{ display: "flex", gap: 9, flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => { setBulkOpen(true); setBulkReport(null); }}
            >
              Upload Foto Massal
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={openCreateModal}
            >
              + Tambah Produk Baru
            </button>
          </div>
        </div>

        {/* Filter & Search Toolbar */}
        <div className="admin-toolbar">
          <div className="admin-search-box">
            <span style={{ color: "var(--go-subtle)", fontWeight: 700 }}>⌕</span>
            <input
              placeholder="Cari nama produk, toko, atau kota..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button
                type="button"
                className="clear-mini-btn"
                onClick={() => setSearch("")}
                aria-label="Hapus pencarian"
              >
                ✕
              </button>
            )}
          </div>

          <div className="admin-toolbar-filters">
            <select
              className="select admin-filter-select"
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              aria-label="Filter kategori"
            >
              <option value="Semua">Semua Kategori</option>
              {categoryOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              className="select admin-filter-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter status"
            >
              <option value="ALL">Semua Status</option>
              <option value="ACTIVE">Aktif di Etalase</option>
              <option value="INACTIVE">Disembunyikan</option>
              <option value="LOW_STOCK">Stok Menipis (≤ 10)</option>
            </select>

            <select
              className="select admin-filter-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="Urutkan produk"
            >
              <option value="newest">Urutkan: Terbaru</option>
              <option value="name_asc">Nama A - Z</option>
              <option value="price_asc">Harga Terendah</option>
              <option value="price_desc">Harga Tertinggi</option>
              <option value="stock_asc">Stok Terkecil</option>
            </select>

            <div className="view-toggle" role="group" aria-label="Mode tampilan">
              <button
                type="button"
                className={viewMode === "table" ? "active" : ""}
                onClick={() => setViewMode("table")}
                title="Tampilan Tabel"
              >
                Tabel
              </button>
              <button
                type="button"
                className={viewMode === "grid" ? "active" : ""}
                onClick={() => setViewMode("grid")}
                title="Tampilan Grid Foto"
              >
                Grid
              </button>
            </div>
          </div>
        </div>

        {/* Empty State */}
        {filteredProducts.length === 0 ? (
          <div className="admin-empty-box">
            <p style={{ fontWeight: 700, marginBottom: 6 }}>
              Tidak ada produk yang cocok dengan filter saat ini.
            </p>
            <p style={{ fontSize: "0.84rem", color: "var(--go-subtle)", marginBottom: 14 }}>
              Coba ubah kata kunci pencarian atau tambahkan produk baru ke katalog.
            </p>
            <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
              {(search || catFilter !== "Semua" || statusFilter !== "ALL") && (
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    setSearch("");
                    setCatFilter("Semua");
                    setStatusFilter("ALL");
                  }}
                >
                  Reset Filter
                </button>
              )}
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={openCreateModal}
              >
                + Tambah Produk
              </button>
            </div>
          </div>
        ) : viewMode === "table" ? (
          /* TABLE VIEW */
          <div className="table-wrap">
            <table className="admin-prod-table">
              <thead>
                <tr>
                  <th>Produk</th>
                  <th>Kategori &amp; Toko</th>
                  <th>Harga &amp; Berat</th>
                  <th>Stok</th>
                  <th>Status</th>
                  <th style={{ textAlign: "right" }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {pagedProducts.map((p) => {
                  const isActive = p.aktif !== false;
                  const imgSrc = resolveMediaUrl(p.foto, DEFAULT_PRODUCT_IMAGE);
                  const isBusy = busyId === p.id;
                  return (
                    <tr key={p.id} className={!isActive ? "row-inactive" : ""}>
                      <td>
                        <div className="prod-cell-main">
                          <button
                            type="button"
                            className="prod-thumb-btn"
                            onClick={() => setLightboxProd(p)}
                            title="Klik untuk memperbesar foto"
                          >
                            <img
                              src={imgSrc}
                              alt={p.nama}
                              className="prod-thumb"
                              onError={(e) => {
                                e.currentTarget.src = DEFAULT_PRODUCT_IMAGE;
                              }}
                            />
                          </button>
                          <div className="prod-cell-info">
                            <div className="prod-cell-name">{p.nama}</div>
                            <div className="prod-cell-desc">
                              {p.deskripsi || "Belum ada deskripsi produk."}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className="badge badge-info" style={{ marginBottom: 4 }}>
                          {p.kategori}
                        </span>
                        <div style={{ fontWeight: 700, fontSize: "0.84rem" }}>
                          {p.toko_nama}
                        </div>
                        <div style={{ fontSize: "0.76rem", color: "var(--go-subtle)" }}>
                          {p.toko_kota}
                        </div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 800, color: "var(--go-green-dark)" }}>
                          {formatRupiah(p.harga)}
                        </div>
                        <div style={{ fontSize: "0.78rem", color: "var(--go-subtle)" }}>
                          {Number(p.berat_gram || 0).toLocaleString("id-ID")} gram
                        </div>
                      </td>
                      <td>
                        <div className="stock-inline">
                          <button
                            type="button"
                            className="stock-step-btn"
                            disabled={isBusy || p.stok <= 0}
                            onClick={() =>
                              quickPatchProduct(p, { stok: Math.max(0, p.stok - 1) })
                            }
                            aria-label="Kurangi stok"
                          >
                            &minus;
                          </button>
                          <span className={`badge ${stockBadgeClass(p.stok)}`}>
                            {p.stok > 0 ? `${p.stok} unit` : "Habis"}
                          </span>
                          <button
                            type="button"
                            className="stock-step-btn"
                            disabled={isBusy}
                            onClick={() => quickPatchProduct(p, { stok: p.stok + 1 })}
                            aria-label="Tambah stok"
                          >
                            +
                          </button>
                        </div>
                      </td>
                      <td>
                        <button
                          type="button"
                          className={`status-switch ${isActive ? "on" : "off"}`}
                          disabled={isBusy}
                          onClick={() =>
                            quickPatchProduct(
                              p,
                              { aktif: !isActive },
                              `Produk "${p.nama}" kini ${!isActive ? "Aktif di etalase" : "Disembunyikan"}.`
                            )
                          }
                          title="Klik untuk aktif/nonaktifkan di etalase"
                        >
                          <span className="status-switch-dot" />
                          <span>{isActive ? "Aktif" : "Nonaktif"}</span>
                        </button>
                      </td>
                      <td>
                        <div className="prod-row-actions">
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => openEditModal(p)}
                          >
                            Edit
                          </button>
                          <Link
                            href={`/produk/${p.slug}`}
                            target="_blank"
                            className="btn btn-outline btn-sm"
                            title="Lihat di etalase"
                          >
                            Lihat
                          </Link>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => setDeleteTarget(p)}
                          >
                            Hapus
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          /* GRID CARD VIEW */
          <div className="admin-prod-grid">
            {pagedProducts.map((p) => {
              const isActive = p.aktif !== false;
              const imgSrc = resolveMediaUrl(p.foto, DEFAULT_PRODUCT_IMAGE);
              return (
                <div
                  key={p.id}
                  className={`admin-prod-card ${!isActive ? "inactive" : ""}`}
                >
                  <div
                    className="admin-prod-card-img-wrap"
                    onClick={() => setLightboxProd(p)}
                  >
                    <img
                      src={imgSrc}
                      alt={p.nama}
                      className="admin-prod-card-img"
                      onError={(e) => {
                        e.currentTarget.src = DEFAULT_PRODUCT_IMAGE;
                      }}
                    />
                    <span className={`badge ${isActive ? "badge-ok" : "badge-err"} admin-card-status`}>
                      {isActive ? "Aktif" : "Nonaktif"}
                    </span>
                    <span className={`badge ${stockBadgeClass(p.stok)} admin-card-stock`}>
                      {p.stok > 0 ? `Stok ${p.stok}` : "Habis"}
                    </span>
                  </div>
                  <div className="admin-prod-card-body">
                    <div className="product-meta">
                      <span>{p.kategori}</span>
                      <span>{p.berat_gram}g</span>
                    </div>
                    <div className="prod-cell-name" style={{ marginTop: 4 }}>
                      {p.nama}
                    </div>
                    <div style={{ fontSize: "0.78rem", color: "var(--go-subtle)" }}>
                      {p.toko_nama} &bull; {p.toko_kota}
                    </div>
                    <div className="product-price" style={{ paddingTop: 8 }}>
                      {formatRupiah(p.harga)}
                    </div>
                    <div className="admin-prod-card-actions">
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        style={{ flex: 1 }}
                        onClick={() => openEditModal(p)}
                      >
                        Edit Produk
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() => setDeleteTarget(p)}
                      >
                        Hapus
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {totalPages > 1 && (
          <div className="pagination-bar" style={{ marginTop: 18 }}>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              &larr; Sebelumnya
            </button>
            <span className="pagination-info">
              Halaman <strong>{safePage}</strong> dari <strong>{totalPages}</strong> (
              Menampilkan {pagedProducts.length} dari {filteredProducts.length} produk)
            </span>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Berikutnya &rarr;
            </button>
          </div>
        )}
      </div>

      {/* 3. CREATE / EDIT PRODUCT MODAL */}
      {modalOpen && (
        <div className="modal-backdrop" onClick={closeModal}>
          <div
            className="modal-box prod-modal-box"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="prod-modal-head">
              <div>
                <h3>{editingProd ? "Edit Produk" : "Tambah Produk Baru"}</h3>
                <p>
                  {editingProd
                    ? `Perbarui informasi, harga, stok, atau foto untuk ${editingProd.nama}`
                    : "Lengkapi data dan unggah foto produk agar tampil menarik di etalase."}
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

            <form onSubmit={handleSaveProduct}>
              <div className="prod-modal-grid">
                {/* LEFT COLUMN: PHOTO MANAGER */}
                <div className="prod-photo-col">
                  <div className="prod-preview-frame">
                    <img
                      src={previewImageSrc}
                      alt={form.nama || "Preview produk"}
                      onError={(e) => {
                        e.currentTarget.src = DEFAULT_PRODUCT_IMAGE;
                      }}
                    />
                    {uploading && (
                      <div className="prod-upload-overlay">Mengunggah foto...</div>
                    )}
                  </div>

                  {/* Drag & Drop Uploader */}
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
                      if (f) handleUploadFile(f);
                    }}
                  >
                    <div style={{ fontWeight: 800, fontSize: "0.86rem", color: "var(--go-dark)" }}>
                      {uploading
                        ? "Sedang mengunggah..."
                        : "Klik atau tarik foto ke sini"}
                    </div>
                    <div style={{ fontSize: "0.75rem", color: "var(--go-subtle)" }}>
                      JPG, PNG, atau WebP &bull; Maks. 5 MB
                    </div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      style={{ display: "none" }}
                      onChange={(e) => handleUploadFile(e.target.files?.[0])}
                    />
                  </div>

                  {/* Manual URL Input */}
                  <div className="form-group" style={{ marginBottom: 12 }}>
                    <label style={{ fontSize: "0.78rem" }}>
                      Atau tempel URL / Path Foto
                    </label>
                    <input
                      className="input"
                      style={{ padding: "9px 12px", fontSize: "0.84rem" }}
                      placeholder="https://... atau /images/products/..."
                      value={form.foto}
                      onChange={(e) => setForm({ ...form, foto: e.target.value })}
                    />
                  </div>

                  <div className="form-group" style={{ marginBottom: 12 }}>
                    <label style={{ fontSize: "0.78rem" }}>Galeri Foto Produk (bisa pilih banyak)</label>
                    <input
                      ref={productGalleryInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      className="input"
                      disabled={uploading}
                      onChange={(e) => handleUploadMultipleFiles(e.target.files)}
                    />
                    <div style={{ fontSize: "0.72rem", color: "var(--go-subtle)", marginTop: 5 }}>
                      Pilih beberapa foto sekaligus. Foto utama tetap foto pertama.
                    </div>
                    {(form.fotos || []).length > 0 && (
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", gap: 6, marginTop: 8 }}>
                        {form.fotos.map((photo, index) => (
                          <div key={`${photo}-${index}`} style={{ position: "relative" }}>
                            <img src={resolveMediaUrl(photo, DEFAULT_PRODUCT_IMAGE)} alt={`Foto ${index + 1}`} style={{ width: "100%", height: 64, objectFit: "cover", borderRadius: 8 }} />
                            <button type="button" className="btn btn-outline" style={{ width: "100%", padding: 3, fontSize: 10 }} onClick={() => setForm((prev) => {
                              const next = (prev.fotos || []).filter((_, i) => i !== index);
                              return { ...prev, fotos: next, foto: next[0] || "" };
                            })}>Hapus</button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Studio Preset Picker */}
                  <div>
                    <div
                      style={{
                        fontSize: "0.78rem",
                        fontWeight: 700,
                        color: "var(--go-muted)",
                        marginBottom: 8,
                      }}
                    >
                      Pilih Cepat Foto Bawaan Sesuai Barang:
                    </div>
                    <div className="preset-photo-grid">
                      {PRESET_PHOTOS.map((preset) => (
                        <button
                          key={preset.url}
                          type="button"
                          className={`preset-photo-btn ${
                            form.foto === preset.url ? "selected" : ""
                          }`}
                          onClick={() => setForm({ ...form, foto: preset.url })}
                          title={preset.label}
                        >
                          <img src={preset.url} alt={preset.label} />
                          <span>{preset.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* RIGHT COLUMN: PRODUCT FIELDS */}
                <div className="prod-fields-col">
                  <div className="form-group">
                    <label>Nama Produk *</label>
                    <input
                      className="input"
                      required
                      placeholder="Contoh: Tas Ransel Tactical Outdoor 45L"
                      value={form.nama}
                      onChange={(e) => setForm({ ...form, nama: e.target.value })}
                    />
                  </div>

                  <div className="form-row">
                    <div className="form-group">
                      <label>Kategori *</label>
                      <select
                        className="select"
                        value={form.kategori}
                        onChange={(e) => setForm({ ...form, kategori: e.target.value })}
                      >
                        {categoryOptions.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="form-group">
                      <label>Harga (Rp) *</label>
                      <input
                        type="number"
                        className="input"
                        required
                        min={1}
                        placeholder="385000"
                        value={form.harga}
                        onChange={(e) => setForm({ ...form, harga: e.target.value })}
                      />
                    </div>
                    <div className="form-group">
                      <label>Harga Sebelum Diskon / Harga Coret (Rp)</label>
                      <input
                        type="number"
                        className="input"
                        min={0}
                        step={1}
                        placeholder="Contoh: 100000"
                        value={form.original_price}
                        aria-invalid={
                          Number(form.original_price || 0) > 0 &&
                          Number(form.original_price || 0) < Number(form.harga || 0)
                        }
                        onChange={(e) => {
                          setForm({ ...form, original_price: e.target.value });
                          if (modalErr) setModalErr("");
                        }}
                        style={
                          Number(form.original_price || 0) > 0 &&
                          Number(form.original_price || 0) < Number(form.harga || 0)
                            ? { borderColor: "#dc2626", boxShadow: "0 0 0 1px #dc2626" }
                            : undefined
                        }
                      />
                      <small style={{ color: "var(--go-muted)", display: "block", lineHeight: 1.5, marginTop: 5 }}>
                        Isi harga sebelum diskon, bukan nominal potongannya. Contoh: harga jual Rp95.000, harga coret Rp100.000. Jika tidak diskon, kosongkan atau isi 0.
                      </small>
                      {Number(form.original_price || 0) > 0 &&
                        Number(form.original_price || 0) < Number(form.harga || 0) && (
                          <small role="alert" style={{ color: "#dc2626", display: "block", lineHeight: 1.5, marginTop: 5 }}>
                            Harga coret harus sama dengan atau lebih besar dari harga jual ({Number(form.harga || 0).toLocaleString("id-ID")}). Angka ini terlihat seperti nominal potongan, bukan harga sebelum diskon.
                          </small>
                        )}
                    </div>
                  </div>

                  <div
                    className="form-group"
                    style={{
                      padding: 14,
                      border: "1px solid var(--go-border, #e5e7eb)",
                      borderRadius: 14,
                      background: "var(--go-card, #fff)",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                      <div>
                        <label style={{ display: "block", marginBottom: 4, fontWeight: 800 }}>Pilihan Varian Produk</label>
                        <small style={{ color: "var(--go-muted)", lineHeight: 1.5 }}>
                          Tambahkan pilihan seperti warna, ukuran, tipe, atau panjang produk.
                        </small>
                      </div>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => setForm((prev) => ({
                          ...prev,
                          variants: [...(prev.variants || []), {
                            id: "",
                            name: "",
                            sku: "",
                            price: prev.harga || "",
                            original_price: "",
                            stock: prev.stok || "0",
                          }],
                        }))}
                      >
                        + Tambah Varian
                      </button>
                    </div>

                    {(!form.variants || form.variants.length === 0) ? (
                      <div style={{ marginTop: 12, padding: 14, borderRadius: 10, background: "var(--go-soft, #f8fafc)", border: "1px dashed var(--go-border, #d1d5db)" }}>
                        <div style={{ fontWeight: 700, marginBottom: 4 }}>Belum ada varian produk</div>
                        <small style={{ color: "var(--go-muted)", lineHeight: 1.6 }}>
                          Kalau produk hanya punya satu pilihan, bagian ini boleh dikosongkan. Klik “Tambah Varian” jika ada pilihan warna, ukuran, atau tipe.
                        </small>
                      </div>
                    ) : (
                      <div style={{ display: "grid", gap: 12, marginTop: 14 }}>
                        {form.variants.map((variant, index) => (
                          <div
                            key={variant.id || `variant-row-${index}`}
                            style={{ border: "1px solid var(--go-border, #e5e7eb)", borderRadius: 12, padding: 12, background: "var(--go-soft, #fafafa)" }}
                          >
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 10 }}>
                              <strong>Varian {index + 1}</strong>
                              <button
                                type="button"
                                className="btn btn-outline btn-sm"
                                style={{ color: "#dc2626" }}
                                onClick={() => setForm((prev) => ({
                                  ...prev,
                                  variants: prev.variants.filter((_, i) => i !== index),
                                }))}
                              >
                                Hapus
                              </button>
                            </div>
                            <div className="form-row">
                              <div className="form-group">
                                <label>Nama Varian *</label>
                                <input
                                  className="input"
                                  placeholder="Contoh: Hitam / Ukuran M"
                                  value={variant.name}
                                  onChange={(e) => setForm((prev) => ({
                                    ...prev,
                                    variants: prev.variants.map((v, i) => i === index ? { ...v, name: e.target.value } : v),
                                  }))}
                                />
                              </div>
                              <div className="form-group">
                                <label>Kode SKU (opsional)</label>
                                <input
                                  className="input"
                                  placeholder="Contoh: BDL-HITAM-M"
                                  value={variant.sku || ""}
                                  onChange={(e) => setForm((prev) => ({
                                    ...prev,
                                    variants: prev.variants.map((v, i) => i === index ? { ...v, sku: e.target.value } : v),
                                  }))}
                                />
                              </div>
                            </div>
                            <div className="form-row">
                              <div className="form-group">
                                <label>Harga Jual (Rp) *</label>
                                <input
                                  type="number"
                                  min={1}
                                  className="input"
                                  placeholder="85000"
                                  value={variant.price}
                                  onChange={(e) => setForm((prev) => ({
                                    ...prev,
                                    variants: prev.variants.map((v, i) => i === index ? { ...v, price: e.target.value } : v),
                                  }))}
                                />
                              </div>
                              <div className="form-group">
                                <label>Harga Coret (Rp)</label>
                                <input
                                  type="number"
                                  min={0}
                                  className="input"
                                  placeholder="Kosongkan jika tidak diskon"
                                  value={variant.original_price}
                                  onChange={(e) => setForm((prev) => ({
                                    ...prev,
                                    variants: prev.variants.map((v, i) => i === index ? { ...v, original_price: e.target.value } : v),
                                  }))}
                                />
                              </div>
                              <div className="form-group">
                                <label>Stok Varian *</label>
                                <input
                                  type="number"
                                  min={0}
                                  className="input"
                                  placeholder="8"
                                  value={variant.stock}
                                  onChange={(e) => setForm((prev) => ({
                                    ...prev,
                                    variants: prev.variants.map((v, i) => i === index ? { ...v, stock: e.target.value } : v),
                                  }))}
                                />
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    <small style={{ color: "var(--go-muted)", display: "block", marginTop: 10, lineHeight: 1.6 }}>
                      Contoh: klik Tambah Varian, isi “Merah / M”, harga jual Rp85.000, harga coret Rp100.000, dan stok 8. ID varian dibuat otomatis. Tidak perlu menulis JSON atau kode.
                    </small>
                  </div>

                  <div className="form-row">
                    <div className="form-group">
                      <label>Stok Tersedia *</label>
                      <input
                        type="number"
                        className="input"
                        required
                        min={0}
                        value={form.stok}
                        onChange={(e) => setForm({ ...form, stok: e.target.value })}
                      />
                    </div>
                    <div className="form-group">
                      <label>Berat Paket (Gram) *</label>
                      <input
                        type="number"
                        className="input"
                        required
                        min={1}
                        value={form.berat_gram}
                        onChange={(e) =>
                          setForm({ ...form, berat_gram: e.target.value })
                        }
                      />
                    </div>
                  </div>

                  <div className="form-row">
                    <div className="form-group">
                      <label>Nama Toko</label>
                      <input
                        className="input"
                        placeholder="Gear Nusantara Official"
                        value={form.toko_nama}
                        onChange={(e) => setForm({ ...form, toko_nama: e.target.value })}
                      />
                    </div>
                    <div className="form-group">
                      <label>Kota Pengiriman</label>
                      <input
                        className="input"
                        placeholder="Jakarta Pusat"
                        value={form.toko_kota}
                        onChange={(e) => setForm({ ...form, toko_kota: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="form-group">
                    <label>Deskripsi Lengkap</label>
                    <textarea
                      className="textarea"
                      rows={4}
                      placeholder="Jelaskan spesifikasi bahan, ukuran, kapasitas, dan keunggulan produk..."
                      value={form.deskripsi}
                      onChange={(e) => setForm({ ...form, deskripsi: e.target.value })}
                    />
                  </div>

                  <label className="active-checkbox-row">
                    <input
                      type="checkbox"
                      checked={form.aktif}
                      onChange={(e) => setForm({ ...form, aktif: e.target.checked })}
                    />
                    <div>
                      <strong>Tampilkan Produk di Etalase (Aktif)</strong>
                      <div style={{ fontSize: "0.76rem", color: "var(--go-subtle)" }}>
                        Nonaktifkan jika produk sedang diarsipkan sementara tanpa menghapusnya.
                      </div>
                    </div>
                  </label>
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
                    : editingProd
                    ? "Simpan Perubahan"
                    : "+ Tambah Produk"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* BULK PRODUCT PHOTO UPLOAD */}
      {bulkOpen && (
        <div className="modal-backdrop" onClick={() => !bulkBusy && setBulkOpen(false)}>
          <div className="modal-box" style={{ maxWidth: 620, padding: 22 }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ fontSize: "1.15rem", marginBottom: 8 }}>Upload Foto Produk Massal</h3>
            <p style={{ fontSize: "0.84rem", color: "var(--go-muted)", marginBottom: 12 }}>
              Pilih banyak foto sekaligus. Sistem otomatis memasangkan setiap foto berdasarkan nama file yang sama dengan ID, slug, atau nama produk.
            </p>
            <div style={{ background: "#f4f8f5", border: "1px solid #dcebe0", borderRadius: 10, padding: 12, fontSize: "0.8rem", lineHeight: 1.6, marginBottom: 14 }}>
              <strong>Contoh nama file:</strong><br />
              <code>102535.jpg</code> <span style={{ color: "var(--go-muted)" }}>→ produk dengan ID 102535</span><br />
              <code>per-misumi-biru-muda-swu-10-5-70.webp</code><br />
              <span>Nama file (tanpa ekstensi) harus sama dengan ID, slug, atau nama produk. Utamakan ID agar tidak tertukar. Format JPG, JPEG, PNG, WebP maksimal 5 MB per foto.</span>
            </div>
            <input
              ref={bulkFileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              disabled={bulkBusy}
              onChange={(e) => handleBulkPhotoUpload(e.target.files)}
              style={{ display: "block", width: "100%", padding: 14, border: "1px dashed #9ab7a2", borderRadius: 10, background: "#fbfdfb" }}
            />
            {bulkBusy && <p style={{ marginTop: 12, fontSize: "0.84rem", fontWeight: 700, color: "var(--go-green-dark)" }}>{bulkProgress}</p>}
            {bulkReport && (
              <div style={{ marginTop: 14, padding: 12, borderRadius: 10, background: "#f7faf8", fontSize: "0.82rem" }}>
                <strong>Selesai: {bulkReport.success} dari {bulkReport.total} foto berhasil dipasangkan.</strong>
                {bulkReport.failed.length > 0 && (
                  <div style={{ marginTop: 8, color: "#a33" }}>
                    {bulkReport.failed.map((item, index) => <div key={index}>• {item}</div>)}
                  </div>
                )}
              </div>
            )}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 18 }}>
              <button type="button" className="btn btn-outline" disabled={bulkBusy} onClick={() => setBulkOpen(false)}>Tutup</button>
            </div>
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
            <h3 style={{ fontSize: "1.18rem", marginBottom: 8 }}>Hapus Produk?</h3>
            <p style={{ fontSize: "0.86rem", color: "var(--go-muted)", marginBottom: 14 }}>
              Produk yang dihapus akan hilang dari katalog etalase dan tidak bisa dikembalikan.
            </p>
            <div className="delete-preview-row">
              <img
                src={resolveMediaUrl(deleteTarget.foto, DEFAULT_PRODUCT_IMAGE)}
                alt={deleteTarget.nama}
                className="prod-thumb"
                onError={(e) => {
                  e.currentTarget.src = DEFAULT_PRODUCT_IMAGE;
                }}
              />
              <div>
                <div style={{ fontWeight: 800, fontSize: "0.92rem" }}>
                  {deleteTarget.nama}
                </div>
                <div style={{ fontSize: "0.82rem", color: "var(--go-green-dark)", fontWeight: 700 }}>
                  {formatRupiah(deleteTarget.harga)} &bull; Stok {deleteTarget.stok}
                </div>
              </div>
            </div>
            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 18 }}>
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
                {deleting ? "Menghapus..." : "Ya, Hapus Permanen"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. PHOTO LIGHTBOX MODAL */}
      {lightboxProd && (
        <div className="modal-backdrop" onClick={() => setLightboxProd(null)}>
          <div
            className="modal-box"
            style={{ maxWidth: 640, padding: 18 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 12,
              }}
            >
              <div>
                <h3 style={{ fontSize: "1.05rem" }}>{lightboxProd.nama}</h3>
                <div style={{ fontSize: "0.82rem", color: "var(--go-subtle)" }}>
                  {lightboxProd.kategori} &bull; {formatRupiah(lightboxProd.harga)}
                </div>
              </div>
              <button
                type="button"
                className="profile-close-btn"
                onClick={() => setLightboxProd(null)}
              >
                ✕
              </button>
            </div>
            <img
              src={resolveMediaUrl(lightboxProd.foto, DEFAULT_PRODUCT_IMAGE)}
              alt={lightboxProd.nama}
              style={{
                width: "100%",
                maxHeight: 420,
                objectFit: "contain",
                borderRadius: 14,
                background: "#f4f6f5",
              }}
              onError={(e) => {
                e.currentTarget.src = DEFAULT_PRODUCT_IMAGE;
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
