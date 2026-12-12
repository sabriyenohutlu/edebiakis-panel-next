// src/components/BiographyComponents/useBiographyForm.ts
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
import type { PostRoutes } from "@/components/content/PostsTable";
import type { ComboboxOption } from "@/components/ui/combobox";
import {
  EXCERPT_LIMIT, countImagesWithoutAlt, countWords, fileExt, htmlToText, makeExcerpt,
  toOptions, useDefinitionDocs, useDefinitionOptions,
} from "@/lib/content-utils";
import type { Category } from "@/types/category";
import type { Post, PostStatus } from "@/types/post";

// Sayfa adresleri — klasör yapın farklıysa sadece burayı değiştir
export const BIOGRAPHY_ROUTES: PostRoutes = {
  list: "/icerik-yonetimi/biyografi/tum-biyografiler",
  create: "/icerik-yonetimi/biyografi/biyografi-ekle",
  detail: (id) => `/icerik-yonetimi/biyografi/${id}`,
  edit: (id) => `/icerik-yonetimi/biyografi/${id}/duzenle`,
};

export type BiographyValues = {
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  seoTitle: string;
  metaDescription: string;
  authorId: string | null; // Biyografisi yazılan kişi
  categoryId: string | null;
  tagIds: string[];
  themeIds: string[];
  socialPostIds: string[];
  isFeatured: boolean;
};

// Yazar tanımında boş olan alanlar: formda doldurulur, kaydedince yazar tanımına yazılır
export type AuthorFill = {
  birthYear: string;
  birthPlaceId: string | null;
  deathYear: string;
  deathPlaceId: string | null;
  nationalityIds: string[];
  periodIds: string[];
  literaryTraditionIds: string[];
  useCoverAsPhoto: boolean;
};

const emptyFill: AuthorFill = {
  birthYear: "", birthPlaceId: null, deathYear: "", deathPlaceId: null,
  nationalityIds: [], periodIds: [], literaryTraditionIds: [], useCoverAsPhoto: false,
};

type Errors = Partial<Record<keyof BiographyValues | "coverAlt" | "birthYear" | "deathYear", string>>;

const emptyValues: BiographyValues = {
  title: "", slug: "", excerpt: "", content: "", seoTitle: "", metaDescription: "",
  authorId: null, categoryId: null, tagIds: [], themeIds: [], socialPostIds: [], isFeatured: false,
};

function valuesFromPost(post: Post): BiographyValues {
  const autoMeta = makeExcerpt(post.excerpt ?? "", META_DESC.max);
  return {
    title: post.title ?? "",
    slug: post.slug ?? "",
    excerpt: post.excerpt ?? "",
    content: post.content ?? "",
    seoTitle: post.seo?.title && post.seo.title !== post.title ? post.seo.title : "",
    metaDescription: post.seo?.description && post.seo.description !== autoMeta ? post.seo.description : "",
    authorId: post.authorId ?? null,
    categoryId: post.categoryId ?? null,
    tagIds: post.tagIds ?? [],
    themeIds: post.themeIds ?? [],
    socialPostIds: post.socialPostIds ?? [],
    isFeatured: post.isFeatured ?? false,
  };
}

const asList = (v: unknown) => (Array.isArray(v) ? (v as string[]) : []);
const YEAR_RE = /^-?\d{1,4}$/; // MÖ için eksi yıl

