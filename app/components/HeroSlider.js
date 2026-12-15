"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { API_URL, resolveMediaUrl } from "../lib/api";

const DEFAULT_SLIDER_BG = "/images/sliders/banner-tactical-olive.svg";
const AUTO_PLAY_MS = 5500;

function isSlideLive(slide, nowMs) {
  if (!slide || slide.aktif === false) return false;
  if (slide.start_at) {
    const startMs = new Date(slide.start_at).getTime();
    if (!Number.isNaN(startMs) && nowMs < startMs) return false;
  }
  if (slide.end_at) {
    const endMs = new Date(slide.end_at).getTime();
    if (!Number.isNaN(endMs) && nowMs > endMs) return false;
  }
  return true;
}

function formatValidityLabel(endAt, nowMs) {
  if (!endAt) return "";
  const endDate = new Date(endAt);
  if (Number.isNaN(endDate.getTime())) return "";
  const diffMs = endDate.getTime() - nowMs;
  if (diffMs <= 0) return "";

  const hours = Math.floor(diffMs / 3600000);
  const mins = Math.floor((diffMs % 3600000) / 60000);
  if (hours < 24) {
    return hours > 0
      ? `Berakhir dalam ${hours}j ${mins}m`
      : `Berakhir dalam ${Math.max(1, mins)} menit`;
  }
  const dateStr = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(endDate);
  return `Berlaku s/d ${dateStr}`;
}

