// scripts/import-definitions.mjs
// Sabit tanımları JSON dosyalarından Firestore'a aktarır (Kodla aktarım kuralları).
//
// Kullanım:
//   node scripts/import-definitions.mjs --sheet etiketler --file data/etiketler.json \
//        --key keys/dev-service-account.json --uid <ADMIN_UID> [--dry-run] [--project <id>]
//
// Kurallar:
//   • Kayıt slugla aranır. Varsa güncellenir (createdAt/createdBy korunur, updatedAt yenilenir),
//     yoksa add() ile rastgele kimlikle oluşturulur. Belge kimliği slug yapılmaz.
//   • İki tur: 1. turda kayıtlar bağlantısız yazılır, 2. turda slug olarak gelen bağlantılar
//     ilgili koleksiyonda sorgulanıp belge kimliğine çevrilir ve yazılır.
//   • Bulunamayan bağlantı için yeni kayıt açılmaz; atlanır ve raporda listelenir.
//   • Aktarılan tüm kayıtlar "published" olarak girilir.
//   • Betik tekrar çalıştırılabilir; çift kayıt oluşturmaz.

import fs from "node:fs";
import path from "node:path";
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";

// ————————————————————————————————————————————————————————————————
// Sekme ayarları. Yeni sekme eklemek için buraya bir giriş yeterli.
//   collection : Firestore koleksiyonu
//   fields     : JSON kaydından Firestore alanlarını üretir (bağlantılar hariç).
//                Hata varsa { error: "..." } döndürür; kayıt atlanır.
//   links      : 2. turda kurulacak bağlantılar
//                { from: JSON'daki slug alanı, to: Firestore alanı, collection, multiple }
// ————————————————————————————————————————————————————————————————

const TAG_GROUPS = {
  "okuma-rehberi": "#2563eb",
  uyarlama: "#db2777",
  "eserin-oykusu": "#d97706",
  seri: "#059669",
  "site-dizisi": "#7c3aed",
  "okur-ilgisi": "#6b7280",
};

