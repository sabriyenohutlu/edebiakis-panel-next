// src/components/ReviewComponents/ReviewForm/useReviewForm.ts
"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { subscribeCategories } from "@/services/category.service";
import {
  createPost, deletePost, isPostSlugTaken, newPostId, updatePost, type PostInput,
} from "@/services/post.service";
import { updateDefinition } from "@/services/definitions.service";
import { deleteImage, uploadImage, validateImage } from "@/services/storage.service";
import { emptyImage, type ImageValue } from "@/components/ui/image-upload";
import { META_DESC } from "@/components/content/SeoCard";
import { usePostsList } from "@/components/content/PostsList";
import type { ComboboxOption } from "@/components/ui/combobox";
import {
  EXCERPT_LIMIT, countImagesWithoutAlt, countWords, fileExt, htmlToText, makeExcerpt,
  resolveTraditionIds, slugify, toOptions, useDefinitionDocs, useDefinitionOptions,
} from "@/lib/content-utils";
import type { Category } from "@/types/category";
import type { Post, PostStatus, RecommendationItem, RecommendationListFormat } from "@/types/post";
import type { BookPostConfig } from "../bookPostConfig";

export const RATING_MAX = 10;

export const LIST_FORMAT_OPTIONS: ComboboxOption[] = [
  { value: "ranked", label: "Sıralı liste" },
  { value: "reading_order", label: "Okuma sırası" },
  { value: "starter_guide", label: "Başlangıç rehberi" },
  { value: "thematic", label: "Tematik seçki" },
];

// Sitede numaralı gösterilen biçimler (Tematik seçki numarasız)
export const NUMBERED_FORMATS: RecommendationListFormat[] = ["ranked", "reading_order", "starter_guide"];

export type ReviewFormValues = {
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  seoTitle: string;
  metaDescription: string;
  workId: string | null;            // Yalnızca incelemede
  authorId: string | null;          // Eski öneri kayıtları için tutuluyor; formda kullanılmıyor
  periodIds: string[];              // İnceleme: eserde yoksa seçilir, esere yazılır · Öneri: listenin dönemi
  literaryTraditionIds: string[];   // İnceleme: esere yazılır · Öneri: listenin geleneği
  rating: number | null;            // Yalnızca incelemede
  items: RecommendationItem[];      // Yalnızca öneride
  listFormat: RecommendationListFormat | null;
  categoryId: string | null;
  tagIds: string[];
  themeIds: string[];
  socialPostIds: string[];
  isFeatured: boolean;
  genreIds: string[];    
};

export type ReviewFormErrors = Partial<Record<keyof ReviewFormValues | "coverAlt", string>>;

const emptyValues: ReviewFormValues = {
  title: "", slug: "", excerpt: "", content: "", seoTitle: "", metaDescription: "",
   workId: null, authorId: null, genreIds: [], periodIds: [], literaryTraditionIds: [], rating: null,
  items: [], listFormat: null,
  categoryId: null, tagIds: [], themeIds: [], socialPostIds: [], isFeatured: false,
};

function valuesFromPost(post: Post): ReviewFormValues {
  const autoMeta = makeExcerpt(post.excerpt ?? "", META_DESC.max);
  const isRec = post.book_kind === "recommendation";
  return {
    title: post.title ?? "",
    slug: post.slug ?? "",
    excerpt: post.excerpt ?? "",
    content: post.content ?? "",
    seoTitle: post.seo?.title && post.seo.title !== post.title ? post.seo.title : "",
    metaDescription: post.seo?.description && post.seo.description !== autoMeta ? post.seo.description : "",
    workId: isRec ? null : post.workId ?? null,
    authorId: post.authorId ?? null,
    periodIds: isRec ? (post.periodIds ?? []) : [],
    literaryTraditionIds: isRec ? (post.literaryTraditionIds ?? []) : [],
    rating: isRec ? null : post.rating ?? null,
    // Eski öneriler tek kitaplıydı (workId); listeye çevrilir
    items: isRec
      ? (post.items ?? (post.workId ? [{ type: "work" as const, id: post.workId, note: "" }] : []))
      : [],
    listFormat: post.listFormat ?? null,
    categoryId: post.categoryId ?? null,
    tagIds: post.tagIds ?? [],
    themeIds: post.themeIds ?? [],
    socialPostIds: post.socialPostIds ?? [],
    isFeatured: post.isFeatured ?? false,
        genreIds: []
  };
}

const nameMap = (docs: { id: string; [k: string]: unknown }[], field: string) =>
  new Map(docs.map((d) => [d.id, String(d[field] ?? "")]));

const unique = (list: string[]) => [...new Set(list)];

