// src/config/definitions.fields.ts
import type { DefinitionDoc } from "@/services/definitions.service";
import { cleanShareUrl, detectPlatform, guessFormat, youtubeThumbnail } from "@/lib/social-links";
import {
  awardTargetOptions,
  genreScopeOptions,
  geographyKindOptions,
  meterOptions,
  periodKindOptions,
  socialContentTypeOptions,
  socialFormatOptions,
  tagGroupOptions,
  tagGroups,
  traditionScopeOptions,
  type DefinitionKey,
  type TagGroup,
} from "./definitions.config";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type FormValues = Record<string, any>;

export type FieldKind =
  | "text" | "textarea" | "number"
  | "select"        // Tek seçim (options)
  | "multiselect"   // Çoklu seçim (options)
  | "ref"           // Başka koleksiyondan tek kayıt
  | "refs"          // Başka koleksiyondan çoklu kayıt
  | "list"          // Serbest metin listesi (mahlaslar, hashtag'ler…)
  | "date"          // LiteraryDate (gün/ay opsiyonel)
  | "datetime"      // Firestore Timestamp
  | "image"         // Görsel URL'i + önizleme
  | "links"         // [{ label, url }]
  | "coordinates"   // { lat, lng }
  | "boolean"
  | "color"
    | "awards"  
    | "day"            // "YYYY-MM-DD" (saatsiz tarih)
  | "linkedEntities"; // [{ type, id }] — sosyal medya: yazar, eser, şiir, site yazısı

type Options = Record<string, { label: string; color: string }>;

export interface RefFilterContext {
  id?: string;        // Düzenlenen kaydın ID'si
  values: FormValues; // Formun anlık değerleri
}

export interface DefinitionField {
  key: string;
  label: string;
  kind: FieldKind;
  section: string;
  required?: boolean;
  hint?: string;
  placeholder?: string;
  options?: Options;
  ref?: DefinitionKey;
  refFilter?: (doc: DefinitionDoc, ctx: RefFilterContext) => boolean;
  suggestions?: string[];
  rows?: number;
  nullable?: boolean;  // Boş bırakılırsa "" yerine null kaydedilir
  mono?: boolean;
  uppercase?: boolean;
  maxLength?: number;
  defaultValue?: unknown;
   reverseLabel?: string;
}

export interface DefinitionFormConfig {
  sections: string[];
  fields: DefinitionField[];
  slugFrom?: string;    // Slug hangi alandan üretilsin (yoksa slug alanı gösterilmez)
  statuses?: string[];  // Varsayılan: ["draft", "published"]
   slugPrefix?: string | null;
  validate?: (values: FormValues) => Record<string, string>;
    beforeSave?: (data: FormValues) => FormValues; // Kaydetmeden hemen önce veriyi tamamlar (türetilmiş alanlar)
}

// ——— Yardımcı filtreler ———
const awardFor = (target: "work" | "author") => (doc: DefinitionDoc) =>
  doc.givenTo === target || doc.givenTo === "both";
const notSelf = (doc: DefinitionDoc, ctx: RefFilterContext) => doc.id !== ctx.id;
const topLevelNotSelf = (doc: DefinitionDoc, ctx: RefFilterContext) =>
  !doc.parentId && doc.id !== ctx.id;
const genreFor = (scope: "work" | "poem") => (doc: DefinitionDoc) =>
  doc.scope === scope || doc.scope === "both";

// ——— Ek seçenekler ———

export const languageOptions: Options = {
  tr: { label: "Türkçe", color: "gray" },
  en: { label: "İngilizce", color: "gray" },
  fr: { label: "Fransızca", color: "gray" },
  de: { label: "Almanca", color: "gray" },
  ru: { label: "Rusça", color: "gray" },
  ar: { label: "Arapça", color: "gray" },
  fa: { label: "Farsça", color: "gray" },
  other: { label: "Diğer", color: "gray" },
};
// Sosyal medya "İlgili Kayıtlar" türleri. "post": sitedeki yazılar (posts koleksiyonu)
export const linkTypeOptions: Options = {
  author: { label: "Yazar", color: "gray" },
  work:   { label: "Eser",  color: "gray" },
  poem:   { label: "Şiir",  color: "gray" },
  post:   { label: "Yazı",  color: "gray" },
};