const SHEETS = {
  etiketler: {
    collection: "tags",
    fields(item) {
      const name = str(item.name);
      const group = str(item.group);
      if (!name) return { error: "ad boş" };
      if (!group) return { error: "grup boş" };
      if (!(group in TAG_GROUPS)) return { error: `grup '${group}' tanınmadı` };
      return {
        name,
        group,
        color: TAG_GROUPS[group], // Renk gruptan gelir
        usage: str(item.usage) || null,
      };
    },
    links: [],
  },

  temalar: {
    collection: "themes",
    fields(item) {
      const name = str(item.name);
      if (!name) return { error: "ad boş" };
      // Açıklama yalnızca dosyada varsa yazılır; yoksa paneldeki açıklama korunur
      return "description" in item ? { name, description: str(item.description) } : { name };
    },
    // Yeni açılan kayıtta panelin beklediği boş değerler
    createDefaults: { description: "", relatedThemeIds: [] },
    // İlişkili temalar: bağ bir kez girilir, panelde iki yönde görünür.
    // Dosyada iki yönlü yazılmışsa (A→B ve B→A) yalnızca ilk geçen yön kaydedilir.
    links: [{ from: "relatedThemes", to: "relatedThemeIds", collection: "themes", multiple: true, symmetric: true }],
  },

  turler: {
    collection: "genres",
    fields(item) {
      const name = str(item.name);
      if (!name) return { error: "ad boş" };
      const scope = GENRE_SCOPES[str(item.scope)];
      if (!scope) return { error: `kapsam '${str(item.scope)}' tanınmadı (Eser / Şiir / Her ikisi)` };
      const out = { name, scope };
      // Açıklama ve özellikler yalnızca dosyada varsa yazılır; yoksa paneldeki korunur
      if ("description" in item) out.description = str(item.description);
      if ("characteristics" in item) out.characteristics = toList(item.characteristics);
      return out;
    },
    createDefaults: { description: "", characteristics: [], parentId: null },
    // Panelde yalnızca iki seviye var: üst tür bir ana tür olmalı (kendisinin üst türü olmamalı)
    links: [{ from: "parent", to: "parentId", collection: "genres", multiple: false, topLevelOnly: true }],
  },

  gelenekler: {
    collection: "literaryTraditions",
    fields(item) {
      const name = str(item.name);
      if (!name) return { error: "ad boş" };
      const raw = str(item.scope);
      // Kapsam panelde isteğe bağlı: boşsa null
      const scope = raw ? TRADITION_SCOPES[raw] : null;
      if (raw && !scope) return { error: `kapsam '${raw}' tanınmadı (Ülke / Bölge)` };
      const out = { name, scope };
      if ("description" in item) out.description = str(item.description) || null;
      return out;
    },
    createDefaults: { description: null },
    links: [],
  },

  donemler: {
    collection: "periods",
    fields(item) {
      const name = str(item.name);
      if (!name) return { error: "ad boş" };
      const kind = PERIOD_KINDS[str(item.kind)];
      if (!kind) return { error: `tip '${str(item.kind)}' tanınmadı (Dönem / Akım)` };
      const startYear = toYear(item.startYear);
      const endYear = toYear(item.endYear);
      if (Number.isNaN(startYear)) return { error: `başlangıç yılı '${item.startYear}' sayı değil` };
      if (Number.isNaN(endYear)) return { error: `bitiş yılı '${item.endYear}' sayı değil` };
      if (startYear != null && endYear != null && endYear < startYear) return { error: "bitiş yılı başlangıçtan önce" };
      const out = { name, kind, startYear, endYear };
      // Açıklama ve özellikler yalnızca dosyada varsa yazılır; yoksa paneldeki korunur
      if ("description" in item) out.description = str(item.description);
      if ("characteristics" in item) out.characteristics = toList(item.characteristics);
      return out;
    },
    createDefaults: { description: "", characteristics: [], parentId: null, literaryTraditionIds: [] },
    links: [
      // Panelde iki seviye: üst dönem bir ana dönem olmalı
      { from: "parent", to: "parentId", collection: "periods", multiple: false, topLevelOnly: true },
      { from: "literaryTraditions", to: "literaryTraditionIds", collection: "literaryTraditions", multiple: true },
    ],
  },

  oduller: {
    collection: "awards",
    fields(item) {
      const name = str(item.name);
      if (!name) return { error: "ad boş" };
      const givenTo = AWARD_TARGETS[str(item.givenTo)];
      if (!givenTo) return { error: `kime verilir '${str(item.givenTo)}' tanınmadı (Eser / Yazar / Eser ve Yazar)` };
      const out = {
        name,
        originalName: str(item.originalName) || null,
        givenTo,
        categories: toList(item.categories), // Dallar
      };
      // Açıklama ve bağlantılar yalnızca dosyada varsa yazılır; yoksa paneldeki korunur
      if ("description" in item) out.description = str(item.description) || null;
      return out;
    },
    createDefaults: { description: null, externalLinks: [], placeId: null },
    // Ülke / Bölge: Coğrafya kaydına bağlanır (panelde hazır)
    links: [{ from: "place", to: "placeId", collection: "geographies", multiple: false }],
  },

  cografya: {
    collection: "geographies",
    fields(item) {
      const name = str(item.name);
      if (!name) return { error: "ad boş" };
      const kind = GEOGRAPHY_KINDS[str(item.kind)];
      if (!kind) return { error: `tip '${str(item.kind)}' tanınmadı (Kıta / Ülke / Bölge / Şehir)` };
      const out = { name, kind };
      if ("description" in item) out.description = str(item.description);
      return out;
    },
    createDefaults: { description: "", coordinates: null, parentId: null },
    // Bağlı olduğu yer (İstanbul → Türkiye); boşsa paneldeki değere dokunulmaz
    links: [{ from: "parent", to: "parentId", collection: "geographies", multiple: false, keepWhenEmpty: true }],
  },

  yazarlar: {
    collection: "authors",
    readExisting: true,
    fields(item, current) {
      const fullName = str(item.name);
      if (!fullName) return { error: "ad boş" };
      const out = { fullName };
      for (const [key, from] of [["birthDate", "birthYear"], ["deathDate", "deathYear"]]) {
        const r = yearToDate(item[from], current?.[key]);
        if (r.error) return { error: `${key === "birthDate" ? "doğum" : "ölüm"} ${r.error}` };
        if (!r.keep) out[key] = r.value;
      }
      if (out.birthDate && out.deathDate && out.deathDate.year < out.birthDate.year) {
        return { error: "ölüm yılı doğumdan önce" };
      }
      return out;
    },
    createDefaults: {
      penNames: [], occupations: [], shortBio: "", photoURL: null, photoAlt: null, photoCredit: null,
      birthDate: null, deathDate: null, birthPlaceId: null, deathPlaceId: null,
      nationalityIds: [], literaryTraditionIds: [], periodIds: [], genreIds: [], themeIds: [], tagIds: [],
      awards: [], externalLinks: [], isFeatured: false,
    },
    // Sheet'te boş bırakılan bağlantılar paneldeki değeri silmez
    links: [
      { from: "birthPlace", to: "birthPlaceId", collection: "geographies", multiple: false, keepWhenEmpty: true },
      { from: "deathPlace", to: "deathPlaceId", collection: "geographies", multiple: false, keepWhenEmpty: true },
      { from: "nationalities", to: "nationalityIds", collection: "nationalities", multiple: true, keepWhenEmpty: true },
      { from: "literaryTraditions", to: "literaryTraditionIds", collection: "literaryTraditions", multiple: true, keepWhenEmpty: true },
      { from: "periods", to: "periodIds", collection: "periods", multiple: true, keepWhenEmpty: true },
      {
        from: "awards", to: "awards", collection: "awards", keepWhenEmpty: true,
        entries: { slugKey: "award", idKey: "awardId", copy: ["year", "category"] },
      },
    ],
  },

  eserler: {
    collection: "works",
    readExisting: true,
    fields(item, current) {
      const title = str(item.title);
      if (!title) return { error: "eser adı boş" };
      const out = { title };
      // Özgün ad sheet'te boşsa paneldeki değer korunur (Türkçe eserlerde boş)
      if (str(item.originalTitle)) out.originalTitle = str(item.originalTitle);
      const r = yearToDate(item.firstYear, current?.firstPublished);
      if (r.error) return { error: `ilk yayın ${r.error}` };
      if (!r.keep) out.firstPublished = r.value;
      return out;
    },
    createDefaults: {
      originalTitle: null, authorIds: [], translators: [],
      genreIds: [], periodIds: [], literaryTraditionIds: [], themeIds: [], settingIds: [], tagIds: [], awards: [],
      firstPublished: null, language: "tr", originalLanguage: null, publisher: null, pageCount: null, isbn: null,
      summary: "", coverURL: null, coverAlt: null, externalLinks: [], isFeatured: false,
    },
    // Sheet'te boş bırakılan bağlantılar paneldeki değeri silmez
    // (ör. incelemeden esere yazılan dönem ve gelenek korunur)
    links: [
      { from: "authors", to: "authorIds", collection: "authors", multiple: true, keepWhenEmpty: true },
      { from: "genres", to: "genreIds", collection: "genres", multiple: true, keepWhenEmpty: true },
      { from: "periods", to: "periodIds", collection: "periods", multiple: true, keepWhenEmpty: true },
      { from: "literaryTraditions", to: "literaryTraditionIds", collection: "literaryTraditions", multiple: true, keepWhenEmpty: true },
      { from: "themes", to: "themeIds", collection: "themes", multiple: true, keepWhenEmpty: true },
      { from: "settings", to: "settingIds", collection: "geographies", multiple: true, keepWhenEmpty: true },
      {
        from: "awards", to: "awards", collection: "awards", keepWhenEmpty: true,
        entries: { slugKey: "award", idKey: "awardId", copy: ["year", "category"] },
      },
    ],
  },
};