export function useBiographyForm({ post }: { post?: Post } = {}) {
  const router = useRouter();
  const mode: "create" | "edit" = post ? "edit" : "create";

  const [postId] = useState(() => post?.id ?? newPostId());
  const [values, setValues] = useState<BiographyValues>(() => (post ? valuesFromPost(post) : emptyValues));
  const [fill, setFillState] = useState<AuthorFill>(emptyFill);
  const [contentText, setContentText] = useState(() => (post ? htmlToText(post.content ?? "") : ""));
  const [cover, setCover] = useState<ImageValue>(() =>
    post?.coverURL
      ? { file: null, url: post.coverURL, path: post.coverPath ?? null, alt: post.coverAlt ?? "" }
      : emptyImage,
  );
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState<PostStatus | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [submitError, setSubmitError] = useState("");

  // ——— Seçim listeleri ———
  const [categories, setCategories] = useState<Category[]>([]);
  useEffect(() => subscribeCategories(setCategories, () => {}), []);

  const authorDocs = useDefinitionDocs("authors");
  const authorOptions = useMemo(() => toOptions(authorDocs, "fullName"), [authorDocs]);
  const placeOptions = useDefinitionOptions("geographies", "name");
  const nationalityOptions = useDefinitionOptions("nationalities", "name");
  const periodOptions = useDefinitionOptions("periods", "name");
  const traditionOptions = useDefinitionOptions("literaryTraditions", "name");
  const themeOptions = useDefinitionOptions("themes", "name");
  const tagOptions = useDefinitionOptions("tags", "name");
  const socialOptions = useDefinitionOptions("socialPosts", "title");

  const categoryOptions = useMemo<ComboboxOption[]>(
    () =>
      categories
        .filter((c) => c.post_type === "biography")
        .map((c) => {
          const parent = c.parent_id ? categories.find((p) => p.id === c.parent_id) : null;
          return { value: c.id, label: parent ? `${parent.title} › ${c.title}` : c.title };
        }),
    [categories],
  );

  const selectedAuthor = authorDocs.find((a) => a.id === values.authorId) ?? null;

  // Yazar tanımında dolu olan alanlar (doluysa formda salt okunur)
  const authorHas = useMemo(
    () => ({
      birthDate: !!(selectedAuthor?.birthDate as { year?: number } | null)?.year,
      birthPlaceId: !!selectedAuthor?.birthPlaceId,
      deathDate: !!(selectedAuthor?.deathDate as { year?: number } | null)?.year,
      deathPlaceId: !!selectedAuthor?.deathPlaceId,
      nationalityIds: asList(selectedAuthor?.nationalityIds).length > 0,
      periodIds: asList(selectedAuthor?.periodIds).length > 0,
      literaryTraditionIds: asList(selectedAuthor?.literaryTraditionIds).length > 0,
      photoURL: !!selectedAuthor?.photoURL,
    }),
    [selectedAuthor],
  );

  // Bir yazara tek biyografi
  const { posts: allBiographies } = usePostsList("biography");
  const otherBiographies = useMemo(
    () => (values.authorId ? allBiographies.filter((p) => p.authorId === values.authorId && p.id !== postId) : []),
    [allBiographies, values.authorId, postId],
  );

  const wordCount = countWords(contentText);
  const readingTime = Math.max(1, Math.round(wordCount / 200));
  const autoExcerpt = makeExcerpt(contentText);

  // ——— Alan güncelleme ———
  const clearError = (key: keyof Errors) =>
    setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));

  const setField = <K extends keyof BiographyValues>(key: K, value: BiographyValues[K]) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    clearError(key);
  };

  const setFill = <K extends keyof AuthorFill>(key: K, value: AuthorFill[K]) => {
    setFillState((prev) => ({ ...prev, [key]: value }));
    if (key === "birthYear" || key === "deathYear") clearError(key);
  };

  const setTitle = (title: string) => {
    setValues((prev) => ({ ...prev, title }));
    clearError("title");
  };

  // Slug elle değiştirilmez; formdaki kutu salt okunur
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const setSlug = (_slug: string) => {};

  // Kişi seçilince slug yazar tanımından gelir; doldurulacak alanlar sıfırlanır
  const setSubject = (authorId: string | null) => {
    const author = authorDocs.find((a) => a.id === authorId);
    setValues((prev) => ({ ...prev, authorId, slug: (author?.slug as string) ?? "" }));
    setFillState(emptyFill);
    clearError("authorId");
    clearError("slug");
  };

  const setContent = (html: string, text: string) => {
    setValues((prev) => ({ ...prev, content: html }));
    setContentText(text);
    clearError("content");
  };

  const updateCover = (value: ImageValue) => {
    setCover(value);
    clearError("coverAlt");
  };

  const applyAuthorPhoto = () => {
    if (!selectedAuthor?.photoURL) return;
    updateCover({
      file: null,
      url: selectedAuthor.photoURL as string,
      path: null,
      alt: (selectedAuthor.photoAlt as string) || `${selectedAuthor.fullName} portresi`,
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
    const e: Errors = {};
    if (!values.title.trim()) e.title = "Başlık zorunludur";
    if (values.excerpt.length > EXCERPT_LIMIT) e.excerpt = `Özet en fazla ${EXCERPT_LIMIT} karakter olabilir`;

    // Slug yazardan geldiği için kişi taslakta da zorunlu; bir yazara tek biyografi
    if (!values.authorId) e.authorId = "Biyografisi yazılan kişiyi seçin; adres yazardan oluşur";
    else if (selectedAuthor && !selectedAuthor.slug) e.authorId = "Seçilen yazarın slug'ı yok; önce yazar tanımını tamamlayın";
    else if (otherBiographies.length > 0) e.authorId = "Bu yazarın biyografisi zaten var";

    // Tanıma yazılacak yıllar
    if (fill.birthYear && !YEAR_RE.test(fill.birthYear)) e.birthYear = "Yıl sayı olmalı (MÖ için eksi)";
    if (fill.deathYear && !YEAR_RE.test(fill.deathYear)) e.deathYear = "Yıl sayı olmalı (MÖ için eksi)";
    const birth = authorHas.birthDate
      ? (selectedAuthor?.birthDate as { year: number }).year
      : fill.birthYear ? Number(fill.birthYear) : null;
    const death = authorHas.deathDate
      ? (selectedAuthor?.deathDate as { year: number }).year
      : fill.deathYear ? Number(fill.deathYear) : null;
    if (!e.deathYear && birth !== null && death !== null && death < birth) e.deathYear = "Ölüm yılı doğumdan önce olamaz";

    if (status !== "draft") {
      if (!values.categoryId) e.categoryId = "Kategori seçin";
      if (!contentText.trim()) {
        e.content = "Biyografi içeriği gerekli";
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
    const slug = String(selectedAuthor?.slug ?? values.slug);

    try {
      setSaving(status);
      setSubmitError("");

      if (await isPostSlugTaken(slug, post?.id, "biography")) {
        setErrors((prev) => ({ ...prev, authorId: "Bu yazarın biyografisi zaten var" }));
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

      // Yazar tanımında boş olan alanlar tanıma yazılır (biyografiye değil)
      if (selectedAuthor) {
        const patch: Record<string, unknown> = {};
        if (!authorHas.birthDate && fill.birthYear) patch.birthDate = { year: Number(fill.birthYear) };
        if (!authorHas.birthPlaceId && fill.birthPlaceId) patch.birthPlaceId = fill.birthPlaceId;
        if (!authorHas.deathDate && fill.deathYear) patch.deathDate = { year: Number(fill.deathYear) };
        if (!authorHas.deathPlaceId && fill.deathPlaceId) patch.deathPlaceId = fill.deathPlaceId;
        if (!authorHas.nationalityIds && fill.nationalityIds.length) patch.nationalityIds = fill.nationalityIds;
        if (!authorHas.periodIds && fill.periodIds.length) patch.periodIds = fill.periodIds;
        if (!authorHas.literaryTraditionIds && fill.literaryTraditionIds.length)
          patch.literaryTraditionIds = fill.literaryTraditionIds;
        if (!authorHas.photoURL && fill.useCoverAsPhoto && coverURL) {
          patch.photoURL = coverURL;
          patch.photoAlt = cover.alt.trim() || null;
        }
        if (Object.keys(patch).length > 0) {
          await updateDefinition("authors", selectedAuthor.id, patch);
          setFillState(emptyFill); // Tekrar denemede yeniden yazılmasın
        }
      }

      const title = values.title.trim();
      const excerpt = values.excerpt.trim() || autoExcerpt;

      const data: PostInput = {
        post_type: "biography",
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
        authorId: values.authorId,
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

      router.push(BIOGRAPHY_ROUTES.detail(postId));
    } catch (err) {
      if (uploadedPath) await deleteImage(uploadedPath).catch(() => {});
      const msg = err instanceof Error ? err.message : "Biyografi kaydedilemedi";
      setSubmitError(
        /permission/i.test(msg)
          ? "Yetki hatası: yazar tanımını güncelleme izniniz yok. Boş alanları yöneticiye bildirin ya da boş bırakın."
          : msg,
      );
    } finally {
      setSaving(null);
      setUploadProgress(null);
    }
  };

  const remove = async () => {
    if (!post) return;
    try {
      setDeleting(true);
      await deletePost(post);
      router.push(BIOGRAPHY_ROUTES.list);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Biyografi silinemedi");
      setDeleting(false);
    }
  };

  return {
    mode,
    post,
    postId,
    values,
    fill,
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
    selectedAuthor,
    authorHas,
    otherBiographies,
    options: {
      authors: authorOptions,
      places: placeOptions,
      nationalities: nationalityOptions,
      periods: periodOptions,
      traditions: traditionOptions,
      themes: themeOptions,
      categories: categoryOptions,
      tags: tagOptions,
      social: socialOptions,
    },
    setField,
    setFill,
    setTitle,
    setSlug,
    setSubject,
    setContent,
    setCover: updateCover,
    applyAuthorPhoto,
    uploadContentImage,
    submit,
    remove,
    cancel: () => router.push(post ? BIOGRAPHY_ROUTES.detail(post.id) : BIOGRAPHY_ROUTES.list),
  };
}

export type BiographyForm = ReturnType<typeof useBiographyForm>;