// src/types/post.ts
import type { Timestamp } from "firebase/firestore";
import type { PostType } from "@/types/category";

export type PostStatus = "draft" | "pending" | "published";
export type RecommendationListFormat = "ranked" | "reading_order" | "starter_guide" | "thematic";
export interface RecommendationItem {
  type: "work" | "poem";  // Eser ya da şiir (Şiir Önerileri)
  id: string;             // works/{id} veya poems/{id}
  note: string;           // "Neden bu kitap?"
}
export interface Post {
  id: string;
  post_type: PostType;
  title: string;
  slug: string;
  excerpt: string; // Liste ve kartlarda görünen kısa özet
  content: string; // Yazının gövdesi
  coverURL: string | null;
items?: RecommendationItem[];               // Sıralı liste                      // Sorgu için: bu şiirin geçtiği listeler
  listFormat?: RecommendationListFormat | null;
  literaryTraditionIds?: string[];  
  categoryId: string | null; // categories/{id}
  authorId: string | null; // authors/{id} — yazının ilgili olduğu yazar (opsiyonel)
  tagIds: string[]; // tags/{id}
  themeIds: string[]; // themes/{id}
formId?: string | null;   // genres/{id} — nazım şekli
meter?: string | null; 
  status: PostStatus;
  isFeatured: boolean;
  readingTime: number | null; // Dakika
  viewCount: number;
  book_kind?: "review" | "recommendation";
  publishedAt: Timestamp | null;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
    authorIds?: string[];  // İlgili yazarlar (inceleme, öneri, edebiyat yazısı)
  workIds?: string[];    // İlgili eserler (öneri listesi, edebiyat yazısı)
  poemIds?: string[];    // İlgili şiirler
  createdBy?: string;
  authorName: string;
  displayDate?: string | null; 
  coverPath: string | null;
  workId?: string | null; // works/{id} — incelenen kitap
  periodIds?: string[]; // periods/{id}
  // users/{uid} — yazıyı panelde ekleyen kişi
  coverAlt: string | null;
  seo: {
    title: string; // <title> etiketi
    description: string; // <meta name="description">
  };
  socialPostIds: string[];
  rating?: number | null;   // 1–10 editör puanı
    poemId?: string | null;   // Şiir sayfasında: bağlı şiir tanımı (poems/{id})
      translator?: string | null;  // Günün Alıntısı: çeviriyse çevirmen
}

export const postStatusConfig: Record<
  PostStatus,
  { label: string; color: string; mantineColor: string }
> = {
  draft: {
    label: "Taslak",
    color: "bg-gray-100 text-gray-700",
    mantineColor: "gray",
  },
  pending: {
    label: "Beklemede",
    color: "bg-amber-100 text-amber-700",
    mantineColor: "yellow",
  },
  published: {
    label: "Yayında",
    color: "bg-emerald-100 text-emerald-700",
    mantineColor: "green",
  },
};