const GEOGRAPHY_KINDS = {
  continent: "continent", country: "country", region: "region", city: "city",
  "Kıta": "continent", "Ülke": "country", "Bölge": "region", "Şehir": "city",
};

// Yıl → panelin tarih biçimi. Paneldeki tarih aynı yıldaysa (ay/gün girilmiş olabilir) dokunulmaz.
function yearToDate(value, current) {
  const year = toYear(value);
  if (year === null) return { keep: true };
  if (Number.isNaN(year)) return { error: `yıl '${value}' sayı değil` };
  if (current && current.year === year) return { keep: true };
  return { value: { year } };
}

const AWARD_TARGETS = {
  work: "work", author: "author", both: "both",
  Eser: "work", Yazar: "author", "Eser ve Yazar": "both",
};

const PERIOD_KINDS = { period: "period", movement: "movement", "Dönem": "period", "Akım": "movement" };

// Yıl: boşsa null, sayı değilse NaN (MÖ için eksi: -800)
function toYear(v) {
  if (v === undefined || v === null || str(v) === "") return null;
  const n = Number(v);
  return Number.isInteger(n) ? n : NaN;
}

const TRADITION_SCOPES = { country: "country", region: "region", "Ülke": "country", "Bölge": "region" };

const GENRE_SCOPES = {
  work: "work", poem: "poem", both: "both",
  Eser: "work", "Şiir": "poem", "Her ikisi": "both",
};

