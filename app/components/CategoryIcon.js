"use client";

const CATEGORY_ICON_RULES = [
  { keys: ["semua", "all"], src: "/images/categories/semua-produk.svg" },
  { keys: ["teleskop", "scope", "optic"], src: "/images/categories/teleskop.png" },
  { keys: ["sparepart", "spare part", "seal", "part"], src: "/images/categories/sparepart.svg" },
  { keys: ["bipod"], src: "/images/categories/bipod.png" },
  { keys: ["monting", "mounting", "mount", "ring"], src: "/images/categories/monting.png" },
  { keys: ["laser", "senter", "flashlight"], src: "/images/categories/laser-senter.png" },
  { keys: ["peredam", "silencer", "suppressor"], src: "/images/categories/peredam.png" },
  { keys: ["popor", "stock"], src: "/images/categories/popor.png" },
  { keys: ["tabung", "botol", "cylinder", "tank"], src: "/images/categories/tabung.png" },
  { keys: ["tali", "sandang", "sling"], src: "/images/categories/tali-sandang.png" },
  { keys: ["tripod"], src: "/images/categories/tripod.svg" },
  { keys: ["tenda", "tent", "camp"], src: "/images/categories/tenda.svg" },
  { keys: ["misumi", "per ", "spring"], src: "/images/categories/per-misumi.svg" },
  { keys: ["pisau", "knife", "golok", "belati"], src: "/images/categories/pisau.png" },
];

export function resolveCategoryIconSrc(nameOrSlug) {
  const text = String(nameOrSlug || "").toLowerCase().trim();
  if (!text) return "/images/categories/semua-produk.svg";
  if (text === "per") return "/images/categories/per-misumi.svg";
  for (const rule of CATEGORY_ICON_RULES) {
    for (const k of rule.keys) {
      if (text.includes(k)) {
        return rule.src;
      }
    }
  }
  return "/images/categories/sparepart.svg";
}

export default function CategoryIcon({ name, slug, size = 34 }) {
  const src = resolveCategoryIconSrc(name || slug);
  return (
    <img
      src={src}
      alt={name || "Kategori"}
      width={size}
      height={size}
      className="cat-icon-img"
      loading="lazy"
    />
  );
}
