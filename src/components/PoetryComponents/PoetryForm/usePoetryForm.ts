// src/components/PoetryComponents/PoetryForm/usePoetryForm.ts
"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { subscribeCategories } from "@/services/category.service";
import {
  createPost, deletePost, isPostSlugTaken, newPostId, updatePost, type PostInput,
} from "@/services/post.service";
import { createDefinition, updateDefinition } from "@/services/definitions.service";
import { deleteImage, uploadImage, validateImage } from "@/services/storage.service";
import { emptyImage, type ImageValue } from "@/components/ui/image-upload";
import { META_DESC } from "@/components/content/SeoCard";
import { usePostsList } from "@/components/content/PostsList";
import type { ComboboxOption } from "@/components/ui/combobox";
import {
  EXCERPT_LIMIT, countImagesWithoutAlt, countWords, fileExt, htmlToText, makeExcerpt,
  slugify, toOptions, useDefinitionDocs, useDefinitionOptions,
} from "@/lib/content-utils";
import { meterOptions } from "@/config/definitions.config";
import type { Category } from "@/types/category";
import type { Post, PostStatus } from "@/types/post";

// Sayfa adresleri — klasör yapın farklıysa sadece burayı değiştir
export const POETRY_ROUTES = {
  list: "/icerik-yonetimi/siir/tum-siirler",
  create: "/icerik-yonetimi/siir/siir-ekle",
  detail: (id: string) => `/icerik-yonetimi/siir/${id}`,
  edit: (id: string) => `/icerik-yonetimi/siir/${id}/duzenle`,
};

export const METER_OPTIONS: ComboboxOption[] = Object.entries(meterOptions).map(([value, o]) => ({
  value,
  label: o.label,
}));

// ——— Şiir metni: tanımda düz metin (satır sonları), yazıda HTML ———

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Boş satırla ayrılan kıtalar <p>, dizeler <br>
export function poemTextToHtml(text: string) {
  return text
    .trim()
    .split(/\n\s*\n/)
    .map((stanza) => `<p>${stanza.split("\n").map((l) => escapeHtml(l.trim())).join("<br>")}</p>`)
    .join("");
}