// ————————————————————————————————————————————————————————————————
// Yardımcılar
// ————————————————————————————————————————————————————————————————

const str = (v) => (v === undefined || v === null ? "" : String(v).trim());
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const toList = (v) =>
  Array.isArray(v) ? v.map(str).filter(Boolean) : str(v) ? str(v).split(",").map(str).filter(Boolean) : [];

function parseArgs(argv) {
  const args = { dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--dry-run") args.dryRun = true;
    else if (a.startsWith("--")) args[a.slice(2)] = argv[++i];
  }
  return args;
}

// Yazmaları 400'lük gruplar halinde gönderir ve ilerlemeyi gösterir
async function commitInBatches(db, ops, label) {
  const SIZE = 400;
  for (let i = 0; i < ops.length; i += SIZE) {
    const batch = db.batch();
    for (const op of ops.slice(i, i + SIZE)) {
      if (op.type === "set") batch.set(op.ref, op.data);
      else batch.update(op.ref, op.data);
    }
    await batch.commit();
    console.log(`  … ${label}: ${Math.min(i + SIZE, ops.length)}/${ops.length}`);
  }
}

function fail(msg) {
  console.error(`\n✖ ${msg}\n`);
  process.exit(1);
}

// Koleksiyondaki slug → belge kimlikleri (aynı slug birden çok belgede olabilir; rapor için liste)
async function slugIndex(db, collection) {
  const snap = await db.collection(collection).select("slug").get();
  const map = new Map();
  for (const d of snap.docs) {
    const s = d.get("slug");
    if (!s) continue;
    if (!map.has(s)) map.set(s, []);
    map.get(s).push(d.id);
  }
  return map;
}

// ————————————————————————————————————————————————————————————————
// Ana akış
// ————————————————————————————————————————————————————————————————

const args = parseArgs(process.argv.slice(2));
const sheet = SHEETS[args.sheet];
if (!sheet) fail(`--sheet geçersiz. Seçenekler: ${Object.keys(SHEETS).join(", ")}`);
if (!args.file) fail("--file gerekli (ör. data/etiketler.json)");
if (!args.key) fail("--key gerekli (servis hesabı JSON dosyası)");
if (!args.dryRun && !args.uid) fail("--uid gerekli (createdBy için admin kullanıcının UID'si)");
if (args.uid && /^BURAYA/i.test(args.uid)) fail(`--uid '${args.uid}' gerçek bir UID değil. Authentication › Users'taki User UID'yi yazın.`);

