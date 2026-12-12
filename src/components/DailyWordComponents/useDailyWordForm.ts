// src/components/DailyWordComponents/useDailyWordForm.ts
"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { subscribeCategories } from "@/services/category.service";
import {
  createPost, deletePost, isDisplayDateTaken, newPostId, updatePost, type PostInput,
} from "@/services/post.service";
import type { ComboboxOption } from "@/components/ui/combobox";
import type { PostRoutes } from "@/components/content/PostsTable";
import { makeExcerpt, toOptions, useDefinitionDocs, useDefinitionOptions } from "@/lib/content-utils";
import type { Category } from "@/types/category";
import type { Post, PostStatus } from "@/types/post";

// Sayfa adresleri — klasör yapın farklıysa sadece burayı değiştir
export const DAILY_WORD_ROUTES: PostRoutes = {
  list: "/icerik-yonetimi/gunluk-soz/tum-sozler",
  create: "/icerik-yonetimi/gunluk-soz/soz-ekle",
  detail: (id) => `/icerik-yonetimi/gunluk-soz/${id}`,
  edit: (id) => `/icerik-yonetimi/gunluk-soz/${id}/duzenle`,
};

export const QUOTE_LIMIT = 500;

const today = () => new Date().toLocaleDateString("sv-SE"); // "YYYY-MM-DD" (yerel gün)

// Yayında ama gösterim günü ileride olan alıntı "Planlandı" sayılır
export function quoteStatus(post: Pick<Post, "status" | "displayDate">) {
  if (post.status === "published" && post.displayDate && post.displayDate > today()) {
    return { key: "scheduled", label: "Planlandı" } as const;
  }
  return null;
}

export type DailyWordValues = {
  text: string;
  authorId: string | null;
  workId: string | null;
  translator: string;
  displayDate: string; // "YYYY-MM-DD" veya ""
  categoryId: string | null;
  tagIds: string[];
  themeIds: string[];
  socialPostIds: string[];
  isFeatured: boolean;
};

type Errors = Partial<Record<keyof DailyWordValues, string>>;

const emptyValues: DailyWordValues = {
  text: "", authorId: null, workId: null, translator: "", displayDate: "",
  categoryId: null, tagIds: [], themeIds: [], socialPostIds: [], isFeatured: false,
};

const valuesFromPost = (post: Post): DailyWordValues => ({
  text: post.content ?? "",
  authorId: post.authorId ?? null,
  workId: post.workId ?? null,
  translator: post.translator ?? "",
  displayDate: post.displayDate ?? "",
  categoryId: post.categoryId ?? null,
  tagIds: post.tagIds ?? [],
  themeIds: post.themeIds ?? [],
  socialPostIds: post.socialPostIds ?? [],
  isFeatured: post.isFeatured ?? false,
});

const asList = (v: unknown) => (Array.isArray(v) ? (v as string[]) : []);

