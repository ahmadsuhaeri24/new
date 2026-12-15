"use client";

import { useEffect, useRef, useState } from "react";
import {
  API_URL,
  getUserSession,
  resolveAvatarUrl,
  setUserSession,
} from "../lib/api";

const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB

async function parseJsonSafe(res) {
  const text = await res.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    if (res.status === 404) {
      throw new Error(
        "Endpoint profil tidak ditemukan (404). Tutup jendela backend lama (v2) lalu jalankan ulang start-backend.bat dari folder v3."
      );
    }
    throw new Error(
      `Respon server tidak valid (HTTP ${res.status}): ${text.slice(0, 120)}`
    );
  }
}

export default function ProfileDropdown({ user, onLogout }) {
  const wrapRef = useRef(null);
  const fileInputRef = useRef(null);
  const nameInputRef = useRef(null);

  const [open, setOpen] = useState(false);
  const [nama, setNama] = useState(user?.nama || "");
  const [email, setEmail] = useState(user?.email || "");
  const [noHp, setNoHp] = useState(user?.no_hp || "");
  const [hasPassword, setHasPassword] = useState(user?.has_password !== false);

  const [pendingFile, setPendingFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [removeAvatar, setRemoveAvatar] = useState(false);

  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const resetFormFromUser = (u) => {
    setNama(u?.nama || "");
    setEmail(u?.email || "");
    setNoHp(u?.no_hp || "");
    setHasPassword(u?.has_password !== false);
    setPendingFile(null);
    setRemoveAvatar(false);
    setShowPasswordForm(false);
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setError("");
    setSuccess("");
    setPreviewUrl((prev) => {
      if (prev && prev.startsWith("blob:")) URL.revokeObjectURL(prev);
      return "";
    });
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  // Sinkronkan data terbaru dari server saat popover dibuka
  useEffect(() => {
    if (!open) return;
    resetFormFromUser(user);

    const { token } = getUserSession();
    if (!token) return;
    let cancelled = false;
    fetch(`${API_URL}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((fresh) => {
        if (cancelled || !fresh) return;
        setNama(fresh.nama || "");
        setEmail(fresh.email || "");
        setNoHp(fresh.no_hp || "");
        setHasPassword(fresh.has_password !== false);
        setUserSession(token, fresh);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Tutup saat klik di luar atau tekan Escape
  useEffect(() => {
    if (!open) return;
    const handleOutside = (e) => {
      if (saving) return;
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (saving) return;
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [open, saving]);

  // Bersihkan blob URL saat unmount
  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handleFileChange = (e) => {
    setError("");
    setSuccess("");
    const file = e.target.files?.[0];
    if (!file) return;

    const validTypes = ["image/jpeg", "image/png"];
    if (!validTypes.includes(file.type)) {
      setError("Format foto harus JPG atau PNG.");
      e.target.value = "";
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setError("Ukuran foto maksimal 2 MB.");
      e.target.value = "";
      return;
    }

    const blobUrl = URL.createObjectURL(file);
    setPreviewUrl((prev) => {
      if (prev && prev.startsWith("blob:")) URL.revokeObjectURL(prev);
      return blobUrl;
    });
    setPendingFile(file);
    setRemoveAvatar(false);
  };

  const handleMarkRemovePhoto = () => {
    setError("");
    setSuccess("");
    setPendingFile(null);
    setPreviewUrl((prev) => {
      if (prev && prev.startsWith("blob:")) URL.revokeObjectURL(prev);
      return "";
    });
    setRemoveAvatar(true);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleCancel = () => {
    if (saving) return;
    resetFormFromUser(user);
    setOpen(false);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    const trimmedNama = nama.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedHp = noHp.trim();

    if (!trimmedNama) {
      setError("Nama lengkap wajib diisi.");
      return;
    }
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setError("Masukkan alamat email yang valid.");
      return;
    }

    const wantsPasswordChange =
      showPasswordForm &&
      (currentPassword.length > 0 ||
        newPassword.length > 0 ||
        confirmPassword.length > 0);

    if (wantsPasswordChange) {
      if (hasPassword && !currentPassword) {
        setError("Masukkan kata sandi lama terlebih dahulu.");
        return;
      }
      if (newPassword.length < 6) {
        setError("Kata sandi baru minimal 6 karakter.");
        return;
      }
      if (newPassword !== confirmPassword) {
        setError("Konfirmasi kata sandi baru tidak cocok.");
        return;
      }
    }

    const { token } = getUserSession();
    if (!token) {
      setError("Sesi login tidak ditemukan. Silakan masuk ulang.");
      return;
    }

    setSaving(true);
    try {
      // 1. Perbarui data profil (nama, email, no_hp, & hapus foto jika dipilih)
      const profRes = await fetch(`${API_URL}/api/auth/profile`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          nama: trimmedNama,
          email: trimmedEmail,
          no_hp: trimmedHp,
          remove_avatar: removeAvatar && !pendingFile,
        }),
      });
      const profData = await parseJsonSafe(profRes);
      if (!profRes.ok) {
        throw new Error(profData.error || "Gagal memperbarui data profil.");
      }

      let activeToken = profData.token || token;
      let latestUser = profData.user;

      // 2. Unggah foto baru jika ada file yang dipilih
      if (pendingFile) {
        const formData = new FormData();
        formData.append("avatar", pendingFile);
        const avRes = await fetch(`${API_URL}/api/auth/profile/avatar`, {
          method: "POST",
          headers: { Authorization: `Bearer ${activeToken}` },
          body: formData,
        });
        const avData = await parseJsonSafe(avRes);
        if (!avRes.ok) {
          setUserSession(activeToken, latestUser);
          throw new Error(avData.error || "Gagal mengunggah foto profil.");
        }
        latestUser = avData.user;
      }

      // 3. Perbarui kata sandi jika bagian ubah kata sandi diisi
      if (wantsPasswordChange) {
        const pwRes = await fetch(`${API_URL}/api/auth/password`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${activeToken}`,
          },
          body: JSON.stringify({
            current_password: currentPassword,
            new_password: newPassword,
          }),
        });
        const pwData = await parseJsonSafe(pwRes);
        if (!pwRes.ok) {
          setUserSession(activeToken, latestUser);
          throw new Error(pwData.error || "Gagal mengubah kata sandi.");
        }
        if (pwData.user) latestUser = pwData.user;
      }

      setUserSession(activeToken, latestUser);
      setHasPassword(latestUser?.has_password !== false);
      setPendingFile(null);
      setRemoveAvatar(false);
      setPreviewUrl((prev) => {
        if (prev && prev.startsWith("blob:")) URL.revokeObjectURL(prev);
        return "";
      });
      setShowPasswordForm(false);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      if (fileInputRef.current) fileInputRef.current.value = "";
      setSuccess("Perubahan profil berhasil disimpan!");
    } catch (err) {
      setError(err.message || "Terjadi kesalahan saat menyimpan profil.");
    } finally {
      setSaving(false);
    }
  };

  const navAvatarSrc = resolveAvatarUrl(user?.avatar);
  const modalAvatarSrc = pendingFile
    ? previewUrl
    : removeAvatar
    ? ""
    : navAvatarSrc;
  const hasVisibleAvatar = Boolean(modalAvatarSrc);
  const initialLetter = (nama || user?.nama || "U").trim().charAt(0).toUpperCase();
  const firstName = (user?.nama || "User").trim().split(" ")[0];

  return (
    <div className="user-chip-wrap" ref={wrapRef}>
      <div className={`user-chip ${open ? "open" : ""}`}>
        <button
          type="button"
          className="profile-trigger"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-haspopup="dialog"
        >
          <span className="user-avatar">
            {navAvatarSrc ? (
              <img
                src={navAvatarSrc}
                alt={user?.nama || "Profil"}
                style={{ width: "100%", height: "100%", objectFit: "cover" }}
              />
            ) : (
              (user?.nama || "U").charAt(0).toUpperCase()
            )}
          </span>
          <span className="user-chip-name">{firstName}</span>
          <span className="profile-label">
            Profil
            <svg
              className={`profile-caret ${open ? "rotated" : ""}`}
              width="12"
              height="12"
              viewBox="0 0 12 12"
              fill="none"
              aria-hidden="true"
            >
              <path d="M3 4.5L6 7.5L9 4.5" fill="currentColor" />
            </svg>
          </span>
        </button>

        <span className="user-chip-divider" aria-hidden="true" />

        <button type="button" className="logout-btn" onClick={onLogout}>
          Keluar
        </button>
      </div>

      {open && (
        <div
          className="profile-popover"
          role="dialog"
          aria-label="Ubah Profil"
        >
          <div className="profile-popover-header">
            <div>
              <h3>Ubah Profil</h3>
              <p>Perbarui data diri dan foto profil Anda</p>
            </div>
            <button
              type="button"
              className="profile-close-btn"
              onClick={handleCancel}
              aria-label="Tutup"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
              >
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>
          </div>

          <form onSubmit={handleSave} className="profile-popover-body">
            {error && <div className="alert alert-err profile-alert">{error}</div>}
            {success && <div className="alert alert-ok profile-alert">{success}</div>}

            {/* Bagian Foto Profil */}
            <div className="profile-photo-row">
              <div
                className="profile-avatar-lg-wrap"
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                title="Klik untuk mengganti foto profil"
              >
                <div className="profile-avatar-lg">
                  {modalAvatarSrc ? (
                    <img
                      src={modalAvatarSrc}
                      alt={nama || "Foto Profil"}
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                  ) : (
                    initialLetter
                  )}
                </div>
                <span className="avatar-cam-badge" aria-hidden="true">
                  <svg
                    width="13"
                    height="13"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                    <circle cx="12" cy="13" r="4" />
                  </svg>
                </span>
              </div>

              <div className="profile-photo-actions">
                <div className="profile-photo-btns">
                  <button
                    type="button"
                    className="btn-photo-upload"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                      <polyline points="17 8 12 3 7 8" />
                      <line x1="12" y1="3" x2="12" y2="15" />
                    </svg>
                    Ganti Foto
                  </button>

                  {hasVisibleAvatar && (
                    <button
                      type="button"
                      className="btn-photo-delete"
                      onClick={handleMarkRemovePhoto}
                    >
                      Hapus Foto
                    </button>
                  )}
                </div>
                <span className="profile-photo-hint">Maks. 2 MB (JPG, PNG)</span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png"
                  onChange={handleFileChange}
                  style={{ display: "none" }}
                />
              </div>
            </div>

            {/* Form Data Diri */}
            <div className="profile-field">
              <label htmlFor="prof-nama">Nama Lengkap</label>
              <div className="profile-input-wrap">
                <input
                  ref={nameInputRef}
                  id="prof-nama"
                  type="text"
                  className="profile-input has-trailing-icon"
                  value={nama}
                  onChange={(e) => setNama(e.target.value)}
                  placeholder="Nama lengkap Anda"
                  required
                />
                <button
                  type="button"
                  className="input-trailing-icon"
                  onClick={() => nameInputRef.current?.focus()}
                  aria-label="Edit nama lengkap"
                  tabIndex={-1}
                >
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M12 20h9" />
                    <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                  </svg>
                </button>
              </div>
            </div>

            <div className="profile-field">
              <label htmlFor="prof-email">Email</label>
              <input
                id="prof-email"
                type="email"
                className="profile-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@email.com"
                required
              />
            </div>

            <div className="profile-field">
              <label htmlFor="prof-hp">Nomor Telepon</label>
              <input
                id="prof-hp"
                type="tel"
                className="profile-input"
                value={noHp}
                onChange={(e) => setNoHp(e.target.value)}
                placeholder="0812-3456-7890"
              />
            </div>

            {/* Kata Sandi */}
            <div className="profile-field">
              <label>Kata Sandi</label>
              {!showPasswordForm ? (
                <div className="profile-password-display">
                  <span className="password-dots">
                    {hasPassword ? "••••••••" : "Belum diatur"}
                  </span>
                  <button
                    type="button"
                    className="btn-inline-link"
                    onClick={() => {
                      setShowPasswordForm(true);
                      setError("");
                      setSuccess("");
                    }}
                  >
                    {hasPassword ? "Ubah Kata Sandi" : "Atur Kata Sandi"}
                  </button>
                </div>
              ) : (
                <div className="password-panel">
                  <div className="password-panel-head">
                    <span>
                      {hasPassword ? "Ubah Kata Sandi" : "Buat Kata Sandi Baru"}
                    </span>
                    <button
                      type="button"
                      className="btn-inline-link"
                      onClick={() => {
                        setShowPasswordForm(false);
                        setCurrentPassword("");
                        setNewPassword("");
                        setConfirmPassword("");
                      }}
                    >
                      Batal
                    </button>
                  </div>

                  {hasPassword && (
                    <input
                      type="password"
                      className="profile-input"
                      placeholder="Kata sandi lama"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      autoComplete="current-password"
                    />
                  )}
                  <input
                    type="password"
                    className="profile-input"
                    placeholder="Kata sandi baru (minimal 6 karakter)"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    autoComplete="new-password"
                  />
                  <input
                    type="password"
                    className="profile-input"
                    placeholder="Konfirmasi kata sandi baru"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    autoComplete="new-password"
                  />
                </div>
              )}
            </div>

            <div className="profile-popover-footer">
              <button
                type="button"
                className="btn-profile-cancel"
                onClick={handleCancel}
                disabled={saving}
              >
                Batal
              </button>
              <button
                type="submit"
                className="btn-profile-save"
                disabled={saving}
              >
                {saving ? "Menyimpan..." : "Simpan Perubahan"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