const key = JSON.parse(fs.readFileSync(path.resolve(args.key), "utf8"));
// Yanlış projeye yazmamak için: gerçek çalıştırmada --project, anahtardaki proje ile aynı olmalı
if (!args.dryRun && args.project !== key.project_id) {
  fail(`Gerçek aktarım için --project ${key.project_id} yazın (anahtar bu projeye ait).`);
}

const input = JSON.parse(fs.readFileSync(path.resolve(args.file), "utf8"));
const items = Array.isArray(input) ? input : input.items;
if (!Array.isArray(items)) fail("JSON'da 'items' dizisi bulunamadı");
if (input.collection && input.collection !== sheet.collection) {
  fail(`JSON '${input.collection}' koleksiyonu için, sekme ayarı '${sheet.collection}' bekliyor`);
}

initializeApp({ credential: cert(key) });
const db = getFirestore();
const col = db.collection(sheet.collection);

// Düzeltme modu: createdBy alanı yanlış yazılmış kayıtları düzeltir, başka bir şey yapmaz.
//   --replace-created-by <yanlış değer> --uid <doğru UID>
if (args["replace-created-by"]) {
  if (!args.uid) fail("--uid gerekli (doğru UID)");
  const wrong = args["replace-created-by"];
  const snap = await col.where("createdBy", "==", wrong).get();
  if (!args.dryRun) {
    for (const d of snap.docs) await d.ref.update({ createdBy: args.uid });
  }
  console.log(`\n▶ ${key.project_id} · ${sheet.collection}`);
  console.log(`  createdBy '${wrong}' olan ${snap.size} kayıt ${args.dryRun ? "düzeltilecek" : "düzeltildi"} → ${args.uid}\n`);
  process.exit(0);
}

const report = {
  project: key.project_id,
  sheet: args.sheet,
  collection: sheet.collection,
  dryRun: args.dryRun,
  startedAt: new Date().toISOString(),
  total: items.length,
  created: [],
  updated: [],
  skipped: [], // { slug, reason }
  links: { updated: 0, missing: [], reversed: [] }, // missing: "Kayıt → alan: slug bulunamadı"
  errors: [],
};

console.log(`\n▶ ${key.project_id} · ${sheet.collection} · ${items.length} kayıt${args.dryRun ? " · DENEME (yazma yok)" : ""}\n`);

// ——— 1. tur: kayıtlar (bağlantısız) ———
console.log("  … paneldeki kayıtlar okunuyor");
const existing = await slugIndex(db, sheet.collection);
// Bazı sekmeler paneldeki mevcut değerlere bakar (ör. yazarın tam doğum tarihi korunsun)
const existingData = new Map();
if (sheet.readExisting) {
  const snap = await col.get();
  for (const d of snap.docs) existingData.set(d.id, d.data());
}
const seen = new Set();
const ops1 = []; // 1. turun yazmaları (toplu gönderilir)
const slugToId = new Map(); // Bu çalıştırmada yazılan/eşleşen kayıtlar (2. tur için)

