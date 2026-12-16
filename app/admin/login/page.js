"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { API_URL, setAdminSession } from "../../lib/api";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/admin/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          data.error ||
            data.message ||
            (res.status === 503
              ? "Backend belum siap. Periksa koneksi database dan konfigurasi Vercel."
              : `Login admin gagal (HTTP ${res.status}).`)
        );
      }
      if (!data.token || !data.admin) {
        throw new Error("Server tidak mengirim sesi admin yang valid.");
      }
      setAdminSession(data.token, data.admin);
      router.replace("/admin");
    } catch (err) {
      setError(
        err instanceof TypeError
          ? "Tidak dapat terhubung ke server admin. Periksa koneksi backend."
          : err.message || "Login admin gagal."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-wrapper">
      <div
        className="card card-pad"
        style={{
          borderTop: "5px solid var(--go-dark)",
        }}
      >
        <div style={{ marginBottom: 20 }}>
          <span
            className="badge"
            style={{ background: "var(--go-dark)", color: "#4ade80", marginBottom: 10 }}
          >
            Portal Khusus Admin
          </span>
          <h1 style={{ fontSize: "1.6rem", marginBottom: 6 }}>Login Administrator</h1>
          <p style={{ fontSize: "0.88rem", color: "var(--go-muted)" }}>
            Halaman ini terpisah dari login pembeli. Hanya akun dengan role{" "}
            <strong>Admin</strong> yang dapat masuk.
          </p>
        </div>

        {error && <div className="alert alert-err">{error}</div>}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>Email Admin</label>
            <input
              type="email"
              className="input"
              required
              autoComplete="username"
              placeholder="Masukkan email admin"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label>Password Admin</label>
            <input
              type="password"
              className="input"
              required
              autoComplete="current-password"
              placeholder="Masukkan password admin"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <button
            type="submit"
            className="btn btn-dark"
            style={{ width: "100%", marginTop: 6 }}
            disabled={loading}
          >
            {loading ? "Memverifikasi..." : "Masuk Dashboard Admin"}
          </button>
        </form>

        <div
          style={{
            marginTop: 20,
            paddingTop: 14,
            borderTop: "1px solid var(--go-border)",
            fontSize: "0.82rem",
            color: "var(--go-subtle)",
            textAlign: "center",
          }}
        >
          Gunakan email dan password akun Admin yang terdaftar di database toko.
          <div style={{ marginTop: 10 }}>
            <Link href="/login" style={{ color: "var(--go-green-dark)", fontWeight: 700 }}>
              &larr; Kembali ke Login Pembeli
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
