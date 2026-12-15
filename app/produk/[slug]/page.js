"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { API_URL, DEFAULT_PRODUCT_IMAGE, addToCart, formatRupiah, resolveMediaUrl } from "../../lib/api";
import { MapPinIcon, ShoppingCartIcon, StockBoxIcon } from "../../components/Icons";
import { animateProductToCart } from "../../lib/cartAnimation";

export default function ProductDetailPage() {
  const params = useParams();
  const router = useRouter();
  const [product, setProduct] = useState(null);
  const [qty, setQty] = useState(1);
  const [selectedVariantId, setSelectedVariantId] = useState("");
  const [activePhoto, setActivePhoto] = useState("");
  const [viewerOpen, setViewerOpen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [viewMode, setViewMode] = useState("2d");
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!params?.slug) return;
    fetch(`${API_URL}/api/products/${params.slug}`)
      .then((res) => {
        if (!res.ok) throw new Error("Produk tidak ditemukan");
        return res.json();
      })
      .then((data) => {
        setProduct(data);
        setActivePhoto(data.foto || "");
        setSelectedVariantId(data.variants?.[0]?.id || "");
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [params?.slug]);

  // Keep every Hook before conditional returns to preserve React Hook order.
  useEffect(() => {
    if (!viewerOpen) return;
    const onKey = (e) => {
      if (e.key === "Escape") setViewerOpen(false);
      if (e.key === "+" || e.key === "=") setZoom((v) => Math.min(4, +(v + 0.2).toFixed(2)));
      if (e.key === "-") setZoom((v) => Math.max(0.5, +(v - 0.2).toFixed(2)));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [viewerOpen]);

  const selectedVariant = product?.variants?.find((v) => v.id === selectedVariantId) || null;
  const activePrice = selectedVariant ? selectedVariant.price : product?.harga;
  const activeOriginalPrice = selectedVariant
    ? (selectedVariant.original_price || selectedVariant.price)
    : (product?.original_price || product?.harga);
  const activeStock = selectedVariant?.stock > 0 ? selectedVariant.stock : product?.stok;

  if (loading) return <p style={{ padding: "30px 0" }}>Memuat detail produk...</p>;
  if (error || !product) {
    return (
      <div style={{ padding: "30px 0" }}>
        <div className="alert alert-err">{error || "Produk tidak ditemukan"}</div>
        <Link href="/" className="btn btn-outline">
          Kembali ke Beranda
        </Link>
      </div>
    );
  }

  const resetViewer = () => {
    setZoom(1); setRotation(0); setTilt({ x: 0, y: 0 }); setPan({ x: 0, y: 0 });
  };
  const openViewer = () => { resetViewer(); setViewerOpen(true); };
  const closeViewer = () => { setViewerOpen(false); dragRef.current = null; };
  const handleViewerPointerDown = (e) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y, tiltX: tilt.x, tiltY: tilt.y };
  };
  const handleViewerPointerMove = (e) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.x;
    const dy = e.clientY - dragRef.current.y;
    if (viewMode === "3d") {
      setTilt({ x: Math.max(-65, Math.min(65, dragRef.current.tiltX - dy * 0.45)),
                y: Math.max(-65, Math.min(65, dragRef.current.tiltY + dx * 0.45)) });
    } else {
      setPan({ x: dragRef.current.panX + dx, y: dragRef.current.panY + dy });
    }
  };
  const handleViewerPointerUp = () => { dragRef.current = null; };
  const animateCurrentProduct = () => {
    const image = document.querySelector(".product-main-image");
    if (image) animateProductToCart(image, image.currentSrc || image.src);
  };

  const buyNow = () => {
    addToCart(product, qty, selectedVariant?.id || "");
    router.push("/checkout");
  };

  return (
    <div style={{ marginTop: 26 }}>
      <Link href="/" style={{ fontSize: "0.9rem", fontWeight: 700, color: "var(--go-green-dark)" }}>
        &larr; Kembali ke Katalog
      </Link>

      <div className="two-col" style={{ marginTop: 16 }}>
        <div className="card" style={{ padding: 12 }}>
          <button type="button" onClick={openViewer} aria-label="Perbesar foto produk"
            title="Klik untuk zoom dan putar foto"
            style={{ display: "block", width: "100%", padding: 0, border: 0, background: "#f7f8f7", borderRadius: 12, cursor: "zoom-in", overflow: "hidden" }}>
            <img
              src={resolveMediaUrl(activePhoto || product.foto, DEFAULT_PRODUCT_IMAGE)}
              onError={(e) => { e.currentTarget.src = DEFAULT_PRODUCT_IMAGE; }}
              alt={product.nama}
              className="product-main-image"
              style={{ width: "100%", height: 440, objectFit: "contain", borderRadius: 12, display: "block" }}
            />
          </button>
          <div style={{ textAlign: "center", color: "#6b7280", fontSize: 12, paddingTop: 7 }}>
            Klik foto untuk memperbesar, zoom, dan memutar
          </div>
          {(() => {
            const gallery = Array.from(new Set([product.foto, ...(Array.isArray(product.fotos) ? product.fotos : [])].filter(Boolean)));
            if (gallery.length <= 1) return null;
            return (
              <div style={{ display: "flex", gap: 10, overflowX: "auto", padding: "12px 2px 2px" }}>
                {gallery.map((photo, index) => (
                  <button key={`${photo}-${index}`} type="button" onClick={() => setActivePhoto(photo)}
                    aria-label={`Lihat foto ${index + 1}`}
                    style={{ border: activePhoto === photo ? "2px solid var(--go-green-dark)" : "1px solid #e5e7eb", padding: 3, borderRadius: 10, background: "#fff", flex: "0 0 82px", cursor: "pointer" }}>
                    <img src={resolveMediaUrl(photo, DEFAULT_PRODUCT_IMAGE)} alt={`${product.nama} ${index + 1}`}
                      style={{ width: 74, height: 68, objectFit: "cover", borderRadius: 7, display: "block" }} />
                  </button>
                ))}
              </div>
            );
          })()}
        </div>

        <div className="card card-pad">
          <span className="badge badge-ok" style={{ marginBottom: 12 }}>
            {product.kategori}
          </span>
          <h1 style={{ fontSize: "1.55rem", marginBottom: 8 }}>{product.nama}</h1>
          <div className="detail-meta-bar">
            <span>
              Penjual: <strong>{product.toko_nama}</strong>
            </span>
            <span className="meta-sep">&bull;</span>
            <span className="meta-icon-item">
              <MapPinIcon size={15} className="meta-icon meta-icon-loc" />
              <span>{product.toko_kota}</span>
            </span>
            <span className="meta-sep">&bull;</span>
            <span>
              Berat: <strong>{product.berat_gram}g</strong>
            </span>
            <span className="meta-sep">&bull;</span>
            <span
              className={`meta-icon-item ${
                product.stok <= 0
                  ? "meta-stock-empty"
                  : product.stok <= 5
                  ? "meta-stock-low"
                  : "meta-stock-ok"
              }`}
            >
              <StockBoxIcon size={15} className="meta-icon meta-icon-stock" />
              <span>
                Stok: <strong>{product.stok}</strong>
              </span>
            </span>
          </div>
          <div
            style={{
              fontSize: "1.75rem",
              fontWeight: 800,
              color: "var(--go-green-dark)",
              marginBottom: 16,
            }}
          >
            {formatRupiah(activePrice)}
            {activeOriginalPrice > activePrice && (
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 4, fontSize: "0.9rem", fontWeight: 500, color: "#6b7280" }}>
                <del>{formatRupiah(activeOriginalPrice)}</del>
                <strong style={{ color: "#dc2626" }}>
                  Hemat {Math.floor(((activeOriginalPrice - activePrice) / activeOriginalPrice) * 100)}%
                </strong>
              </div>
            )}
          </div>
          <p style={{ color: "var(--go-muted)", marginBottom: 22, fontSize: "0.95rem" }}>
            {product.deskripsi}
          </p>

          {Array.isArray(product.variants) && product.variants.length > 0 && (
            <div className="form-group">
              <label>Varian Produk</label>
              <select
                className="input"
                value={selectedVariantId}
                onChange={(e) => { setSelectedVariantId(e.target.value); setQty(1); }}
              >
                {product.variants.map((variant) => (
                  <option key={variant.id} value={variant.id}>
                    {variant.name} — {formatRupiah(variant.price)}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="form-group">
            <label>Jumlah Beli</label>
            <input
              type="number"
              className="input"
              style={{ width: 120 }}
              min={1}
              max={activeStock}
              value={qty}
              onChange={(e) => setQty(Math.max(1, Number(e.target.value)))}
            />
          </div>

          <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
            <button
              className="btn btn-primary"
              style={{ flex: 1 }}
              onClick={buyNow}
              disabled={product.stok <= 0}
            >
              Beli Sekarang
            </button>
            <button
              className="btn btn-outline"
              onClick={() => {
                animateCurrentProduct();
                addToCart(product, qty, selectedVariant?.id || "");
                alert("Ditambahkan ke keranjang!");
              }}
              disabled={product.stok <= 0}
            >
              <ShoppingCartIcon size={17} />
              <span>+ Keranjang</span>
            </button>
          </div>
        </div>
      </div>

      {viewerOpen && (
        <div role="dialog" aria-modal="true" aria-label="Pratinjau foto produk"
          onClick={closeViewer}
          style={{ position: "fixed", inset: 0, zIndex: 9999, background: "rgba(10,14,18,.94)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 18 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: "min(100%, 1100px)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, color: "#fff", marginBottom: 12, flexWrap: "wrap" }}>
            <strong style={{ fontSize: 14 }}>{product.nama}</strong>
            <button type="button" onClick={closeViewer} aria-label="Tutup pratinjau" style={viewerButton}>✕ Tutup</button>
          </div>
          <div onClick={(e) => e.stopPropagation()}
            onPointerDown={handleViewerPointerDown} onPointerMove={handleViewerPointerMove}
            onPointerUp={handleViewerPointerUp} onPointerCancel={handleViewerPointerUp}
            onWheel={(e) => { e.preventDefault(); setZoom((v) => Math.max(.5, Math.min(4, +(v + (e.deltaY < 0 ? .15 : -.15)).toFixed(2)))); }}
            style={{ width: "min(100%, 1100px)", height: "min(70vh, 700px)", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden", perspective: 1000, cursor: "grab", touchAction: "none", background: "#111820", borderRadius: 14, border: "1px solid #374151" }}>
            <img draggable="false" src={resolveMediaUrl(activePhoto || product.foto, DEFAULT_PRODUCT_IMAGE)} alt={product.nama}
              style={{ maxWidth: "90%", maxHeight: "90%", objectFit: "contain", userSelect: "none",
                transform: viewMode === "3d"
                  ? `translate(${pan.x}px, ${pan.y}px) scale(${zoom}) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg) rotateZ(${rotation}deg)`
                  : `translate(${pan.x}px, ${pan.y}px) scale(${zoom}) rotate(${rotation}deg)`,
                transition: dragRef.current ? "none" : "transform .12s ease-out", filter: "drop-shadow(0 12px 24px rgba(0,0,0,.35))" }} />
          </div>
          <div onClick={(e) => e.stopPropagation()} style={{ width: "min(100%, 1100px)", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, flexWrap: "wrap", marginTop: 14 }}>
            <button type="button" onClick={() => setZoom((v) => Math.max(.5, +(v - .2).toFixed(2)))} style={viewerButton}>−</button>
            <span style={{ color: "#fff", minWidth: 58, textAlign: "center", fontSize: 13 }}>{Math.round(zoom * 100)}%</span>
            <button type="button" onClick={() => setZoom((v) => Math.min(4, +(v + .2).toFixed(2)))} style={viewerButton}>＋</button>
            <button type="button" onClick={() => setRotation((v) => v - 90)} style={viewerButton}>↶ Putar kiri</button>
            <button type="button" onClick={() => setRotation((v) => v + 90)} style={viewerButton}>↷ Putar kanan</button>
            <button type="button" onClick={() => { setViewMode("2d"); setTilt({x:0,y:0}); setPan({x:0,y:0}); }} style={{...viewerButton, background: viewMode === "2d" ? "#16a34a" : "#263442"}}>2D / Geser</button>
            <button type="button" onClick={() => { setViewMode("3d"); setPan({x:0,y:0}); }} style={{...viewerButton, background: viewMode === "3d" ? "#16a34a" : "#263442"}}>Putar 3D</button>
            <button type="button" onClick={resetViewer} style={viewerButton}>Reset</button>
          </div>
          <p style={{ color: "#cbd5e1", fontSize: 12, textAlign: "center", marginTop: 10 }}>
            {viewMode === "3d" ? "Geser / drag foto untuk mengubah sudut pandang 3D semu." : "Drag foto untuk menggeser. Gunakan scroll mouse atau tombol +/− untuk zoom."}
            {" "}Tekan Esc untuk menutup.
          </p>
        </div>
      )}
    </div>
  );
}

const viewerButton = {
  border: "1px solid #536170", borderRadius: 9, padding: "9px 12px",
  color: "#fff", background: "#263442", cursor: "pointer", fontWeight: 600,
};