export default function HeroSlider({ fallback = null }) {
  const [rawSliders, setRawSliders] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [activeIdx, setActiveIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef(null);

  const fetchSliders = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/api/sliders`, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setRawSliders(Array.isArray(data) ? data : []);
      setNowMs(Date.now());
    } catch {
      // biarkan fallback tampil jika backend belum aktif
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    fetchSliders();

    // 1. SSE Live Stream: begitu admin input/edit/hapus slider, langsung muncul di frontend!
    let es = null;
    try {
      es = new EventSource(`${API_URL}/api/sliders/stream`);
      es.addEventListener("sliders_updated", (evt) => {
        try {
          const updated = JSON.parse(evt.data);
          if (Array.isArray(updated)) {
            setRawSliders(updated);
            setNowMs(Date.now());
            setLoaded(true);
          }
        } catch {}
      });
    } catch {}

    // 2. Auto-expire checker tiap 15 detik agar slider yang melewati tanggal langsung hilang otomatis
    const clockTimer = setInterval(() => {
      setNowMs(Date.now());
    }, 15000);

    // 3. Sinkronisasi berkala 30 detik + saat tab difokuskan kembali
    const syncTimer = setInterval(fetchSliders, 30000);
    const onFocus = () => fetchSliders();
    const onCustom = () => fetchSliders();
    window.addEventListener("focus", onFocus);
    window.addEventListener("sliders-updated", onCustom);

    return () => {
      if (es) es.close();
      clearInterval(clockTimer);
      clearInterval(syncTimer);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("sliders-updated", onCustom);
    };
  }, [fetchSliders]);

  const activeSliders = useMemo(
    () => rawSliders.filter((sl) => isSlideLive(sl, nowMs)),
    [rawSliders, nowMs]
  );

  // Jaga index tetap valid saat jumlah slider berubah / ada yang kedaluwarsa otomatis
  useEffect(() => {
    if (activeSliders.length === 0) {
      setActiveIdx(0);
    } else if (activeIdx >= activeSliders.length) {
      setActiveIdx(0);
    }
  }, [activeSliders.length, activeIdx]);

  // Auto-play slide
  useEffect(() => {
    if (paused || activeSliders.length <= 1) return;
    const t = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % activeSliders.length);
    }, AUTO_PLAY_MS);
    return () => clearInterval(t);
  }, [paused, activeSliders.length]);

  const goPrev = () => {
    if (activeSliders.length <= 1) return;
    setActiveIdx((prev) => (prev - 1 + activeSliders.length) % activeSliders.length);
  };

  const goNext = () => {
    if (activeSliders.length <= 1) return;
    setActiveIdx((prev) => (prev + 1) % activeSliders.length);
  };

  const handleTouchStart = (e) => {
    touchStartX.current = e.touches?.[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e) => {
    if (touchStartX.current === null) return;
    const endX = e.changedTouches?.[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) > 45) {
      if (delta < 0) goNext();
      else goPrev();
    }
  };

  if (!loaded) {
    return <div className="hero-slider-skeleton" aria-hidden="true" />;
  }

  // Jika tidak ada slider aktif (atau semuanya sudah melewati tanggal), tampilkan fallback hero
  if (activeSliders.length === 0) {
    return fallback;
  }

  const safeIndex = Math.min(activeIdx, activeSliders.length - 1);

  return (
    <section
      className="hero-slider"
      aria-label="Promo & Banner Unggulan"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <div
        className="hero-slider-track"
        style={{ transform: `translateX(-${safeIndex * 100}%)` }}
      >
        {activeSliders.map((slide, idx) => {
          const imgSrc = resolveMediaUrl(slide.gambar, DEFAULT_SLIDER_BG);
          const validity = formatValidityLabel(slide.end_at, nowMs);
          const hasLink = Boolean(slide.link_url && slide.link_url.trim());
          const isExternal = hasLink && /^https?:\/\//i.test(slide.link_url.trim());
          const showText = slide.show_overlay !== false;

          const innerSlide = (
            <div
              className={`hero-slide ${idx === safeIndex ? "is-active" : ""} ${
                showText ? "has-overlay" : "image-only"
              }`}
            >
              <img
                src={imgSrc}
                alt={slide.judul || `Banner Promo ${idx + 1}`}
                className="hero-slide-bg"
                onError={(e) => {
                  e.currentTarget.src = DEFAULT_SLIDER_BG;
                }}
              />

              {showText && <div className="hero-slide-scrim" aria-hidden="true" />}

              {showText ? (
                <div className="hero-slide-content">
                  <div className="hero-slide-top-chips">
                    {slide.badge && (
                      <span className="hero-slide-badge">{slide.badge}</span>
                    )}
                    {validity && (
                      <span className="hero-slide-timer">
                        <span className="hero-slide-timer-dot" />
                        {validity}
                      </span>
                    )}
                  </div>

                  {slide.judul && <h1 className="hero-slide-title">{slide.judul}</h1>}
                  {slide.subjudul && (
                    <p className="hero-slide-subtitle">{slide.subjudul}</p>
                  )}

                  {(slide.cta_text || hasLink) && (
                    <div className="hero-slide-actions">
                      {isExternal ? (
                        <a
                          href={slide.link_url}
                          target="_blank"
                          rel="noreferrer"
                          className="btn hero-slide-cta"
                        >
                          <span>{slide.cta_text || "Lihat Promo"}</span>
                          <span>&rarr;</span>
                        </a>
                      ) : (
                        <Link
                          href={hasLink ? slide.link_url : "/#katalog"}
                          className="btn hero-slide-cta"
                        >
                          <span>{slide.cta_text || "Lihat Promo"}</span>
                          <span>&rarr;</span>
                        </Link>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                validity && (
                  <div className="hero-slide-floating-timer">
                    <span className="hero-slide-timer">
                      <span className="hero-slide-timer-dot" />
                      {validity}
                    </span>
                  </div>
                )
              )}
            </div>
          );

          if (!showText && hasLink) {
            return (
              <div key={slide.id} className="hero-slide-wrap">
                {isExternal ? (
                  <a
                    href={slide.link_url}
                    target="_blank"
                    rel="noreferrer"
                    style={{ display: "block", height: "100%" }}
                  >
                    {innerSlide}
                  </a>
                ) : (
                  <Link
                    href={slide.link_url}
                    style={{ display: "block", height: "100%" }}
                  >
                    {innerSlide}
                  </Link>
                )}
              </div>
            );
          }

          return (
            <div key={slide.id} className="hero-slide-wrap">
              {innerSlide}
            </div>
          );
        })}
      </div>

      {/* Navigation Arrows */}
      {activeSliders.length > 1 && (
        <>
          <button
            type="button"
            className="hero-slider-arrow prev"
            onClick={goPrev}
            aria-label="Slide sebelumnya"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </button>
          <button
            type="button"
            className="hero-slider-arrow next"
            onClick={goNext}
            aria-label="Slide berikutnya"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>

          {/* Dot Indicators & Counter */}
          <div className="hero-slider-dots" role="tablist" aria-label="Pilih slide">
            {activeSliders.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={idx === safeIndex}
                aria-label={`Slide ${idx + 1}`}
                className={`hero-slider-dot ${idx === safeIndex ? "active" : ""}`}
                onClick={() => setActiveIdx(idx)}
              />
            ))}
          </div>

          <div className="hero-slider-counter">
            {safeIndex + 1} / {activeSliders.length}
          </div>
        </>
      )}
    </section>
  );
}
