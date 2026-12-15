"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { API_URL, resolveMediaUrl } from "../lib/api";
import Navbar from "./Navbar";
import Footer from "./Footer";

export default function AppShell({ children }) {
  const pathname = usePathname() || "";
  const isAdminWorkspace = pathname === "/admin";

  useEffect(() => {
    let active = true;
    const syncFavicon = () => {
      fetch(`${API_URL}/api/settings/public`, { cache: "no-store" })
        .then((response) => (response.ok ? response.json() : null))
        .then((settings) => {
          if (!active || !settings) return;
          const configured = settings.favicon_url || "/icon.svg";
          const href = resolveMediaUrl(configured);
          const versionedHref = `${href}${href.includes("?") ? "&" : "?"}v=${encodeURIComponent(configured)}`;

          // Next.js may render its own metadata icon link. Update every existing
          // favicon link so the browser cannot keep selecting the old default.
          let iconLinks = Array.from(
            document.querySelectorAll('link[rel~="icon"], link[rel="shortcut icon"]')
          );
          if (iconLinks.length === 0) {
            const link = document.createElement("link");
            link.rel = "icon";
            document.head.appendChild(link);
            iconLinks = [link];
          }

          const cleanHref = href.toLowerCase().split("?")[0];
          const mime = cleanHref.endsWith(".svg")
            ? "image/svg+xml"
            : cleanHref.endsWith(".ico")
            ? "image/x-icon"
            : cleanHref.endsWith(".webp")
            ? "image/webp"
            : cleanHref.endsWith(".jpg") || cleanHref.endsWith(".jpeg")
            ? "image/jpeg"
            : "image/png";

          iconLinks.forEach((link) => {
            link.href = versionedHref;
            link.type = mime;
          });
        })
        .catch(() => {});
    };
    syncFavicon();
    window.addEventListener("settings-updated", syncFavicon);
    return () => {
      active = false;
      window.removeEventListener("settings-updated", syncFavicon);
    };
  }, []);

  if (isAdminWorkspace) {
    return <>{children}</>;
  }

  return (
    <>
      <Navbar />
      <main className="container" style={{ minHeight: "72vh", paddingBottom: 40 }}>
        {children}
      </main>
      <Footer />
    </>
  );
}
