// src/lib/nav-counts.ts
"use client";

import { useEffect, useState } from "react";
import { subscribePosts } from "@/services/post.service";
import { subscribeCategories } from "@/services/category.service";
import type { Post } from "@/types/post";

// Menüdeki öğe kimliği (navbar.config id) → canlı sayı ve etiket
export type NavCounts = Record<number, { count: number; label: string }>;

export function useNavCounts(): NavCounts {
  const [posts, setPosts] = useState<Record<string, Post[]>>({});
  const [categoryCount, setCategoryCount] = useState<number | null>(null);

  useEffect(() => {
    const types = ["blog", "book", "poetry", "biography", "quote"] as const;
    const unsubs = types.map((t) =>
      subscribePosts(t, (list) => setPosts((prev) => ({ ...prev, [t]: list ?? [] })), () => {}),
    );
    unsubs.push(subscribeCategories((list) => setCategoryCount(list.length), () => {}));
    return () => unsubs.forEach((u) => u());
  }, []);

  const books = posts.book ?? [];
  const reviews = books.filter((p) => (p.book_kind ?? "review") === "review").length;
  const recommendations = books.length - reviews;

  const counts: NavCounts = {};
  if (posts.blog) counts[2] = { count: posts.blog.length, label: "yazı" };
  if (posts.book) counts[3] = { count: reviews, label: `inceleme · ${recommendations} öneri` };
  if (posts.poetry) counts[5] = { count: posts.poetry.length, label: "şiir" };
  if (posts.biography) counts[6] = { count: posts.biography.length, label: "biyografi" };
  if (posts.quote) counts[10] = { count: posts.quote.length, label: "alıntı" };
  if (categoryCount !== null) counts[7] = { count: categoryCount, label: "kategori" };
  return counts;
}