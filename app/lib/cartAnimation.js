"use client";

import { gsap } from "gsap";

/**
 * Animasi foto produk terbang ke tombol keranjang.
 * Menggunakan clone DOM + GSAP agar tidak mengubah layout kartu produk.
 */
export function animateProductToCart(sourceElement, imageUrl) {
  if (typeof window === "undefined" || !sourceElement) return;

  const cartTarget = document.querySelector("[data-cart-target]");
  if (!cartTarget) return;

  const sourceRect = sourceElement.getBoundingClientRect();
  const targetRect = cartTarget.getBoundingClientRect();
  if (!sourceRect.width || !sourceRect.height || !targetRect.width || !targetRect.height) return;

  const image = document.createElement("img");
  image.src = imageUrl || sourceElement.currentSrc || sourceElement.src || "";
  image.alt = "";
  Object.assign(image.style, {
    position: "fixed",
    zIndex: "10000",
    left: `${sourceRect.left}px`,
    top: `${sourceRect.top}px`,
    width: `${Math.min(sourceRect.width, 190)}px`,
    height: `${Math.min(sourceRect.height, 150)}px`,
    objectFit: "contain",
    borderRadius: "14px",
    pointerEvents: "none",
    transformOrigin: "center center",
    boxShadow: "0 18px 45px rgba(0,0,0,.28)",
    border: "2px solid rgba(255,255,255,.95)",
    background: "#fff",
    willChange: "transform, opacity",
  });
  document.body.appendChild(image);

  const startX = sourceRect.left + sourceRect.width / 2;
  const startY = sourceRect.top + sourceRect.height / 2;
  const endX = targetRect.left + targetRect.width / 2;
  const endY = targetRect.top + targetRect.height / 2;
  const deltaX = endX - startX;
  const deltaY = endY - startY;

  gsap.set(image, { x: 0, y: 0, scale: 1, rotationY: 0, rotationZ: 0, opacity: 1, perspective: 900 });
  const timeline = gsap.timeline({
    onComplete: () => image.remove(),
    onInterrupt: () => image.remove(),
  });

  // Arc fly: naik sedikit, berputar 3D, lalu mengecil masuk ke keranjang.
  timeline
    .to(image, {
      duration: 0.42,
      x: deltaX * 0.48,
      y: deltaY * 0.48 - 115,
      scale: 0.72,
      rotationY: 220,
      rotationZ: 14,
      ease: "power2.out",
    })
    .to(image, {
      duration: 0.48,
      x: deltaX,
      y: deltaY,
      scale: 0.12,
      rotationY: 560,
      rotationZ: 32,
      opacity: 0.25,
      ease: "power3.in",
    });

  // Pulse pada tombol keranjang saat foto sampai.
  timeline.call(() => {
    gsap.fromTo(
      cartTarget,
      { scale: 1, rotationZ: 0, boxShadow: "0 0 0 rgba(22,163,74,0)" },
      {
        scale: 1.12,
        rotationZ: -2,
        duration: 0.16,
        yoyo: true,
        repeat: 1,
        ease: "power2.out",
        clearProps: "transform",
      }
    );
  });
}