export const linkTypeKey: Partial<Record<string, DefinitionKey>> = {
  author: "yazar",
  work: "eser",
  poem: "siir",
};

// Yazı seçeneklerinde başa eklenen tür adı
export function postKindLabel(post: DefinitionDoc): string {
  switch (post.post_type) {
    case "blog":      return "Edebiyat Yazısı";
    case "book":      return post.book_kind === "recommendation" ? "Kitap Önerisi" : "Kitap İncelemesi";
    case "poetry":    return "Şiir";
    case "biography": return "Biyografi";
    case "story":     return "Hikâye";
    default:          return "Yazı";
  }
}

// ——— Formlar ———

export const definitionForms: Record<DefinitionKey, DefinitionFormConfig> = {
   yazar: {
    slugFrom: "fullName",
    slugPrefix: "/yazar/",
    sections: ["Kimlik", "Yaşam", "Sınıflandırma", "Biyografi", "Diğer"],
    fields: [
      { key: "fullName", label: "Ad Soyad", kind: "text", section: "Kimlik", required: true, placeholder: "Mehmet Âkif Ersoy" },
      { key: "penNames", label: "Mahlas / Takma Ad", kind: "list", section: "Kimlik", hint: "Yazıp Enter'a basın" },
      { key: "occupations", label: "Meslekler", kind: "list", ref: "yazar", section: "Kimlik",
        hint: "Yaşamdaki roller (diplomat, gazeteci). Edebî tür Türler alanından gelir",
        suggestions: ["şair", "romancı", "hikâyeci", "denemeci", "oyun yazarı", "gazeteci", "çevirmen", "eleştirmen", "akademisyen"] },
      { key: "photoURL", label: "Fotoğraf", kind: "image", section: "Kimlik", hint: "Bağlantı ya da yükleme" },
      { key: "photoAlt", label: "Fotoğraf Alt Metni", kind: "text", section: "Kimlik", nullable: true,
        placeholder: "Franz Kafka'nın 1923'te çekilmiş portresi" },
      { key: "photoCredit", label: "Fotoğraf Kaynağı / Lisans", kind: "text", section: "Kimlik", nullable: true,
        placeholder: "Wikimedia Commons, kamu malı",
        hint: "Wikimedia görsellerinde kaynak gösterilmeli" },

      { key: "birthDate", label: "Doğum Tarihi", kind: "date", section: "Yaşam",
        hint: "Sadece yıl da girilebilir. MÖ için eksi yıl (Sappho: -630)" },
      { key: "birthPlaceId", label: "Doğum Yeri", kind: "ref", ref: "cografya", section: "Yaşam" },
      { key: "deathDate", label: "Ölüm Tarihi", kind: "date", section: "Yaşam" },
      { key: "deathPlaceId", label: "Ölüm Yeri", kind: "ref", ref: "cografya", section: "Yaşam" },

      { key: "nationalityIds", label: "Milliyet", kind: "refs", ref: "milliyet", section: "Sınıflandırma",
        hint: "Birden fazla seçilebilir (Nabokov: Rus + Amerikan)" },
      { key: "literaryTraditionIds", label: "Edebiyat Geleneği", kind: "refs", ref: "gelenek", section: "Sınıflandırma",
        hint: "Birden fazla seçilebilir (Kafka: Çek + Alman Edebiyatı)" },
      { key: "periodIds", label: "Dönem / Akım", kind: "refs", ref: "donem", section: "Sınıflandırma" },
      { key: "genreIds", label: "Eser Verdiği Türler", kind: "refs", ref: "tur", section: "Sınıflandırma" },
      { key: "themeIds", label: "Temalar", kind: "refs", ref: "tema", section: "Sınıflandırma" },
      { key: "awards", label: "Ödüller", kind: "awards", ref: "odul", refFilter: awardFor("author"), section: "Sınıflandırma",
        hint: "Kişiye verilen ödüller (Nobel). Eser ödülleri buraya girilmez, eserlerden otomatik gelir" },
      { key: "tagIds", label: "Etiketler", kind: "refs", ref: "etiket", section: "Sınıflandırma" },

      { key: "shortBio", label: "Kısa Biyografi", kind: "textarea", section: "Biyografi", rows: 3,
        hint: "1–2 cümle. Kartlarda ve meta açıklamada kullanılır. Uzun metin biyografi yazısından gelir" },

      { key: "externalLinks", label: "Bağlantılar", kind: "links", section: "Diğer",
        suggestions: ["Vikipedi", "Wikidata", "Resmi site", "Diğer"],
        hint: "Wikidata, sitede yapısal veri için en değerlisi" },
      { key: "isFeatured", label: "Öne Çıkar", kind: "boolean", section: "Diğer", placeholder: "Ana sayfada öne çıkan yazarlarda göster" },
    ],
  },

  eser: {
    slugFrom: "title",
    slugPrefix: null, // Eser tanımı kendi başına sayfa açmaz; inceleme adresi buradan üretilir
    sections: ["Temel Bilgiler", "Okunan Baskı", "Sınıflandırma", "İçerik"],
    fields: [
      { key: "title", label: "Eser Adı", kind: "text", section: "Temel Bilgiler", required: true },
      { key: "originalTitle", label: "Özgün Adı", kind: "text", section: "Temel Bilgiler", nullable: true, hint: "Çeviri eserlerde" },
      { key: "authorIds", label: "Yazar", kind: "refs", ref: "yazar", section: "Temel Bilgiler", required: true },
      { key: "coverURL", label: "Kapak", kind: "image", section: "Temel Bilgiler", hint: "Bağlantı ya da yükleme" },
      { key: "coverAlt", label: "Kapak Alt Metni", kind: "text", section: "Temel Bilgiler", nullable: true,
        placeholder: "Dönüşüm romanının kapağı" },

      { key: "firstPublished", label: "İlk Yayın", kind: "date", section: "Okunan Baskı",
        hint: "Eserin ilk yayım tarihi (baskının değil). MÖ için eksi yıl" },
      { key: "language", label: "Dil", kind: "select", options: languageOptions, section: "Okunan Baskı", required: true, defaultValue: "tr" },
      { key: "originalLanguage", label: "Özgün Dil", kind: "select", options: languageOptions, section: "Okunan Baskı" },
      { key: "translators", label: "Çevirmenler", kind: "list", ref: "eser", section: "Okunan Baskı",
        hint: "Daha önce girilen çevirmenler önerilir; aynı kişi iki farklı yazımla girilmesin" },
      { key: "publisher", label: "Yayınevi", kind: "text", section: "Okunan Baskı", nullable: true },
      { key: "pageCount", label: "Sayfa Sayısı", kind: "number", section: "Okunan Baskı" },
      { key: "isbn", label: "ISBN", kind: "text", section: "Okunan Baskı", nullable: true, mono: true },

      { key: "genreIds", label: "Tür", kind: "refs", ref: "tur", refFilter: genreFor("work"), section: "Sınıflandırma" },
      { key: "periodIds", label: "Dönem / Akım", kind: "refs", ref: "donem", section: "Sınıflandırma" },
      { key: "literaryTraditionIds", label: "Edebiyat Geleneği", kind: "refs", ref: "gelenek", section: "Sınıflandırma",
        hint: "Boş bırakılırsa yazarınki kullanılır. Yalnızca farklıysa seçin" },
      { key: "themeIds", label: "Temalar", kind: "refs", ref: "tema", section: "Sınıflandırma" },
      { key: "settingIds", label: "Geçtiği Yerler", kind: "refs", ref: "cografya", section: "Sınıflandırma" },
      { key: "awards", label: "Ödüller", kind: "awards", ref: "odul", refFilter: awardFor("work"), section: "Sınıflandırma",
        hint: "Kitaba verilen ödüller (Pulitzer, Booker, Goncourt)" },
      { key: "tagIds", label: "Etiketler", kind: "refs", ref: "etiket", section: "Sınıflandırma" },

      { key: "summary", label: "Özet", kind: "textarea", section: "İçerik", rows: 3,
        hint: "1–2 cümle; kartlarda ve meta açıklamada kullanılır" },
      { key: "externalLinks", label: "Bağlantılar", kind: "links", section: "İçerik",
        suggestions: ["Vikipedi", "Wikidata", "Diğer"] },
      { key: "isFeatured", label: "Öne Çıkar", kind: "boolean", section: "İçerik", placeholder: "Öne çıkan eserlerde göster" },
    ],
  },

  siir: {
    slugFrom: "title",
    slugPrefix: "/siir/",
    sections: ["Temel Bilgiler", "Metin", "Biçim", "Sınıflandırma"],
    fields: [
      { key: "title", label: "Şiir Adı", kind: "text", section: "Temel Bilgiler", required: true },
      { key: "authorId", label: "Şair", kind: "ref", ref: "yazar", section: "Temel Bilgiler", required: true },
      { key: "workId", label: "Yer Aldığı Kitap", kind: "ref", ref: "eser", section: "Temel Bilgiler",
        hint: "Seçili şairin eserleri listelenir",
        refFilter: (doc, { values }) => !values.authorId || (doc.authorIds ?? []).includes(values.authorId) },
      { key: "writtenDate", label: "Yazılış Tarihi", kind: "date", section: "Temel Bilgiler" },

      { key: "text", label: "Şiir Metni", kind: "textarea", section: "Metin", rows: 16, nullable: true,
        hint: "İsteğe bağlı. Girilirse Şiir Ekle ekranına otomatik gelir. Satır ve kıta boşlukları korunur" },

      { key: "formId", label: "Nazım Şekli", kind: "ref", ref: "tur", refFilter: genreFor("poem"), section: "Biçim",
        placeholder: "Nazım şekli seçin" },
      { key: "meter", label: "Ölçü", kind: "select", options: meterOptions, section: "Biçim",
        placeholder: "Ölçü seçin", hint: "Emin değilseniz boş bırakın" },
      { key: "meterDetail", label: "Ölçü Detayı", kind: "text", section: "Biçim", nullable: true, placeholder: "7+7 veya fâilâtün fâilâtün fâilün" },
      { key: "rhymeScheme", label: "Kafiye Düzeni", kind: "text", section: "Biçim", nullable: true, mono: true, placeholder: "aaba" },
      { key: "stanzaCount", label: "Kıta Sayısı", kind: "number", section: "Biçim" },

      { key: "periodIds", label: "Dönem / Akım", kind: "refs", ref: "donem", section: "Sınıflandırma" },
      { key: "themeIds", label: "Temalar", kind: "refs", ref: "tema", section: "Sınıflandırma" },
      { key: "tagIds", label: "Etiketler", kind: "refs", ref: "etiket", section: "Sınıflandırma" },
      { key: "note", label: "İç Not (sitede görünmez)", kind: "textarea", section: "Sınıflandırma", rows: 3, nullable: true },
    ],
  },

  tur: {
    slugFrom: "name",
    sections: ["Temel Bilgiler"],
    fields: [
      { key: "name", label: "Tür Adı", kind: "text", section: "Temel Bilgiler", required: true, placeholder: "Roman, Gazel, Psikolojik Roman…" },
      { key: "parentId", label: "Üst Tür", kind: "ref", ref: "tur", refFilter: topLevelNotSelf, section: "Temel Bilgiler", hint: "Boşsa ana tür olur" },
      { key: "scope", label: "Kapsam", kind: "select", options: genreScopeOptions, section: "Temel Bilgiler", required: true, defaultValue: "both",
        hint: "Eser ve şiir formlarında nerede seçilebilir" },
      { key: "description", label: "Açıklama", kind: "textarea", section: "Temel Bilgiler", rows: 3 },
      { key: "characteristics", label: "Özellikler", kind: "list", section: "Temel Bilgiler", hint: "Türün belirgin özellikleri" },
    ],
  },

  tema: {
    slugFrom: "name",
    sections: ["Temel Bilgiler"],
    fields: [
      { key: "name", label: "Tema Adı", kind: "text", section: "Temel Bilgiler", required: true, placeholder: "Aşk, Ölüm, Gurbet…" },
      { key: "description", label: "Açıklama", kind: "textarea", section: "Temel Bilgiler", rows: 3 },
            { key: "relatedThemeIds", label: "İlişkili Temalar", kind: "refs", ref: "tema", section: "Temel Bilgiler",
        hint: "En yakın 2–4 tema. Bağ bir kez girilir, iki yönde görünür",
        reverseLabel: "Bu temayı ilişkili gösterenler",
        // Kendisi çıkmaz; bu temayı zaten listeleyenler de çıkmaz (bağ ters yönden tekrar girilmesin)
        refFilter: (doc, { id, values }) =>
          doc.id !== id &&
          (!(doc.relatedThemeIds ?? []).includes(id) || (values.relatedThemeIds ?? []).includes(doc.id)) },
    ],
  },

  donem: {
    slugFrom: "name",
    sections: ["Temel Bilgiler", "Kapsam"],
    fields: [
      { key: "name", label: "Ad", kind: "text", section: "Temel Bilgiler", required: true, placeholder: "Tanzimat, Servet-i Fünun, Garip Akımı…" },
      { key: "kind", label: "Tip", kind: "select", options: periodKindOptions, section: "Temel Bilgiler", required: true, defaultValue: "period" },
      { key: "parentId", label: "Üst Dönem", kind: "ref", ref: "donem", refFilter: topLevelNotSelf, section: "Temel Bilgiler", hint: "Örn. Tanzimat 1. Dönem → Tanzimat" },
      { key: "startYear", label: "Başlangıç Yılı", kind: "number", section: "Temel Bilgiler" },
      { key: "endYear", label: "Bitiş Yılı", kind: "number", section: "Temel Bilgiler" },

            { key: "literaryTraditionIds", label: "Edebiyat Geleneği", kind: "refs", ref: "gelenek", section: "Kapsam",
        hint: "Hangi edebiyatlara ait; boşsa evrensel (Romantizm, Realizm)" },
      { key: "description", label: "Açıklama", kind: "textarea", section: "Kapsam", rows: 4 },
      { key: "characteristics", label: "Özellikler", kind: "list", section: "Kapsam", hint: "Temel özellikleri tek tek ekleyin" },
    ],
    validate: (v): Record<string, string> =>
  v.startYear != null && v.endYear != null && v.endYear < v.startYear
    ? { endYear: "Bitiş yılı başlangıçtan önce olamaz" }
    : {},
  },
  gelenek: {
    slugFrom: "name",
    sections: ["Temel Bilgiler"],
    fields: [
      { key: "name", label: "Gelenek Adı", kind: "text", section: "Temel Bilgiler", required: true,
        placeholder: "Rus Edebiyatı, Latin Amerika Edebiyatı…" },
      { key: "scope", label: "Kapsam", kind: "select", options: traditionScopeOptions, section: "Temel Bilgiler",
        hint: "Bir ülkenin mi, bir bölgenin mi edebiyatı (isteğe bağlı)" },
      { key: "description", label: "Açıklama", kind: "textarea", section: "Temel Bilgiler", rows: 3, nullable: true },
    ],
  },
  cografya: {
    slugFrom: "name",
    sections: ["Temel Bilgiler"],
    fields: [
      { key: "name", label: "Ad", kind: "text", section: "Temel Bilgiler", required: true, placeholder: "Anadolu, İstanbul, Balkanlar…" },
      { key: "kind", label: "Tip", kind: "select", options: geographyKindOptions, section: "Temel Bilgiler", required: true, defaultValue: "country" },
      { key: "parentId", label: "Bağlı Olduğu Yer", kind: "ref", ref: "cografya", refFilter: notSelf, section: "Temel Bilgiler", hint: "İstanbul → Türkiye" },
      { key: "description", label: "Açıklama", kind: "textarea", section: "Temel Bilgiler", rows: 3 },
      { key: "coordinates", label: "Koordinatlar", kind: "coordinates", section: "Temel Bilgiler", hint: "İleride harita için, opsiyonel" },
    ],
  },

    milliyet: {
    slugFrom: "name",
    sections: ["Temel Bilgiler"],
    fields: [
      { key: "name", label: "Milliyet", kind: "text", section: "Temel Bilgiler", required: true, placeholder: "Türk, Rus, Fransız…" },
            { key: "countryId", label: "Ülke", kind: "ref", ref: "cografya", section: "Temel Bilgiler",
        refFilter: (doc) => doc.kind === "country",
        hint: "Tek bir ülkeye bağlı olmayan milliyetlerde boş bırakılabilir (Uygur, Tatar)" },
      { key: "countryCode", label: "Ülke Kodu", kind: "text", section: "Temel Bilgiler", nullable: true,
        mono: true, uppercase: true, maxLength: 2,
        placeholder: "TR", hint: "ISO 3166 iki harfli kod (isteğe bağlı; Uygur, Tatar gibi halklarda boş kalır)" },
    ],
    validate: (v): Record<string, string> =>
      v.countryCode && !/^[A-Z]{2}$/.test(String(v.countryCode).trim())
        ? { countryCode: "İki harfli kod girin (TR, RU) ya da boş bırakın" }
        : {},
  },
    odul: {
    slugFrom: "name",
    sections: ["Temel Bilgiler", "Ayrıntılar"],
    fields: [
      { key: "name", label: "Ödül Adı", kind: "text", section: "Temel Bilgiler", required: true,
        placeholder: "Pulitzer Ödülü, Nobel Edebiyat Ödülü…" },
      { key: "originalName", label: "Özgün Adı", kind: "text", section: "Temel Bilgiler", nullable: true,
        placeholder: "Pulitzer Prize" },
      { key: "givenTo", label: "Kime Verilir", kind: "select", options: awardTargetOptions, section: "Temel Bilgiler",
        required: true, defaultValue: "work",
        hint: "Kitaba mı kişiye mi verilir; Yazar ve Eser formlarındaki listeyi belirler" },
      { key: "categories", label: "Dallar", kind: "list", section: "Temel Bilgiler",
        hint: "İsteğe bağlı (Kurgu, Şiir, Drama). Girilirse formlarda dal listeden seçilir" },
      { key: "placeId", label: "Ülke / Bölge", kind: "ref", ref: "cografya", section: "Ayrıntılar",
        refFilter: (doc) => doc.kind === "country" || doc.kind === "region" || doc.kind === "continent" },
      { key: "description", label: "Açıklama", kind: "textarea", section: "Ayrıntılar", rows: 3, nullable: true },
      { key: "externalLinks", label: "Bağlantılar", kind: "links", section: "Ayrıntılar", hint: "Vikipedi, Wikidata" },
    ],
  },
  etiket: {
    slugFrom: "name",
    sections: ["Temel Bilgiler"],
    fields: [
      { key: "name", label: "Etiket", kind: "text", section: "Temel Bilgiler", required: true,
        placeholder: "Filmi Olan Kitaplar, Başlangıç İçin…",
        hint: "Yazar, eser, tür, tema, dönem, gelenek ve ödül adları etiket olmaz" },
      { key: "group", label: "Grup", kind: "select", options: tagGroupOptions, section: "Temel Bilgiler", required: true,
        hint: "Renk gruptan otomatik gelir" },
      { key: "usage", label: "Ne Zaman Kullanılır", kind: "textarea", section: "Temel Bilgiler", rows: 2, nullable: true,
        hint: "Editörler için kısa açıklama" },
    ],
    beforeSave: (d) => ({ ...d, color: tagGroups[d.group as TagGroup]?.hex ?? null }),
  },
  "sosyal-medya": {
    sections: ["Paylaşım", "Bağlantılar", "Ayrıntılar"],
    fields: [
      { key: "title", label: "İç Başlık", kind: "text", section: "Paylaşım", required: true,
        placeholder: "4 Kitap 4 Alıntı: Jack London",
        hint: "Paylaşımın teması. Seri adı başta, hep aynı yazımla" },
      { key: "shareURLs", label: "Paylaşım Bağlantıları", kind: "list", section: "Paylaşım", required: true,
        placeholder: "Bağlantıyı yapıştırıp Enter'a basın",
        hint: "Aynı içerik Reels + Shorts + TikTok olarak paylaşıldıysa hepsi. Platform bağlantıdan otomatik belirlenir" },
      { key: "format", label: "Format", kind: "select", options: socialFormatOptions, section: "Paylaşım",
        hint: "Boş bırakılırsa bağlantıdan tahmin edilir" },
      { key: "contentType", label: "İçerik Türü", kind: "select", options: socialContentTypeOptions, section: "Paylaşım" },
      { key: "publishedOn", label: "Yayın Tarihi", kind: "day", section: "Paylaşım",
        hint: "Paylaşımın platformda yayımlandığı gün" },
      { key: "coverURL", label: "Kapak Görseli", kind: "image", section: "Paylaşım",
        hint: "Sitedeki kart için. YouTube bağlantılarında boşsa otomatik alınır" },

      { key: "links", label: "İlgili Kayıtlar", kind: "linkedEntities", section: "Bağlantılar",
        hint: "Yazar, eser, şiir ya da site yazısı. Yazıya bağlanan paylaşım o yazının altında öne çıkar" },

      { key: "caption", label: "Paylaşım Açıklaması", kind: "textarea", section: "Ayrıntılar", rows: 4, nullable: true,
        hint: "Sosyal medyadaki metin (isteğe bağlı)" },
      { key: "hashtags", label: "Hashtag'ler", kind: "list", section: "Ayrıntılar",
        hint: "# olmadan yazabilirsiniz. Sitede gösterilmez" },
    ],
    validate: (v): Record<string, string> => {
      const bad = (v.shareURLs ?? []).filter((u: string) => !/^https?:\/\/\S+$/i.test(String(u).trim()));
      return bad.length ? { shareURLs: `Geçersiz bağlantı: ${bad.join(", ")}` } : {};
    },
        beforeSave: (d) => {
      // Takip ekleri temizlenir; temizlenince aynı olan bağlantılar tek kalır
      const urls: string[] = [
        ...new Set(((d.shareURLs ?? []) as string[]).map(cleanShareUrl).filter(Boolean)),
      ];

      // Seçim yapılmamış (boş) İlgili Kayıt satırları atılır; aynı kayıt iki kez seçildiyse biri kalır
      const seen = new Set<string>();
      const links = ((d.links ?? []) as { type?: string; id?: string }[]).filter((l) => {
        if (!l?.type || !l?.id) return false;
        const key = `${l.type}:${l.id}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      }) as { type: string; id: string }[];

      return {
        ...d,
        shareURLs: urls,
        links,
        platforms: [...new Set(urls.map(detectPlatform).filter(Boolean))],
        format: d.format ?? guessFormat(urls),
        coverURL: d.coverURL ?? youtubeThumbnail(urls),
        // Sorgu için düz anahtarlar: where("linkKeys", "array-contains", "author:<id>")
        linkKeys: links.map((l) => `${l.type}:${l.id}`),
      };
    },
  },
};