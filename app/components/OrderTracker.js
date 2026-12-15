"use client";

import { formatDateTime, statusLabel } from "../lib/api";

const STEPS = [
  { key: "PAID", step: 1, label: "Belum Di-packing", sub: "Antrean gudang" },
  { key: "PROCESSING", step: 2, label: "Sedang Disiapkan", sub: "Proses packing" },
  { key: "SHIPPED", step: 3, label: "Sedang Dikirim", sub: "Dalam perjalanan" },
  { key: "DELIVERED", step: 4, label: "Terkirim", sub: "Tiba di tujuan" },
  { key: "COMPLETED", step: 5, label: "Diterima Customer", sub: "Pesanan selesai" },
];

const ACTOR_LABELS = {
  system: "Sistem",
  admin: "Toko / Gudang",
  courier: "Kurir",
  customer: "Customer",
};

export default function OrderTracker({
  order,
  showTimeline = false,
  compact = false,
}) {
  if (!order) return null;
  const info = statusLabel(order.status);
  const currentStep = info.step;
  const tracking = Array.isArray(order.tracking) ? [...order.tracking].reverse() : [];

  return (
    <div className={`order-tracker ${compact ? "compact" : ""}`}>
      {order.status === "CANCELLED" ? (
        <div className="alert alert-err" style={{ marginBottom: showTimeline ? 16 : 0 }}>
          <strong>Pesanan Dibatalkan</strong> &mdash; Transaksi ini tidak dilanjutkan.
        </div>
      ) : (
        <>
          {currentStep === 0 && (
            <div className="tracker-pre-note">
              <span className="tracker-pre-dot" />
              <span>
                <strong>{info.text}:</strong> {info.desc}
              </span>
            </div>
          )}

          <div className="order-stepper" role="list" aria-label="Progres pesanan">
            {STEPS.map((s, idx) => {
              const isDone = currentStep > s.step || (currentStep === 5 && s.step === 5);
              const isActive = currentStep === s.step && currentStep !== 5;
              const isReached = currentStep >= s.step;
              const lineFilled = currentStep > s.step;

              return (
                <div
                  key={s.key}
                  role="listitem"
                  className={`stepper-item ${
                    isDone ? "done" : isActive ? "active" : "pending"
                  }`}
                >
                  {idx < STEPS.length - 1 && (
                    <div
                      className={`stepper-line ${lineFilled ? "filled" : ""}`}
                      aria-hidden="true"
                    />
                  )}
                  <div className="stepper-node" aria-hidden="true">
                    {isDone ? (
                      <svg
                        width="13"
                        height="13"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    ) : isActive ? (
                      <span className="stepper-active-dot" />
                    ) : (
                      <span>{s.step}</span>
                    )}
                  </div>
                  <div className="stepper-text">
                    <div className={`stepper-label ${isReached ? "reached" : ""}`}>
                      {s.label}
                    </div>
                    {!compact && <div className="stepper-sub">{s.sub}</div>}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {showTimeline && (
        <div className="tracking-timeline-wrap">
          <div className="tracking-timeline-head">
            <span>Riwayat Status &amp; Pengiriman</span>
            <span className="tracking-count">{tracking.length} pembaruan</span>
          </div>

          {tracking.length === 0 ? (
            <p style={{ fontSize: "0.84rem", color: "var(--go-subtle)" }}>
              Belum ada riwayat pembaruan.
            </p>
          ) : (
            <div className="tracking-timeline">
              {tracking.map((ev, idx) => {
                const isLatest = idx === 0;
                return (
                  <div
                    key={`${ev.status}-${ev.timestamp}-${idx}`}
                    className={`timeline-item ${isLatest ? "latest" : ""}`}
                  >
                    <div className="timeline-marker">
                      <span className="timeline-dot" />
                      {idx < tracking.length - 1 && <span className="timeline-rail" />}
                    </div>
                    <div className="timeline-content">
                      <div className="timeline-top">
                        <strong className="timeline-title">{ev.title}</strong>
                        <span className="timeline-time">
                          {formatDateTime(ev.timestamp)}
                        </span>
                      </div>
                      {ev.description && (
                        <p className="timeline-desc">{ev.description}</p>
                      )}
                      <div className="timeline-meta">
                        {ev.location && (
                          <span className="timeline-pill">{ev.location}</span>
                        )}
                        {ev.actor && (
                          <span className="timeline-actor">
                            Oleh: {ACTOR_LABELS[ev.actor] || ev.actor}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