export function useDailyWordForm({ post }: { post?: Post } = {}) {
  const router = useRouter();
  const mode: "create" | "edit" = post ? "edit" : "create";

  const [postId] = useState(() => post?.id ?? newPostId());
  const [values, setValues] = useState<DailyWordValues>(() => (post ? valuesFromPost(post) : emptyValues));
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState<PostStatus | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  // ——— Seçim listeleri ———
  const [categories, setCategories] = useState<Category[]>([]);
  useEffect(() => subscribeCategories(setCategories, () => {}), []);

  const authorDocs = useDefinitionDocs("authors");
  const workDocs = useDefinitionDocs("works");
  const authorOptions = useMemo(() => toOptions(authorDocs, "fullName"), [authorDocs]);
  const tagOptions = useDefinitionOptions("tags", "name");
  const themeOptions = useDefinitionOptions("themes", "name");
  const socialOptions = useDefinitionOptions("socialPosts", "title");

  // Yazar seçiliyse önce onun eserleri; yazar boşsa tüm eserler (eser seçilince yazar dolar)
  const workOptions = useMemo(
    () =>
      toOptions(
        values.authorId ? workDocs.filter((w) => asList(w.authorIds).includes(values.authorId!)) : workDocs,
        "title",
      ),
    [workDocs, values.authorId],
  );

  const categoryOptions = useMemo<ComboboxOption[]>(
    () =>
      categories
        .filter((c) => c.post_type === "quote")
        .map((c) => {
          const parent = c.parent_id ? categories.find((p) => p.id === c.parent_id) : null;
          return { value: c.id, label: parent ? `${parent.title} › ${c.title}` : c.title };
        }),
    [categories],
  );

  // Tek alıntı kategorisi varsa kendiliğinden seçilir
  useEffect(() => {
    if (!values.categoryId && categoryOptions.length === 1) {
      setValues((prev) => ({ ...prev, categoryId: categoryOptions[0].value }));
    }
  }, [categoryOptions, values.categoryId]);

  const selectedWork = workDocs.find((w) => w.id === values.workId) ?? null;
  const authorName = authorDocs.find((a) => a.id === values.authorId)?.fullName as string | undefined;
  const workTitle = selectedWork?.title as string | undefined;
  // Eserin tanımındaki çevirmenler öneri olarak
  const translatorSuggestions = asList(selectedWork?.translators);

  // ——— Alan güncelleme ———
  const clearError = (key: keyof DailyWordValues) =>
    setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));

  const setField = <K extends keyof DailyWordValues>(key: K, value: DailyWordValues[K]) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    clearError(key);
  };

  // Yazar değişince, yeni yazara ait olmayan eser seçimini temizle
  const setAuthor = (authorId: string | null) => {
    setValues((prev) => {
      const work = workDocs.find((w) => w.id === prev.workId);
      const keepWork = !authorId || !work || asList(work.authorIds).includes(authorId);
      return { ...prev, authorId, workId: keepWork ? prev.workId : null };
    });
    clearError("authorId");
  };

  // Eser seçilince yazar eserden dolar; tek çevirmen varsa o da önerilir
  const setWork = (workId: string | null) => {
    const work = workDocs.find((w) => w.id === workId);
    const authors = asList(work?.authorIds);
    const translators = asList(work?.translators);
    setValues((prev) => ({
      ...prev,
      workId,
      authorId: work && !authors.includes(prev.authorId ?? "") ? authors[0] ?? prev.authorId : prev.authorId,
      translator: prev.translator || (translators.length === 1 ? translators[0] : ""),
    }));
    clearError("workId");
    clearError("authorId");
  };

  // ——— Doğrulama ———
  const validate = (status: PostStatus) => {
    const e: Errors = {};
    if (!values.text.trim()) e.text = "Alıntı metni zorunludur";
    else if (values.text.length > QUOTE_LIMIT) e.text = `Alıntı en fazla ${QUOTE_LIMIT} karakter olabilir`;
    if (!values.authorId) e.authorId = "Yazarı seçin";
    if (status !== "draft" && !values.categoryId) e.categoryId = "Kategori seçin";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  // ——— Kaydetme ———
  const submit = async (status: PostStatus) => {
    if (!validate(status)) {
      setSubmitError("Lütfen işaretli alanları kontrol edin.");
      return;
    }

    try {
      setSaving(status);
      setSubmitError("");

      if (values.displayDate && status !== "draft" && (await isDisplayDateTaken(values.displayDate, post?.id))) {
        setErrors((prev) => ({ ...prev, displayDate: "Bu güne başka bir alıntı atanmış" }));
        setSubmitError("Lütfen işaretli alanları kontrol edin.");
        return;
      }

      const text = values.text.trim();
      const short = makeExcerpt(text, 80);

      const data: PostInput = {
        post_type: "quote",
        title: short,
        slug: post?.slug ?? `alinti-${postId.toLowerCase()}`,
        excerpt: text,
        content: text, // Alıntı düz metin olarak tutulur
        coverURL: null,
        coverPath: null,
        coverAlt: null,
        seo: {
          title: authorName ? `${short} — ${authorName}` : short,
          description: makeExcerpt(text, 155),
        },
        authorId: values.authorId,
        workId: values.workId,
        translator: values.translator.trim() || null,
        displayDate: values.displayDate || null,
        categoryId: values.categoryId,
        tagIds: values.tagIds,
        themeIds: values.themeIds,
        socialPostIds: values.socialPostIds,
        status,
        isFeatured: values.isFeatured,
        readingTime: null,
      };

      if (post) await updatePost(post, data);
      else await createPost(postId, data);

      router.push(DAILY_WORD_ROUTES.detail(postId));
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Alıntı kaydedilemedi");
    } finally {
      setSaving(null);
    }
  };

  const remove = async () => {
    if (!post) return;
    try {
      setDeleting(true);
      await deletePost(post);
      router.push(DAILY_WORD_ROUTES.list);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Alıntı silinemedi");
      setDeleting(false);
    }
  };

  return {
    mode,
    post,
    postId,
    values,
    errors,
    saving,
    deleting,
    busy: saving !== null || deleting,
    submitError,
    authorName,
    workTitle,
    translatorSuggestions,
    options: {
      authors: authorOptions,
      works: workOptions,
      categories: categoryOptions,
      tags: tagOptions,
      themes: themeOptions,
      social: socialOptions,
    },
    setField,
    setAuthor,
    setWork,
    submit,
    remove,
    cancel: () => router.push(post ? DAILY_WORD_ROUTES.detail(post.id) : DAILY_WORD_ROUTES.list),
  };
}

export type DailyWordForm = ReturnType<typeof useDailyWordForm>;