for (const [i, item] of items.entries()) {
  const label = str(item.name) || `satır ${i + 1}`;
  const slug = str(item.slug);

  if (!slug) { report.skipped.push({ slug: label, reason: "slug boş" }); continue; }
  if (!SLUG_RE.test(slug)) { report.skipped.push({ slug, reason: "slug biçimi geçersiz" }); continue; }
  if (seen.has(slug)) { report.skipped.push({ slug, reason: "dosyada ikinci kez geçiyor" }); continue; }
  seen.add(slug);

  const ids = existing.get(slug) ?? [];
  const fields = sheet.fields(item, ids.length === 1 ? existingData.get(ids[0]) ?? null : null);
  if (fields.error) { report.skipped.push({ slug, reason: fields.error }); continue; }

  if (ids.length > 1) {
    report.skipped.push({ slug, reason: `panelde bu slug ${ids.length} kayıtta var (${ids.join(", ")}); elle birleştirin` });
    continue;
  }

  const data = { ...fields, slug, status: "published" };

  if (ids.length === 1) {
    ops1.push({ type: "update", ref: col.doc(ids[0]), data: { ...data, updatedAt: FieldValue.serverTimestamp() } });
    report.updated.push(slug);
    slugToId.set(slug, ids[0]);
  } else {
    // Rastgele kimlik (addDoc ile aynı biçim); denemede yazılmaz
    const ref = col.doc();
    ops1.push({
      type: "set",
      ref,
      data: {
        ...(sheet.createDefaults ?? {}),
        ...data,
        createdBy: args.uid ?? null,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      },
    });
    report.created.push(slug);
    slugToId.set(slug, ref.id);
  }
}

if (!args.dryRun && ops1.length) {
  try {
    await commitInBatches(db, ops1, "kayıtlar yazılıyor");
  } catch (err) {
    // Bir grup yazılamadıysa 2. tura geçme; betik tekrar çalıştırılınca kaldığı yerden tamamlar
    report.errors.push(`kayıtlar yazılamadı: ${err.message}`);
    sheet.links = [];
  }
}

// ——— 2. tur: bağlantılar (slug → belge kimliği) ———
if (sheet.links.length > 0) {
  const indexes = new Map(); // collection → slug index
  for (const link of sheet.links) {
    if (!indexes.has(link.collection)) indexes.set(link.collection, await slugIndex(db, link.collection));
  }

  const ops2 = [];
  const itemBySlug = new Map(items.map((it) => [str(it.slug), it]));
  const planned = new Map(); // symmetric bağlar için: kimlik → bağlandığı kimlikler (bu çalıştırmada)
  const idToSlug = new Map([...slugToId].map(([s, i]) => [i, s]));

  for (const item of items) {
    const slug = str(item.slug);
    const id = slugToId.get(slug);
    if (!id) continue; // 1. turda atlanan kayıt

    const patch = {};
    for (const link of sheet.links) {
      const index = indexes.get(link.collection);

      // Kayıt listesi (ör. ödüller: [{ award: slug, year }]) → [{ awardId, year }]
      if (link.entries) {
        const entries = Array.isArray(item[link.from]) ? item[link.from] : [];
        if (entries.length === 0 && link.keepWhenEmpty) continue;
        const out = [];
        for (const e of entries) {
          const s = str(e[link.entries.slugKey]);
          const target = index.get(s)?.length === 1 ? index.get(s)[0] : null;
          if (!target) {
            report.links.missing.push(`${slug} → ${link.to}: '${s}' ${(index.get(s)?.length ?? 0) > 1 ? "birden çok kayıtta var" : "bulunamadı"}`);
            continue;
          }
          const entry = { [link.entries.idKey]: target };
          for (const k of link.entries.copy ?? []) if (e[k] !== undefined && e[k] !== null && e[k] !== "") entry[k] = e[k];
          out.push(entry);
        }
        if (entries.length > 0 && out.length === 0) continue;
        patch[link.to] = out;
        continue;
      }

      const wanted = toList(item[link.from]);
      // Dosyada boşsa paneldeki değere dokunma (yazarlar gibi elle de doldurulan kayıtlar için)
      if (wanted.length === 0 && link.keepWhenEmpty) continue;
      const found = [];
      for (const s of wanted) {
        // Aynı koleksiyona bağlantıda (ör. ilişkili temalar) bu çalıştırmada yeni açılanlar da sayılır
        const target =
          (link.collection === sheet.collection && slugToId.get(s)) || (index.get(s)?.length === 1 ? index.get(s)[0] : null);
        const sameCol = link.collection === sheet.collection; // Kendine bağlanma yalnızca aynı koleksiyonda olabilir
        const targetItem = sameCol ? itemBySlug.get(s) : null;
        if (target && link.topLevelOnly && targetItem && toList(targetItem[link.from]).length > 0) {
          report.links.missing.push(`${slug} → ${link.to}: '${s}' kendisi bir alt tür; üst tür ana tür olmalı`);
        } else if (target && sameCol && target === id) {
          report.links.missing.push(`${slug} → ${link.to}: kendisine bağlanamaz`);
        } else if (target && link.symmetric && planned.get(`${link.to}:${target}`)?.has(id)) {
          report.links.reversed.push(`${slug} → ${idToSlug.get(target) ?? s}: ters yönde zaten girilmiş, tekrar yazılmadı`);
        } else if (target) found.push(target);
        else if ((index.get(s)?.length ?? 0) > 1) report.links.missing.push(`${slug} → ${link.to}: '${s}' birden çok kayıtta var`);
        else report.links.missing.push(`${slug} → ${link.to}: '${s}' bulunamadı`);
      }
      // Dosyada değer var ama hiçbiri bulunamadıysa alana dokunma (paneldeki değer silinmesin)
      if (wanted.length > 0 && found.length === 0) continue;
      patch[link.to] = link.multiple ? [...new Set(found)] : found[0] ?? null;
      if (link.symmetric) planned.set(`${link.to}:${id}`, new Set(found));
    }

    ops2.push({ type: "update", ref: col.doc(id), data: { ...patch, updatedAt: FieldValue.serverTimestamp() } });
    report.links.updated++;
  }

  if (!args.dryRun && ops2.length) {
    try {
      await commitInBatches(db, ops2, "bağlantılar yazılıyor");
    } catch (err) {
      report.errors.push(`bağlantılar yazılamadı: ${err.message}`);
    }
  }
}

