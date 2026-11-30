// Sitedeki adres yapısı. Değişirse yalnızca bu dosya güncellenir.
import type { PostType } from "@/types/category";

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://edebiakis.com").replace(/\/$/, "");

export const SITE_SECTIONS = {
  blog: "/edebiyat-yazilari/",           // Alt kategori adreste yer almaz (seçenek B)
  bookReview: "/kitap/incelemeler/",
  bookRecommendation: "/kitap/oneriler/",
  biography: "/yazar/",                  // Yazarın tek adresi; slug yazar tanımından gelir
  poetry: "/siir/",
} as const;

// Bir yazının sitedeki adres ön eki. Sayfası olmayan türlerde null (Günün Alıntısı)
export function postPathPrefix(
  postType: PostType,
  bookKind?: "review" | "recommendation",
): string | null {
  switch (postType) {
    case "blog":      return SITE_SECTIONS.blog;
    case "book":      return bookKind === "recommendation" ? SITE_SECTIONS.bookRecommendation : SITE_SECTIONS.bookReview;
    case "biography": return SITE_SECTIONS.biography;
    case "poetry":    return SITE_SECTIONS.poetry;
    default:          return null;
  }
}

export function postPath(post: { post_type: PostType; slug: string; book_kind?: "review" | "recommendation" }) {
  const prefix = postPathPrefix(post.post_type, post.book_kind);
  return prefix ? `${prefix}${post.slug}` : null;
}