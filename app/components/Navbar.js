"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  API_URL,
  clearUserSession,
  getCart,
  getUserSession,
  resolveMediaUrl,
} from "../lib/api";
import ProfileDropdown from "./ProfileDropdown";
import { ShoppingCartIcon } from "./Icons";

export default function Navbar() {
  const router = useRouter();
  const [count, setCount] = useState(0);
  const [user, setUser] = useState(null);
  const [brand, setBrand] = useState({
    store_name: "BEDILER INDONESIA",
    store_logo: "",
    hide_store_name: false,
    logo_height: 36,
  });
  const [logoError, setLogoError] = useState(false);

  const loadBrand = useCallback(() => {
    fetch(`${API_URL}/api/settings/public`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        const name = d.store_name || "GoMarket";
        setBrand({
          store_name: name,
          store_logo: d.store_logo || "",
          hide_store_name: Boolean(d.hide_store_name),
          logo_height: d.logo_height >= 24 && d.logo_height <= 56 ? d.logo_height : 36,
        });
        setLogoError(false);
        if (typeof document !== "undefined" && name) {
          document.title = `${name} — Toko Online Resmi`;
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const syncCart = () => {
      const items = getCart();
      setCount(items.reduce((sum, i) => sum + (i.qty || 1), 0));
    };
    const syncAuth = () => {
      const { user: u } = getUserSession();
      setUser(u);
    };
    const syncAll = () => {
      syncCart();
      syncAuth();
    };
    syncAll();
    loadBrand();

    window.addEventListener("cart-updated", syncCart);
    window.addEventListener("auth-updated", syncAuth);
    window.addEventListener("settings-updated", loadBrand);
    window.addEventListener("storage", syncAll);
    return () => {
      window.removeEventListener("cart-updated", syncCart);
      window.removeEventListener("auth-updated", syncAuth);
      window.removeEventListener("settings-updated", loadBrand);
      window.removeEventListener("storage", syncAll);
    };
  }, [loadBrand]);

  const handleLogout = () => {
    clearUserSession();
    router.push("/");
  };

  const resolvedLogo = !logoError ? resolveMediaUrl(brand.store_logo, "") : "";
  const showLogoImage = Boolean(resolvedLogo);
  const showBrandText = !brand.hide_store_name || !showLogoImage;

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <Link href="/" className="brand">
          {showLogoImage ? (
            <img
              src={resolvedLogo}
              alt={brand.store_name}
              className="brand-logo-img"
              style={{ height: `${brand.logo_height}px` }}
              onError={() => setLogoError(true)}
            />
          ) : (
            <span className="brand-mark" />
          )}
          {showBrandText && <span className="brand-text">{brand.store_name}</span>}
        </Link>

        <nav className="nav-links">
          <Link href="/" className="nav-link">
            Beranda
          </Link>

          {user ? (
            <>
              <Link href="/pesanan" className="nav-link">
                Pesanan Saya
              </Link>
              <ProfileDropdown user={user} onLogout={handleLogout} />
            </>
          ) : (
            <>
              <Link href="/login" className="nav-link">
                Masuk
              </Link>
              <Link href="/register" className="btn btn-outline btn-sm">
                Daftar
              </Link>
            </>
          )}

          <Link href="/checkout" className="cart-pill" data-cart-target>
            <ShoppingCartIcon size={18} className="cart-pill-icon" />
            <span>Keranjang</span>
            <span className="cart-count">{count}</span>
          </Link>
        </nav>
      </div>
    </header>
  );
}
