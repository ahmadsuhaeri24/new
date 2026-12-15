"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { API_URL, resolveMediaUrl } from "../lib/api";

export default function Footer() {
  const [info, setInfo] = useState({
    storeName: "BEDILER INDONESIA",
    tagline: "Rumah Perlengkapan Bediler Indonesia",
    storeLogo: "",
    originLabel: "",
  });
  const [logoErr, setLogoErr] = useState(false);

  const loadInfo = useCallback(() => {
    fetch(`${API_URL}/api/settings/public`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setInfo((prev) => ({
          storeName: d.store_name || prev.storeName,
          tagline: d.store_tagline || prev.tagline,
          storeLogo: d.store_logo || "",
          originLabel: d.origin_label || "",
        }));
        setLogoErr(false);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadInfo();
    window.addEventListener("settings-updated", loadInfo);
    return () => window.removeEventListener("settings-updated", loadInfo);
  }, [loadInfo]);

  const currentYear = new Date().getFullYear();
  const logoSrc = !logoErr ? resolveMediaUrl(info.storeLogo, "") : "";

  return (
    <footer className="site-footer">
      <div className="container">
        <div className="site-footer-grid">
          {/* Brand Column */}
          <div className="footer-brand-col">
            <Link href="/" className="footer-brand-row">
              {logoSrc ? (
                <img
                  src={logoSrc}
                  alt={info.storeName}
                  className="footer-brand-logo"
                  onError={() => setLogoErr(true)}
                />
              ) : (
                <span className="brand-mark footer-brand-mark" />
              )}
              <span className="footer-brand-name">{info.storeName}</span>
            </Link>
            <p className="footer-tagline">{info.tagline}</p>
            {info.originLabel && (
              <div className="footer-origin">
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  style={{ flexShrink: 0, marginTop: 2, color: "#4ade80" }}
                >
                  <path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0" />
                  <circle cx="12" cy="10" r="3" />
                </svg>
                <span>{info.originLabel}</span>
              </div>
            )}
          </div>

          {/* Shop Navigation */}
          <div className="footer-col">
            <div className="footer-col-title">Belanja</div>
            <div className="footer-links">
              <Link href="/">Beranda</Link>
              <Link href="/#katalog">Katalog Produk</Link>
              <Link href="/checkout">Keranjang Belanja</Link>
              <Link href="/pesanan">Lacak Pesanan</Link>
            </div>
          </div>

          {/* Account & Trust */}
          <div className="footer-col">
            <div className="footer-col-title">Akun Pembeli</div>
            <div className="footer-links">
              <Link href="/login">Masuk Pembeli</Link>
              <Link href="/register">Daftar Akun Baru</Link>
            </div>
            <div className="footer-trust-pills">
              <span className="footer-trust-pill">Pembayaran Aman</span>
              <span className="footer-trust-pill">Pengiriman Nasional</span>
            </div>
          </div>
        </div>

        {/* Executive Copyright Bar */}
        <div className="site-footer-bottom">
          <div className="footer-copyright">
            &copy; {currentYear} <strong>{info.storeName}</strong>. Seluruh hak cipta dilindungi.
          </div>
          <div className="footer-meta-right">
            Toko Online Resmi &bull; Transaksi Aman &amp; Terpercaya
          </div>
        </div>
      </div>
    </footer>
  );
}