export function poemHtmlToText(html: string) {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>\s*/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// ——— Form ———

export type PoetryFormValues = {
  poemId: string | null;    // Bağlı şiir tanımı
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  seoTitle: string;
  metaDescription: string;
  authorId: string | null;  // Şair (tanımlı)
  newPoetName: string;      // Şair tanımlı değilse adı; kaydedince yazar tanımı açılır
  formId: string | null;    // Nazım şekli
  meter: string | null;
  periodIds: string[];
  categoryId: string | null;
  tagIds: string[];
  themeIds: string[];
  socialPostIds: string[];
  isFeatured: boolean;
};

export type PoetryFormErrors = Partial<Record<keyof PoetryFormValues | "coverAlt", string>>;

const emptyValues: PoetryFormValues = {
  poemId: null, title: "", slug: "", excerpt: "", content: "", seoTitle: "", metaDescription: "",
  authorId: null, newPoetName: "", formId: null, meter: null, periodIds: [],
  categoryId: null, tagIds: [], themeIds: [], socialPostIds: [], isFeatured: false,
};

function valuesFromPost(post: Post): PoetryFormValues {
  const autoMeta = makeExcerpt(post.excerpt ?? "", META_DESC.max);
  return {
    poemId: post.poemId ?? null,
    title: post.title ?? "",
    slug: post.slug ?? "",
    excerpt: post.excerpt ?? "",
    content: post.content ?? "",
    seoTitle: post.seo?.title && post.seo.title !== post.title ? post.seo.title : "",
    metaDescription: post.seo?.description && post.seo.description !== autoMeta ? post.seo.description : "",
    authorId: post.authorId ?? null,
    newPoetName: "",
    formId: post.formId ?? null,
    meter: post.meter ?? null,
    periodIds: post.periodIds ?? [],
    categoryId: post.categoryId ?? null,
    tagIds: post.tagIds ?? [],
    themeIds: post.themeIds ?? [],
    socialPostIds: post.socialPostIds ?? [],
    isFeatured: post.isFeatured ?? false,
  };
}

const asList = (v: unknown) => (Array.isArray(v) ? (v as string[]) : []);

export function usePoetryForm({ post }: { post?: Post } = {}) {
  const router = useRouter();
  const mode: "create" | "edit" = post ? "edit" : "create";

  const [postId] = useState(() => post?.id ?? newPostId());
  const [values, setValues] = useState<PoetryFormValues>(() => (post ? valuesFromPost(post) : emptyValues));
  const [contentText, setContentText] = useState(() => (post ? htmlToText(post.content ?? "") : ""));
  const [cover, setCover] = useState<ImageValue>(() =>
    post?.coverURL
      ? { file: null, url: post.coverURL, path: post.coverPath ?? null, alt: post.coverAlt ?? "" }
      : emptyImage,
  );
  const [slugManual, setSlugManual] = useState(mode === "edit");
  const [errors, setErrors] = useState<PoetryFormErrors>({});
  const [saving, setSaving] = useState<PostStatus | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [submitError, setSubmitError] = useState("");

  // ——— Seçim listeleri ———
  const [categories, setCategories] = useState<Category[]>([]);
  useEffect(() => subscribeCategories(setCategories, () => {}), []);

  const authorDocs = useDefinitionDocs("authors");
  const poemDocs = useDefinitionDocs("poems");
  const genreDocs = useDefinitionDocs("genres");
  const periodOptions = useDefinitionOptions("periods", "name");
  const tagOptions = useDefinitionOptions("tags", "name");
  const themeOptions = useDefinitionOptions("themes", "name");
  const socialOptions = useDefinitionOptions("socialPosts", "title");

  const authorNames = useMemo(() => new Map(authorDocs.map((a) => [a.id, String(a.fullName ?? "")])), [authorDocs]);
  const poetOptions = useMemo(() => toOptions(authorDocs, "fullName"), [authorDocs]);

  // Aynı adlı şiirler karışmasın diye şairin adı da yazılır
  const poemOptions = useMemo<ComboboxOption[]>(
    () =>
      poemDocs
        .map((p) => {
          const poet = authorNames.get(String(p.authorId ?? ""));
          return { value: p.id, label: `${String(p.title || "(adsız)")}${poet ? ` — ${poet}` : ""}` };
        })
        .sort((a, b) => a.label.localeCompare(b.label, "tr")),
    [poemDocs, authorNames],
  );

  // Sadece şiirde kullanılabilen türler (gazel, koşma, sone…)
  const formOptions = useMemo(
    () => toOptions(genreDocs.filter((g) => g.scope === "poem" || g.scope === "both"), "name"),
    [genreDocs],
  );

  const categoryOptions = useMemo<ComboboxOption[]>(
    () =>
      categories
        .filter((c) => c.post_type === "poetry")
        .map((c) => {
          const parent = c.parent_id ? categories.find((p) => p.id === c.parent_id) : null;
          return { value: c.id, label: parent ? `${parent.title} › ${c.title}` : c.title };
        }),
    [categories],
  );

  const selectedPoem = poemDocs.find((p) => p.id === values.poemId) ?? null;

  // Tanımda dolu olan alanlar kilitli; boş olanlar elle seçilir ve tanıma yazılır
  const fromPoem = {
    authorId: !!selectedPoem?.authorId,
    formId: !!selectedPoem?.formId,
    meter: !!selectedPoem?.meter,
    periodIds: asList(selectedPoem?.periodIds).length > 0,
    text: !!String(selectedPoem?.text ?? "").trim(),
  };

  // ——— Bir şiire tek sayfa ———
  const { posts: poetryPosts } = usePostsList("poetry");
  const existingPoemPost = useMemo(
    () =>
      values.poemId
        ? poetryPosts.find((p) => p.poemId === values.poemId && p.id !== postId) ?? null
        : null,
    [poetryPosts, values.poemId, postId],
  );

  // Yayındaki bir şiir sayfasının bağlı olduğu şiir değiştirilemez (adresi değişirdi)
  const poemLocked = mode === "edit" && post?.status === "published" && !!post?.poemId;

  const wordCount = countWords(contentText);
  const readingTime = Math.max(1, Math.round(wordCount / 200));
  const autoExcerpt = makeExcerpt(contentText);

  // ——— Alan güncelleme ———
  const clearError = (key: keyof PoetryFormErrors) =>
    setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));

  const setField = <K extends keyof PoetryFormValues>(key: K, value: PoetryFormValues[K]) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    clearError(key);
  };

  const setTitle = (title: string) => {
    setValues((prev) => ({
      ...prev,
      title,
      // Tanımlı şiirde slug tanımdan gelir
      slug: prev.poemId || slugManual ? prev.slug : slugify(title),
    }));
    clearError("title");
    clearError("slug");
  };

  const setSlug = (slug: string) => {
    if (values.poemId) return;
    setSlugManual(true);
    setField("slug", slugify(slug));
  };

  // Tanımlı şiir seçilince bilgiler tanımdan dolar
  const selectPoem = (poemId: string | null) => {
    const poem = poemDocs.find((p) => p.id === poemId);
    if (!poem) {
      setValues((prev) => ({ ...prev, poemId: null }));
      setSlugManual(false);
      clearError("poemId");
      return;
    }
    const text = String(poem.text ?? "").trim();
    const html = text ? poemTextToHtml(text) : null;
    setValues((prev) => ({
      ...prev,
      poemId: poem.id,
      title: String(poem.title ?? prev.title),
      slug: String(poem.slug ?? ""),
      authorId: (poem.authorId as string) || prev.authorId,
      newPoetName: "",
      formId: (poem.formId as string) || prev.formId,
      meter: (poem.meter as string) || prev.meter,
      periodIds: asList(poem.periodIds).length ? asList(poem.periodIds) : prev.periodIds,
      themeIds: prev.themeIds.length ? prev.themeIds : asList(poem.themeIds),
      tagIds: prev.tagIds.length ? prev.tagIds : asList(poem.tagIds),
      content: html ?? prev.content,
    }));
    if (html) setContentText(text);
    ["poemId", "title", "slug", "authorId", "content"].forEach((k) => clearError(k as keyof PoetryFormErrors));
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

  const uploadContentImage = async (file: File) => {
    const msg = validateImage(file);
    if (msg) throw new Error(msg);
    const { url } = await uploadImage(file, `posts/${postId}/content/${Date.now()}.${fileExt(file)}`);
    return url;
  };

  // ——— Doğrulama ———
  const validate = (status: PostStatus) => {
    const e: PoetryFormErrors = {};
    if (!values.title.trim()) e.title = "Şiir başlığı zorunludur";
    if (!values.slug.trim()) e.slug = "Slug zorunludur";
    if (values.excerpt.length > EXCERPT_LIMIT) e.excerpt = `Özet en fazla ${EXCERPT_LIMIT} karakter olabilir`;

    if (values.poemId) {
      if (existingPoemPost) e.poemId = "Bu şiirin sayfası zaten var";
      else if (selectedPoem && !selectedPoem.slug) e.poemId = "Seçilen şiirin slug'ı yok; önce şiir tanımını tamamlayın";
    } else {
      // Tanımsız şiir: aynı slug'la tanımlı bir şiir varsa onu seçmek gerekir
      const twin = poemDocs.find((p) => p.slug === values.slug);
      if (twin) e.poemId = `"${twin.title}" tanımlı; listeden seçin`;
      const name = values.newPoetName.trim();
      if (!values.authorId && name) {
        const known = authorDocs.find((a) => a.slug === slugify(name));
        if (known) e.authorId = `${known.fullName} tanımlı; listeden seçin`;
      }
    }

    if (status !== "draft") {
      if (!values.categoryId) e.categoryId = "Kategori seçin";
      if (!contentText.trim()) {
        e.content = "Şiir metni gerekli";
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
    const slug = values.poemId ? String(selectedPoem?.slug ?? values.slug) : values.slug;

    try {
      setSaving(status);
      setSubmitError("");

      if (await isPostSlugTaken(slug, post?.id, "poetry")) {
        const msg = values.poemId ? "Bu şiirin sayfası zaten var" : "Bu slug başka bir şiirde kullanılıyor";
        setErrors((prev) => ({ ...prev, [values.poemId ? "poemId" : "slug"]: msg }));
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

      const title = values.title.trim();
      const poemText = poemHtmlToText(values.content);

      // 1) Şair tanımlı değilse yazar tanımı açılır
      let authorId = values.authorId;
      const newPoet = values.newPoetName.trim();
      if (!authorId && newPoet && !(values.poemId && fromPoem.authorId)) {
        authorId = await createDefinition("authors", {
          fullName: newPoet,
          slug: slugify(newPoet),
          status: "published",
          penNames: [], occupations: ["şair"], shortBio: "", photoURL: null, photoAlt: null, photoCredit: null,
          birthDate: null, deathDate: null, birthPlaceId: null, deathPlaceId: null,
          nationalityIds: [], literaryTraditionIds: [], periodIds: [], genreIds: [], themeIds: [], tagIds: [],
          awards: [], externalLinks: [], isFeatured: false,
        });
        setValues((prev) => ({ ...prev, authorId, newPoetName: "" })); // Tekrar denemede ikinci kez açılmasın
      }

      // 2) Şiir tanımı: seçiliyse boş alanları tamamlanır, değilse arka planda açılır
      let poemId = values.poemId;
      if (poemId && selectedPoem) {
        const patch: Record<string, unknown> = {};
        if (!fromPoem.authorId && authorId) patch.authorId = authorId;
        if (!fromPoem.formId && values.formId) patch.formId = values.formId;
        if (!fromPoem.meter && values.meter) patch.meter = values.meter;
        if (!fromPoem.periodIds && values.periodIds.length) patch.periodIds = values.periodIds;
        if (!fromPoem.text && poemText) patch.text = poemText;
        if (Object.keys(patch).length) await updateDefinition("poems", poemId, patch);
      } else if (!poemId) {
        poemId = await createDefinition("poems", {
          title,
          slug,
          authorId: authorId ?? null,
          workId: null,
          text: poemText,
          formId: values.formId,
          meter: values.meter,
          meterDetail: null,
          rhymeScheme: null,
          stanzaCount: null,
          writtenDate: null,
          periodIds: values.periodIds,
          themeIds: values.themeIds,
          tagIds: values.tagIds,
          note: null,
          status: "published",
        });
        setValues((prev) => ({ ...prev, poemId })); // Tekrar denemede ikinci tanım açılmasın
      }

      const excerpt = values.excerpt.trim() || autoExcerpt;

      const data: PostInput = {
        post_type: "poetry",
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
        poemId,
        authorId,
        formId: values.formId,
        meter: values.meter,
        periodIds: values.periodIds,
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

      // Kaydettikten sonra şiirin detay sayfasına git
      router.push(POETRY_ROUTES.detail(postId));
    } catch (err) {
      if (uploadedPath) await deleteImage(uploadedPath).catch(() => {});
      const msg = err instanceof Error ? err.message : "Şiir kaydedilemedi";
      setSubmitError(
        /permission/i.test(msg)
          ? "Yetki hatası: yeni şair ya da şiir tanımı açma izniniz yok. Yöneticiden tanımı eklemesini isteyin."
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
      setSubmitError("");
      await deletePost(post);
      router.push(POETRY_ROUTES.list);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Şiir silinemedi");
      setDeleting(false);
    }
  };

  return {
    mode,
    post,
    postId,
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
    selectedPoem,
    fromPoem,
    existingPoemPost,
    poemLocked,
    options: {
      poems: poemOptions,
      poets: poetOptions,
      forms: formOptions,
      meters: METER_OPTIONS,
      periods: periodOptions,
      categories: categoryOptions,
      tags: tagOptions,
      themes: themeOptions,
      social: socialOptions,
    },
    setField,
    setTitle,
    setSlug,
    selectPoem,
    setContent,
    setCover: updateCover,
    uploadContentImage,
    submit,
    remove,
    cancel: () => router.push(post ? POETRY_ROUTES.detail(post.id) : POETRY_ROUTES.list),
  };
}

export type PoetryForm = ReturnType<typeof usePoetryForm>;