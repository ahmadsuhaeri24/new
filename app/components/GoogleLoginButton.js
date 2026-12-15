"use client";

import { useEffect, useRef, useState } from "react";
import { API_URL } from "../lib/api";

export default function GoogleLoginButton({
  onSuccess,
  onError,
  label = "Lanjutkan dengan Gmail",
}) {
  const [googleCfg, setGoogleCfg] = useState({ enabled: true, clientId: "" });
  const [showDemoModal, setShowDemoModal] = useState(false);
  const [demoEmail, setDemoEmail] = useState("");
  const [demoName, setDemoName] = useState("");
  const [loading, setLoading] = useState(false);
  const gisContainerRef = useRef(null);

  useEffect(() => {
    fetch(`${API_URL}/api/settings/public`)
      .then((r) => r.json())
      .then((d) => {
        setGoogleCfg({
          enabled: d.google_login_enabled !== false,
          clientId: d.google_client_id || "",
        });
      })
      .catch(() => {});
  }, []);

  // Jika Google Client ID asli sudah diisi di Admin, muat Google Identity Services resmi
  useEffect(() => {
    if (!googleCfg.enabled || !googleCfg.clientId) return;

    const initGIS = () => {
      if (!window.google?.accounts?.id || !gisContainerRef.current) return;
      window.google.accounts.id.initialize({
        client_id: googleCfg.clientId,
        callback: async (response) => {
          setLoading(true);
          try {
            const res = await fetch(`${API_URL}/api/auth/google`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ credential: response.credential }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Login Google gagal");
            onSuccess(data);
          } catch (err) {
            onError(err.message);
          } finally {
            setLoading(false);
          }
        },
      });
      gisContainerRef.current.innerHTML = "";
      window.google.accounts.id.renderButton(gisContainerRef.current, {
        theme: "outline",
        size: "large",
        shape: "pill",
        width: 380,
        text: "continue_with",
        locale: "id",
      });
    };

    if (window.google?.accounts?.id) {
      initGIS();
      return;
    }

    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = initGIS;
    document.body.appendChild(script);
  }, [googleCfg.enabled, googleCfg.clientId]);

  if (!googleCfg.enabled) return null;

  const submitDemoGmail = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/auth/google`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          demo_email: demoEmail,
          demo_name: demoName,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Login Gmail gagal");
      setShowDemoModal(false);
      onSuccess(data);
    } catch (err) {
      onError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Mode Live Google Sign-In
  if (googleCfg.clientId) {
    return (
      <div style={{ display: "flex", justifyContent: "center" }}>
        <div ref={gisContainerRef} />
      </div>
    );
  }

  // Mode Demo Gmail (agar bisa langsung diuji sebelum isi Google OAuth Client ID di Admin)
  return (
    <>
      <button
        type="button"
        className="btn btn-google"
        onClick={() => setShowDemoModal(true)}
        disabled={loading}
      >
        <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
          <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
          <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
          <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
          <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
        </svg>
        {label}
      </button>

      {showDemoModal && (
        <div className="modal-backdrop" onClick={() => setShowDemoModal(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ fontSize: "1.18rem", marginBottom: 6 }}>
              Masuk dengan Akun Gmail
            </h3>
            <p style={{ fontSize: "0.84rem", color: "var(--go-muted)", marginBottom: 16 }}>
              Mode Demo Lokal aktif karena <strong>Google Client ID</strong> belum diisi di
              Panel Admin. Masukkan alamat Gmail Anda untuk simulasi login/daftar otomatis.
            </p>
            <form onSubmit={submitDemoGmail}>
              <div className="form-group">
                <label>Alamat Gmail *</label>
                <input
                  type="email"
                  className="input"
                  required
                  placeholder="namaanda@gmail.com"
                  value={demoEmail}
                  onChange={(e) => setDemoEmail(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>Nama Lengkap</label>
                <input
                  className="input"
                  placeholder="Nama tampilan akun"
                  value={demoName}
                  onChange={(e) => setDemoName(e.target.value)}
                />
              </div>
              <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setShowDemoModal(false)}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={loading}
                >
                  {loading ? "Memproses..." : "Masuk via Gmail"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
