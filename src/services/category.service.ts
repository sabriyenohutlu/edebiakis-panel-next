// src/services/category.service.ts
import {
  addDoc, collection, doc, getDocs, onSnapshot, orderBy, query,
  serverTimestamp, updateDoc, where, writeBatch,
} from "firebase/firestore";
import { db } from "../../firebase"; // kendi firebase dosyanın yolu
import type { Category } from "../types/category";

const categoriesCol = collection(db, "categories");

export type CategoryInput = Pick<
  Category,
  "title" | "name" | "slug" | "post_type" | "description" | "parent_id"
>;

// ——— Okuma ———

export function subscribeCategories(
  onData: (categories: Category[]) => void,
  onError: (err: Error) => void,
) {
  const q = query(categoriesCol, orderBy("order"));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Category)),
    onError,
  );
}

// Slug yalnızca aynı üst kategori içinde benzersiz olmalı:
// Kitaplar › incelemeler ile Şiirler › incelemeler birlikte var olabilir
export function isCategorySlugTaken(
  categories: Category[],
  slug: string,
  parentId: string | null,
  excludeId?: string,
) {
  return categories.some(
    (c) => c.slug === slug && (c.parent_id ?? null) === (parentId ?? null) && c.id !== excludeId,
  );
}

// Kategorinin sitedeki yolu: Kitaplar (kitap) › Kitap İncelemeleri (incelemeler) → "/kitap/incelemeler/"
export function categoryPath(category: Category, categories: Category[]) {
  const parent = category.parent_id ? categories.find((c) => c.id === category.parent_id) : null;
  return parent ? `/${parent.slug}/${category.slug}/` : `/${category.slug}/`;
}

// ——— Yazma ———

export async function createCategory(data: CategoryInput, order: number) {
  const ref = await addDoc(categoriesCol, {
    ...data,
    contentCount: 0,
    order,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
}

export async function updateCategory(id: string, data: CategoryInput) {
  await updateDoc(doc(categoriesCol, id), {
    ...data,
    updatedAt: serverTimestamp(),
  });
}

// Ana kategoriyi alt kategorileriyle birlikte siler
export async function deleteCategory(id: string) {
  const batch = writeBatch(db);
  const children = await getDocs(query(categoriesCol, where("parent_id", "==", id)));
  children.forEach((d) => batch.delete(d.ref));
  batch.delete(doc(categoriesCol, id));
  await batch.commit();
}

// ——— Tek seferlik taşıma: dailyword → quote ———
// Kategorilerdeki ve yazılardaki eski post_type değerini değiştirir. Tekrar çalıştırılabilir.
export async function migrateDailywordToQuote(dryRun: boolean) {
  const [cats, posts] = await Promise.all([
    getDocs(query(categoriesCol, where("post_type", "==", "quote"))),
    getDocs(query(collection(db, "posts"), where("post_type", "==", "quote"))),
  ]);

  const result = {
    categories: cats.docs.map((d) => String(d.data().title ?? d.id)),
    posts: posts.size,
  };

  if (!dryRun && (cats.size > 0 || posts.size > 0)) {
    const batch = writeBatch(db);
    cats.forEach((d) => batch.update(d.ref, { post_type: "quote", updatedAt: serverTimestamp() }));
    posts.forEach((d) => batch.update(d.ref, { post_type: "quote", updatedAt: serverTimestamp() }));
    await batch.commit();
  }
  return result;
}