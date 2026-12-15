"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  API_URL,
  DEFAULT_PRODUCT_IMAGE,
  addToCart,
  formatRupiah,
  resolveMediaUrl,
} from "./lib/api";
import { MapPinIcon, ShoppingCartIcon, StockBoxIcon } from "./components/Icons";
import HeroSlider from "./components/HeroSlider";
import CategoryIcon from "./components/CategoryIcon";
import { animateProductToCart } from "./lib/cartAnimation";

const PAGE_SIZE = 24;

export default function HomePage() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [storeName, setStoreName] = useState("BEDILER INDONESIA");
  const [storeTagline, setStoreTagline] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [kategori, setKategori] = useState("Semua");
  const [page, setPage] = useState(1);
  const [toast, setToast] = useState("");

  useEffect(() => {
    const loadStoreInfo = () => {
      fetch(`${API_URL}/api/settings/public`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.store_name) setStoreName(d.store_name);
          if (typeof d?.store_tagline === "string") setStoreTagline(d.store_tagline);
        })
        .catch(() => {});
    };
    loadStoreInfo();
    window.addEventListener("settings-updated", loadStoreInfo);

    fetch(`${API_URL}/api/categories`)
      .then((r) => (r.ok ? r.json() : []))
      .then((list) => {
        if (Array.isArray(list)) setCategories(list);
      })
      .catch(() => {});
    return () => {
      window.removeEventListener("settings-updated", loadStoreInfo);
    };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setPage(1);
    const params = new URLSearchParams();
    if (search.trim()) params.set("q", search.trim());
    if (kategori !== "Semua") params.set("kategori", kategori);

    fetch(`${API_URL}/api/products?${params.toString()}`)
      .then((res) => {
        if (!res.ok) throw new Error("Gagal mengambil data produk dari backend Go");
        return res.json();
      })
      .then((data) => {
        if (active) {
          setProducts(Array.isArray(data) ? data : []);
          setError("");
        }
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [search, kategori]);

  const handleAdd = (p, event) => {
    const card = event?.currentTarget?.closest(".product-card");
    const sourceImage = card?.querySelector(".product-img");
    if (sourceImage) animateProductToCart(sourceImage, sourceImage.currentSrc || sourceImage.src);
    addToCart(p, 1);
    setToast(`"${p.nama}" ditambahkan ke keranjang`);
    setTimeout(() => setToast(""), 2500);
  };

  const totalProductsInCats = categories.reduce((s, c) => s + (c.count || 0), 0);
  const totalPages = Math.max(1, Math.ceil(products.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedProducts = products.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  return (
    <div>
      {/* Scheduled Promo Hero Slider (otomatis tampil & otomatis hilang sesuai tanggal) */}
      <HeroSlider
        fallback={
          <section className="hero">
            <div>
              <h1>{storeName}</h1>
              <p>
                {storeTagline ||
                  "Belanja perlengkapan lengkap, kirim ke seluruh Indonesia dengan ongkir real-time serta pembayaran Midtrans, Xendit, dan Transfer Manual."}
              </p>
              <div className="hero-badges">
                <span className="hero-chip">Database MySQL Aktif</span>
                <span className="hero-chip">RajaOngkir + 6.994 Kecamatan</span>
                <span className="hero-chip">Midtrans &amp; Transfer Manual</span>
                <span className="hero-chip">Live Tracking Pesanan</span>
              </div>
            </div>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <Link href="/checkout" className="btn btn-white">
                <ShoppingCartIcon size={17} />
                <span>Lihat Keranjang</span>
              </Link>
              <Link
                href="/pesanan"
                className="btn"
                style={{ background: "rgba(16,24,32,0.28)", color: "#fff" }}
              >
                Lacak Pesanan
              </Link>
            </div>
          </section>
        }
      />

      {toast && <div className="alert alert-ok">{toast}</div>}
      {error && (
        <div className="alert alert-err">
          {error}. Pastikan MySQL dan server backend Go aktif di{" "}
          <strong>{API_URL}</strong>.
        </div>
      )}

      {/* Dynamic Category Quick Tiles from MySQL with Custom Context Icons */}
      <div className="quick-cats">
        <button
          type="button"
          className={`cat-tile ${kategori === "Semua" ? "active" : ""}`}
          onClick={() => setKategori("Semua")}
        >
          <span className="cat-icon">
            <CategoryIcon name="Semua" size={34} />
          </span>
          <div className="cat-tile-text">
            <div className="cat-tile-name">Semua Produk</div>
            <div className="cat-tile-count">
              {totalProductsInCats || products.length} item katalog
            </div>
          </div>
        </button>

        {categories.map((c) => (
          <button
            key={c.id || c.nama}
            type="button"
            className={`cat-tile ${kategori === c.nama ? "active" : ""}`}
            onClick={() => setKategori(c.nama)}
          >
            <span className="cat-icon">
              <CategoryIcon name={c.nama} slug={c.slug} size={36} />
            </span>
            <div className="cat-tile-text">
              <div className="cat-tile-name">{c.nama}</div>
              <div className="cat-tile-count">{c.count || 0} produk</div>
            </div>
          </button>
        ))}
      </div>

      {/* Heading + Pill Search Bar */}
      <div
        id="katalog"
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 14,
          marginBottom: 20,
        }}
      >
        <div>
          <h2 style={{ fontSize: "1.4rem" }}>
            {kategori === "Semua" ? "Katalog Produk" : `Kategori ${kategori}`}
          </h2>
          <p style={{ fontSize: "0.86rem", color: "var(--go-subtle)" }}>
            Menampilkan {pagedProducts.length} dari {products.length} produk tersedia
          </p>
        </div>
        <div className="search-bar">
          <span style={{ color: "var(--go-subtle)", fontWeight: 700 }}>⌕</span>
          <input
            placeholder="Cari teleskop, sparepart, per misumi..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {loading ? (
        <p style={{ color: "var(--go-subtle)", padding: "30px 0" }}>
          Memuat katalog produk dari MySQL...
        </p>
      ) : products.length === 0 ? (
        <div className="card card-pad">
          <p>Belum ada produk yang cocok dengan pencarian Anda.</p>
        </div>
      ) : (
        <>
          <div className="grid">
            {pagedProducts.map((p) => (
              <div key={p.id} className="card product-card">
                <Link href={`/produk/${p.slug}`}>
                  <img
                    src={resolveMediaUrl(p.foto, DEFAULT_PRODUCT_IMAGE)}
                    alt={p.nama}
                    className="product-img"
                    loading="lazy"
                    onError={(e) => {
                      e.currentTarget.src = DEFAULT_PRODUCT_IMAGE;
                    }}
                  />
                </Link>
                <div className="product-body">
                  <div className="product-meta">
                    <span>{p.kategori}</span>
                    <span>{p.berat_gram}g</span>
                  </div>
                  <Link href={`/produk/${p.slug}`} className="product-title">
                    {p.nama}
                  </Link>
                  <div className="product-meta product-meta-icons">
                    <span className="meta-icon-item meta-location">
                      <MapPinIcon size={14} className="meta-icon meta-icon-loc" />
                      <span>{p.toko_kota}</span>
                    </span>
                    <span
                      className={`meta-icon-item ${
                        p.stok <= 0
                          ? "meta-stock-empty"
                          : p.stok <= 5
                          ? "meta-stock-low"
                          : "meta-stock-ok"
                      }`}
                    >
                      <StockBoxIcon size={14} className="meta-icon meta-icon-stock" />
                      <span>Stok: {p.stok}</span>
                    </span>
                  </div>
                  <div className="product-price">
                    {formatRupiah(p.harga)}
                    {p.original_price > p.harga && (
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 7, marginLeft: 8, fontSize: "0.78rem", color: "#6b7280", fontWeight: 500 }}>
                        <del>{formatRupiah(p.original_price)}</del>
                        <strong style={{ color: "#dc2626" }}>
                          -{Math.floor(((p.original_price - p.harga) / p.original_price) * 100)}%
                        </strong>
                      </span>
                    )}
                  </div>
                  <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
                    <button
                      className="btn btn-primary btn-sm"
                      style={{ flex: 1 }}
                      onClick={(event) => handleAdd(p, event)}
                      disabled={p.stok <= 0}
                    >
                      {p.stok > 0 ? (
                        <>
                          <ShoppingCartIcon size={15} />
                          <span>+ Keranjang</span>
                        </>
                      ) : (
                        "Habis"
                      )}
                    </button>
                    <Link href={`/produk/${p.slug}`} className="btn btn-outline btn-sm">
                      Detail
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="pagination-bar">
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={safePage <= 1}
                onClick={() => {
                  setPage((p) => Math.max(1, p - 1));
                  window.scrollTo({ top: 320, behavior: "smooth" });
                }}
              >
                &larr; Sebelumnya
              </button>
              <span className="pagination-info">
                Halaman <strong>{safePage}</strong> dari <strong>{totalPages}</strong> (
                {products.length} produk)
              </span>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={safePage >= totalPages}
                onClick={() => {
                  setPage((p) => Math.min(totalPages, p + 1));
                  window.scrollTo({ top: 320, behavior: "smooth" });
                }}
              >
                Berikutnya &rarr;
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
