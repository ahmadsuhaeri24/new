"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { API_URL, setUserSession } from "../lib/api";
import GoogleLoginButton from "../components/GoogleLoginButton";

export default function UserLoginPage() {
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
      const res = await fetch(`${API_URL}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Login gagal");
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
            Akun Pembeli
          </span>
          <h1 style={{ fontSize: "1.65rem", marginBottom: 6 }}>
            Selamat datang kembali
          </h1>
          <p style={{ fontSize: "0.9rem", color: "var(--go-muted)" }}>
            Masuk untuk checkout lebih cepat dan pantau semua pesananmu.
          </p>
        </div>

        {error && <div className="alert alert-err">{error}</div>}

        <GoogleLoginButton
          label="Masuk dengan Gmail / Google"
          onSuccess={(data) => {
            setUserSession(data.token, data.user);
            router.push("/");
          }}
          onError={(msg) => setError(msg)}
        />

        <div className="divider">atau masuk dengan email</div>

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>Email</label>
            <input
              type="email"
              className="input"
              required
              placeholder="budi@gmail.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label>Password</label>
            <input
              type="password"
              className="input"
              required
              placeholder="Masukkan password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: "100%", marginTop: 6 }}
            disabled={loading}
          >
            {loading ? "Memproses..." : "Masuk"}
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
          Belum punya akun?{" "}
          <Link href="/register" style={{ color: "var(--go-green-dark)", fontWeight: 800 }}>
            Daftar sekarang
          </Link>
          <div style={{ marginTop: 10, fontSize: "0.8rem", color: "var(--go-subtle)" }}>
            Akun demo pembeli: <code>budi@gmail.com</code> / <code>user123</code>
          </div>

        </div>
      </div>
    </div>
  );
}