// ——— Rapor ———
report.finishedAt = new Date().toISOString();
const reportDir = path.resolve("import-reports");
fs.mkdirSync(reportDir, { recursive: true });
const reportFile = path.join(
  reportDir,
  `${args.sheet}-${args.dryRun ? "deneme-" : ""}${report.finishedAt.replace(/[:.]/g, "-")}.json`,
);
fs.writeFileSync(reportFile, JSON.stringify(report, null, 2));

const verb = args.dryRun ? "eklenecek" : "eklendi";
const verbU = args.dryRun ? "güncellenecek" : "güncellendi";
console.log(`\n  ${report.created.length} kayıt ${verb}`);
console.log(`  ${report.updated.length} kayıt ${verbU}${report.updated.length && report.updated.length <= 10 ? ` (${report.updated.join(", ")})` : ""}`);
if (sheet.links.length) console.log(`  ${report.links.updated} kaydın bağlantıları ${args.dryRun ? "yazılacak" : "yazıldı"}`);
if (report.skipped.length) {
  console.log(`\n  Atlanan (${report.skipped.length}):`);
  for (const s of report.skipped) console.log(`    • ${s.slug}: ${s.reason}`);
}
if (report.links.missing.length) {
  console.log(`\n  Bulunamayan bağlantılar (${report.links.missing.length}):`);
  for (const m of report.links.missing) console.log(`    • ${m}`);
}
if (report.links.reversed.length) {
  console.log(`\n  İki yönlü yazılmış bağlar, tek yönde kaydedildi (${report.links.reversed.length}):`);
  for (const m of report.links.reversed) console.log(`    • ${m}`);
}
if (report.errors.length) {
  console.log(`\n  Hatalar (${report.errors.length}):`);
  for (const e of report.errors) console.log(`    • ${e}`);
}
console.log(`\n  Rapor: ${path.relative(process.cwd(), reportFile)}\n`);
process.exit(report.errors.length ? 1 : 0);