// Hepsinde ortak olanlar; listede bilgisi boş bir öğe varsa ortak değer yoktur
const intersect = (lists: string[][]) =>
  lists.length === 0 ? [] : lists.reduce((acc, l) => acc.filter((x) => l.includes(x)));

const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

export function useReviewForm({ post, config }: { post?: Post; config: BookPostConfig }) {
  const router = useRouter();
  const mode: "create" | "edit" = post ? "edit" : "create";
  const isReview = config.kind === "review";
  const singularLower = config.singular.toLocaleLowerCase("tr");

  const [postId] = useState(() => post?.id ?? newPostId());
  const [values, setValues] = useState<ReviewFormValues>(() => (post ? valuesFromPost(post) : emptyValues));
  const [contentText, setContentText] = useState(() => (post ? htmlToText(post.content ?? "") : ""));
  const [cover, setCover] = useState<ImageValue>(() =>
    post?.coverURL
      ? { file: null, url: post.coverURL, path: post.coverPath ?? null, alt: post.coverAlt ?? "" }
      : emptyImage,
  );
  // İncelemede slug eserden gelir; öneride başlıktan üretilir
  const [slugManual, setSlugManual] = useState(mode === "edit" || isReview);
  // Öneride dönem/gelenek elle değiştirildiyse otomatik öneri üzerine yazmaz
  const [touched, setTouched] = useState({ periodIds: mode === "edit", literaryTraditionIds: mode === "edit" });
  const [errors, setErrors] = useState<ReviewFormErrors>({});
  const [saving, setSaving] = useState<PostStatus | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [submitError, setSubmitError] = useState("");

  // ——— Seçim listeleri ———
  const [categories, setCategories] = useState<Category[]>([]);
  useEffect(() => subscribeCategories(setCategories, () => {}), []);

  const workDocs = useDefinitionDocs("works");
  const poemDocs = useDefinitionDocs("poems");
  const authorDocs = useDefinitionDocs("authors");
  const genreDocs = useDefinitionDocs("genres");
  const periodDocs = useDefinitionDocs("periods");
  const traditionDocs = useDefinitionDocs("literaryTraditions");

  const names = useMemo(
    () => ({
      authors: nameMap(authorDocs, "fullName"),
      genres: nameMap(genreDocs, "name"),
      periods: nameMap(periodDocs, "name"),
      traditions: nameMap(traditionDocs, "name"),
    }),
    [authorDocs, genreDocs, periodDocs, traditionDocs],
  );

  const workOptions = useMemo(() => toOptions(workDocs, "title"), [workDocs]);
  // Aynı adlı şiirler karışmasın diye şairin adı da yazılır
  const poemOptions = useMemo<ComboboxOption[]>(
    () =>
      poemDocs
        .map((p) => {
          const poet = names.authors.get(String(p.authorId ?? ""));
          return { value: p.id, label: `${String(p.title || "(adsız)")}${poet ? ` — ${poet}` : ""}` };
        })
        .sort((a, b) => a.label.localeCompare(b.label, "tr")),
    [poemDocs, names.authors],
  );
  const authorOptions = useMemo(() => toOptions(authorDocs, "fullName"), [authorDocs]);
  const periodOptions = useMemo(() => toOptions(periodDocs, "name"), [periodDocs]);
  const traditionOptions = useMemo(() => toOptions(traditionDocs, "name"), [traditionDocs]);
    // Eser formundaki gibi: yalnızca eser ve her ikisi kapsamlı türler
  const genreOptions = useMemo(
    () => toOptions(genreDocs.filter((g) => g.scope === "work" || g.scope === "both"), "name"),
    [genreDocs],
  );
  const tagOptions = useDefinitionOptions("tags", "name");
  const themeOptions = useDefinitionOptions("themes", "name");
  const socialOptions = useDefinitionOptions("socialPosts", "title");

  const categoryOptions = useMemo<ComboboxOption[]>(
    () =>
      categories
        .filter((c) => c.post_type === "book")
        .map((c) => {
          const parent = c.parent_id ? categories.find((p) => p.id === c.parent_id) : null;
          return { value: c.id, label: parent ? `${parent.title} › ${c.title}` : c.title };
        }),
    [categories],
  );

  const selectedWork = workDocs.find((w) => w.id === values.workId) ?? null;

  // ——— İnceleme: eserden gelen bilgiler (salt okunur) ———
  const inherited = useMemo(
    () => ({
      authorIds: (selectedWork?.authorIds ?? []) as string[],
      genreIds: (selectedWork?.genreIds ?? []) as string[],
      periodIds: (selectedWork?.periodIds ?? []) as string[],
      traditionIds: resolveTraditionIds(selectedWork, authorDocs),
    }),
    [selectedWork, authorDocs],
  );

  // ——— İnceleme kayıtları: tek inceleme kuralı ve öneride "İncelemesi var" rozeti ———
  const { posts: bookPosts } = usePostsList("book");
  const existingReview = useMemo(
    () =>
      isReview && values.workId
        ? bookPosts.find(
            (p) => (p.book_kind ?? "review") === "review" && p.workId === values.workId && p.id !== postId,
          ) ?? null
        : null,
    [isReview, values.workId, bookPosts, postId],
  );
  const reviewByWork = useMemo(
    () =>
      new Map(
        bookPosts
          .filter((p) => (p.book_kind ?? "review") === "review" && p.workId)
          .map((p) => [p.workId as string, p]),
      ),
    [bookPosts],
  );

  // ——— Öneri: listedeki öğelerin bilgileri ———
  const resolvedItems = useMemo(
    () =>
      values.items.map((it) => {
        const doc =
          (it.type === "work" ? workDocs.find((w) => w.id === it.id) : poemDocs.find((p) => p.id === it.id)) ?? null;
        const authorIds =
          it.type === "work"
            ? ((doc?.authorIds as string[] | undefined) ?? [])
            : doc?.authorId
              ? [String(doc.authorId)]
              : [];
        const traditionIds =
          it.type === "work"
            ? resolveTraditionIds(doc, authorDocs)
            : unique(
                authorIds.flatMap(
                  (a) => (authorDocs.find((x) => x.id === a)?.literaryTraditionIds as string[] | undefined) ?? [],
                ),
              );
        return {
          ...it,
          missing: !doc,
          title: String(doc?.title ?? "(silinmiş kayıt)"),
          coverURL: (doc?.coverURL as string | undefined) ?? null,
          authorIds,
          periodIds: (doc?.periodIds as string[] | undefined) ?? [],
          traditionIds,
          review: it.type === "work" ? reviewByWork.get(it.id) ?? null : null,
        };
      }),
    [values.items, workDocs, poemDocs, authorDocs, reviewByWork],
  );

  const itemAuthorIds = useMemo(() => unique(resolvedItems.flatMap((i) => i.authorIds)), [resolvedItems]);

  const suggestion = useMemo(
    () => ({
      periodIds: intersect(resolvedItems.map((i) => i.periodIds)),
      traditionIds: intersect(resolvedItems.map((i) => i.traditionIds)),
    }),
    [resolvedItems],
  );

  // Dönem/gelenek elle değiştirilmediyse ortak değerle dolar
  useEffect(() => {
    if (isReview) return;
    setValues((prev) => {
      const periodIds = touched.periodIds ? prev.periodIds : suggestion.periodIds;
      const literaryTraditionIds = touched.literaryTraditionIds ? prev.literaryTraditionIds : suggestion.traditionIds;
      if (sameList(periodIds, prev.periodIds) && sameList(literaryTraditionIds, prev.literaryTraditionIds)) return prev;
      return { ...prev, periodIds, literaryTraditionIds };
    });
  }, [isReview, suggestion, touched]);

  // Yayındaki bir incelemenin eseri değiştirilemez (adresi değişirdi)
  const workLocked = isReview && mode === "edit" && post?.status === "published";

  const wordCount = countWords(contentText);
  const readingTime = Math.max(1, Math.round(wordCount / 200));
  const autoExcerpt = makeExcerpt(contentText);

  // ——— Alan güncelleme ———
  const clearError = (key: keyof ReviewFormErrors) =>
    setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));

  const setField = <K extends keyof ReviewFormValues>(key: K, value: ReviewFormValues[K]) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    if (key === "periodIds" || key === "literaryTraditionIds") setTouched((t) => ({ ...t, [key]: true }));
    clearError(key);
  };

  const setTitle = (title: string) => {
    setValues((prev) => ({ ...prev, title, slug: slugManual ? prev.slug : slugify(title) }));
    clearError("title");
    if (!isReview) clearError("slug");
  };

  const setSlug = (slug: string) => {
    if (isReview) return;
    setSlugManual(true);
    setField("slug", slugify(slug));
  };

  // Yalnızca incelemede
  const setWork = (workId: string | null) => {
    const work = workDocs.find((w) => w.id === workId);
    setValues((prev) => ({
      ...prev,
      workId,
      slug: (work?.slug as string) ?? "",
      authorId: (work?.authorIds?.[0] as string) ?? null,
      periodIds: [],
      literaryTraditionIds: [],
      themeIds: prev.themeIds.length ? prev.themeIds : ((work?.themeIds as string[]) ?? []),
            genreIds: []
    }));
    clearError("workId");
    clearError("slug");
  };

  // ——— Öneri listesi ———
  const addItem = (type: RecommendationItem["type"], id: string | null) => {
    if (!id) return;
    setValues((prev) =>
      prev.items.some((i) => i.type === type && i.id === id)
        ? prev
        : { ...prev, items: [...prev.items, { type, id, note: "" }] },
    );
    clearError("items");
  };

  const removeItem = (index: number) =>
    setValues((prev) => ({ ...prev, items: prev.items.filter((_, i) => i !== index) }));

  const moveItem = (from: number, to: number) =>
    setValues((prev) => {
      if (from === to || to < 0 || to >= prev.items.length) return prev;
      const items = [...prev.items];
      const [moved] = items.splice(from, 1);
      items.splice(to, 0, moved);
      return { ...prev, items };
    });

  const setItemNote = (index: number, note: string) =>
    setValues((prev) => ({ ...prev, items: prev.items.map((it, i) => (i === index ? { ...it, note } : it)) }));

  const setContent = (html: string, text: string) => {
    setValues((prev) => ({ ...prev, content: html }));
    setContentText(text);
    clearError("content");
  };

  const updateCover = (value: ImageValue) => {
    setCover(value);
    clearError("coverAlt");
  };

  const applyWorkCover = () => {
    if (!selectedWork?.coverURL) return;
    updateCover({
      file: null,
      url: selectedWork.coverURL,
      path: null,
      alt: (selectedWork.coverAlt as string) || `${selectedWork.title} kitap kapağı`,
    });
  };

  const uploadContentImage = async (file: File) => {
    const msg = validateImage(file);
    if (msg) throw new Error(msg);
    const { url } = await uploadImage(file, `posts/${postId}/content/${Date.now()}.${fileExt(file)}`);
    return url;
  };

  // ——— Doğrulama ———
  const validate = (status: PostStatus) => {
    const e: ReviewFormErrors = {};
    if (!values.title.trim()) e.title = "Başlık zorunludur";
    if (values.excerpt.length > EXCERPT_LIMIT) e.excerpt = `Özet en fazla ${EXCERPT_LIMIT} karakter olabilir`;

    if (isReview) {
      // Slug eserden geldiği için eser taslakta da zorunlu
      if (!values.workId) e.workId = "İncelenen eseri seçin; adres eserden oluşur";
      else if (selectedWork && !selectedWork.slug) e.workId = "Seçilen eserin slug'ı yok; önce eser tanımını tamamlayın";
      else if (existingReview) e.workId = "Bu esere ait bir inceleme zaten var";
    } else {
      if (!values.slug.trim()) e.slug = "Slug zorunludur";
      const missing = resolvedItems.filter((i) => i.missing).length;
      if (missing > 0) e.items = `${missing} öğe tanımlardan silinmiş; listeden çıkarın`;
    }

    if (status !== "draft") {
      if (isReview && !values.workId) e.workId = e.workId ?? "Kitap seçin";
      if (!isReview && values.items.length === 0) e.items = e.items ?? "En az bir kitap ekleyin";
      if (!values.categoryId) e.categoryId = "Kategori seçin";
      if (!contentText.trim()) {
                e.content = isReview ? "İnceleme içeriği gerekli" : "Öneri içeriği gerekli";
      } else {
        const missing = countImagesWithoutAlt(values.content);
        if (missing > 0) e.content = `${missing} görselin alt metni eksik. Görsele tıklayıp "Alt" butonuyla ekleyin.`;
      }
      if ((cover.file || cover.url) && !cover.alt.trim()) e.coverAlt = "Kapak görseli için alt metin girin";
    }

    setErrors(e);
    return Object.keys(e).length === 0;
  };

  // ——— Kaydetme ———
  const submit = async (status: PostStatus) => {
    if (!validate(status)) {
      setSubmitError("Lütfen işaretli alanları kontrol edin.");
      return;
    }

    let uploadedPath: string | null = null;
    const slug = isReview ? String(selectedWork?.slug ?? values.slug) : values.slug;

    try {
      setSaving(status);
      setSubmitError("");

      if (await isPostSlugTaken(slug, post?.id, "book", config.kind)) {
        const msg = isReview ? "Bu esere ait bir inceleme zaten var" : "Bu slug başka bir öneri listesinde kullanılıyor";
        setErrors((prev) => ({ ...prev, [isReview ? "workId" : "slug"]: msg }));
        setSubmitError("Lütfen işaretli alanları kontrol edin.");
        return;
      }

      let coverURL = cover.url;
      let coverPath = cover.path;
      if (cover.file) {
        setUploadProgress(0);
        const res = await uploadImage(cover.file, `posts/${postId}/cover-${Date.now()}.${fileExt(cover.file)}`, setUploadProgress);
        uploadedPath = res.path;
        coverURL = res.url;
        coverPath = res.path;
      }
      
      // İncelemede eksik dönem/gelenek bilgisi incelemeye değil eser kaydına yazılır
      if (isReview && selectedWork) {
        const patch: Record<string, string[]> = {};
                if (inherited.genreIds.length === 0 && values.genreIds.length > 0) patch.genreIds = values.genreIds;
        if (inherited.periodIds.length === 0 && values.periodIds.length > 0) patch.periodIds = values.periodIds;
        if (inherited.traditionIds.length === 0 && values.literaryTraditionIds.length > 0)
          patch.literaryTraditionIds = values.literaryTraditionIds;
        if (Object.keys(patch).length > 0) await updateDefinition("works", selectedWork.id, patch);
      }

      const title = values.title.trim();
      const excerpt = values.excerpt.trim() || autoExcerpt;

      const data: PostInput = {
        post_type: "book",
        book_kind: config.kind,
        title,
        slug,
        excerpt,
        content: values.content,
        coverURL,
        coverPath,
        coverAlt: coverURL ? cover.alt.trim() || null : null,
        seo: {
          title: values.seoTitle.trim() || title,
          description: values.metaDescription.trim() || makeExcerpt(excerpt, META_DESC.max),
        },
        ...(isReview
          ? {
              // İncelemede yazar(lar) eserden gelir; dönem ve gelenek eserde tutulur
              workId: values.workId,
              authorId: inherited.authorIds[0] ?? null,
              authorIds: inherited.authorIds,
              rating: values.rating,
            }
          : {
              // Öneride yazarlar listedeki kitaplardan gelir
              workId: null,
              authorId: itemAuthorIds[0] ?? null,
              authorIds: itemAuthorIds,
              items: values.items.map((i) => ({ ...i, note: i.note.trim() })),
              workIds: values.items.filter((i) => i.type === "work").map((i) => i.id),
              poemIds: values.items.filter((i) => i.type === "poem").map((i) => i.id),
              listFormat: values.listFormat,
              periodIds: values.periodIds,
              literaryTraditionIds: values.literaryTraditionIds,
              rating: null,
            }),
        categoryId: values.categoryId,
        tagIds: values.tagIds,
        themeIds: values.themeIds,
        socialPostIds: values.socialPostIds,
        status,
        isFeatured: values.isFeatured,
        readingTime: wordCount > 0 ? readingTime : null,
      };

      if (post) {
        await updatePost(post, data);
        if (post.coverPath && post.coverPath !== coverPath) await deleteImage(post.coverPath).catch(() => {});
      } else {
        await createPost(postId, data);
      }

      router.push(config.routes.list);
    } catch (err) {
      if (uploadedPath) await deleteImage(uploadedPath).catch(() => {});
      setSubmitError(err instanceof Error ? err.message : `${config.singular} kaydedilemedi`);
    } finally {
      setSaving(null);
      setUploadProgress(null);
    }
  };

  const remove = async () => {
    if (!post) return;
    try {
      setDeleting(true);
      setSubmitError("");
      await deletePost(post);
      router.push(config.routes.list);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : `${config.singular} silinemedi`);
      setDeleting(false);
    }
  };

  return {
    config,
    mode,
    post,
    isReview,
    values,
    errors,
    cover,
    saving,
    deleting,
    busy: saving !== null || deleting,
    uploadProgress,
    submitError,
    wordCount,
    readingTime,
    autoExcerpt,
    selectedWork,
    inherited,
    existingReview,
    workLocked,
    names,
    singularLower,
    // Öneri
    resolvedItems,
    itemAuthorIds,
    suggestion,
          genres: genreOptions,
    touched,
     options: {
      works: workOptions,
      poems: poemOptions,
      authors: authorOptions,
      genres: genreOptions,
      periods: periodOptions,
      traditions: traditionOptions,
      categories: categoryOptions,
      tags: tagOptions,
      themes: themeOptions,
      social: socialOptions,
      listFormats: LIST_FORMAT_OPTIONS,
    },
    setField,
    setTitle,
    setSlug,
    setWork,
    addItem,
    removeItem,
    moveItem,
    setItemNote,
    setContent,
    setCover: updateCover,
    applyWorkCover,
    uploadContentImage,
    submit,
    remove,
    cancel: () => router.push(config.routes.list),
  };
}

export type ReviewForm = ReturnType<typeof useReviewForm>;