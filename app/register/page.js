"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { API_URL, setUserSession } from "../lib/api";
import GoogleLoginButton from "../components/GoogleLoginButton";

export default function RegisterPage() {
  const router = useRouter();
  const [form, setForm] = useState({
    nama: "",
    email: "",
    no_hp: "",
    password: "",
    confirm: "",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (form.password.length < 6) {
      setError("Password minimal 6 karakter");
      return;
    }
    if (form.password !== form.confirm) {
      setError("Konfirmasi password tidak cocok");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nama: form.nama,
          email: form.email,
          no_hp: form.no_hp,
          password: form.password,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Pendaftaran gagal");
      setUserSession(data.token, data.user);
      router.push("/");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-wrapper">
      <div className="card card-pad">
        <div style={{ marginBottom: 20 }}>
          <span className="badge badge-ok" style={{ marginBottom: 10 }}>
            Daftar Pembeli Baru
          </span>
          <h1 style={{ fontSize: "1.65rem", marginBottom: 6 }}>
            Buat akun GoMarket
          </h1>
          <p style={{ fontSize: "0.9rem", color: "var(--go-muted)" }}>
            Gratis dan cepat. Bisa langsung daftar memakai akun Gmail.
          </p>
        </div>

        {error && <div className="alert alert-err">{error}</div>}

        <GoogleLoginButton
          label="Daftar cepat dengan Gmail / Google"
          onSuccess={(data) => {
            setUserSession(data.token, data.user);
            router.push("/");
          }}
          onError={(msg) => setError(msg)}
        />

        <div className="divider">atau daftar manual</div>

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>Nama Lengkap *</label>
            <input
              className="input"
              required
              placeholder="Contoh: Ahmad Suhaeri"
              value={form.nama}
              onChange={(e) => setForm({ ...form, nama: e.target.value })}
            />
          </div>
          <div className="form-group">
            <label>Email *</label>
            <input
              type="email"
              className="input"
              required
              placeholder="nama@gmail.com"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>
          <div className="form-group">
            <label>Nomor HP / WhatsApp *</label>
            <input
              className="input"
              required
              placeholder="0812xxxxxxxx"
              value={form.no_hp}
              onChange={(e) => setForm({ ...form, no_hp: e.target.value })}
            />
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>Password *</label>
              <input
                type="password"
                className="input"
                required
                placeholder="Min. 6 karakter"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label>Ulangi Password *</label>
              <input
                type="password"
                className="input"
                required
                placeholder="Ketik ulang"
                value={form.confirm}
                onChange={(e) => setForm({ ...form, confirm: e.target.value })}
              />
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: "100%", marginTop: 6 }}
            disabled={loading}
          >
            {loading ? "Mendaftarkan..." : "Buat Akun"}
          </button>
        </form>

        <div
          style={{
            marginTop: 20,
            paddingTop: 16,
            borderTop: "1px solid var(--go-border)",
            fontSize: "0.88rem",
            textAlign: "center",
          }}
        >
          Sudah punya akun?{" "}
          <Link href="/login" style={{ color: "var(--go-green-dark)", fontWeight: 800 }}>
            Masuk di sini
          </Link>
        </div>
      </div>
    </div>
  );
}
