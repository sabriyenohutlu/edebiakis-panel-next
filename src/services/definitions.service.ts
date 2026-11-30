// src/services/definitions.service.ts
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
} from "firebase/firestore";
import { auth, db } from "../../firebase";
export type DefinitionDoc = { id: string } & DocumentData;

// ——— Okuma ———

export function subscribeDefinitions(
  collectionName: string,
  onData: (docs: DefinitionDoc[]) => void,
  onError: (err: Error) => void,
) {
  return onSnapshot(
    collection(db, collectionName),
    (snap) => onData(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    onError,
  );
}

export async function getDefinition(collectionName: string, id: string) {
  const snap = await getDoc(doc(db, collectionName, id));
  return snap.exists() ? ({ id: snap.id, ...snap.data() } as DefinitionDoc) : null;
}

export async function countDefinitions(collectionNames: string[]) {
  const results = await Promise.all(
    collectionNames.map(async (name) => {
      const snap = await getCountFromServer(collection(db, name));
      return [name, snap.data().count] as const;
    }),
  );
  return Object.fromEntries(results) as Record<string, number>;
}

export async function isSlugTaken(collectionName: string, slug: string, excludeId?: string) {
  const snap = await getDocs(
    query(collection(db, collectionName), where("slug", "==", slug), limit(2)),
  );
  return snap.docs.some((d) => d.id !== excludeId);
}

// ——— Yazma ———

export async function createDefinition(collectionName: string, data: DocumentData) {
  const ref = await addDoc(collection(db, collectionName), {
    ...data,
    createdBy: auth.currentUser?.uid ?? null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
}

export async function updateDefinition(collectionName: string, id: string, data: DocumentData) {
  await updateDoc(doc(db, collectionName, id), {
    ...data,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteDefinition(collectionName: string, id: string) {
  await deleteDoc(doc(db, collectionName, id));
}
// Tek seferlik: eski serbest metin ülke adını (countryName) Coğrafya'daki Ülke kaydına bağlar,
// geçersiz ülke kodlarını ("." gibi) temizler. Tekrar çalıştırılabilir; bağlı kayıtlara dokunmaz.
export async function linkNationalityCountries(dryRun: boolean) {
  const [nats, geos] = await Promise.all([
    getDocs(collection(db, "nationalities")),
    getDocs(collection(db, "geographies")),
  ]);

  const key = (s: unknown) => String(s ?? "").toLocaleLowerCase("tr").trim();
  const countries = new Map(
    geos.docs.filter((d) => d.data().kind === "country").map((d) => [key(d.data().name), d.id]),
  );

  const batch = writeBatch(db);
  const linked: string[] = [];
  const unmatched: string[] = [];
  let cleaned = 0;

  for (const n of nats.docs) {
    const data = n.data();
    const patch: DocumentData = {};

    if (!data.countryId && data.countryName) {
      const countryId = countries.get(key(data.countryName));
      if (countryId) {
        patch.countryId = countryId;
        linked.push(`${data.name} → ${data.countryName}`);
      } else {
        unmatched.push(`${data.name} ("${data.countryName}")`);
      }
    }

    const code = data.countryCode;
    if (code != null && !/^[A-Z]{2}$/.test(String(code).trim())) {
      patch.countryCode = null;
      cleaned++;
    }

    if (Object.keys(patch).length > 0) {
      batch.update(n.ref, { ...patch, updatedAt: serverTimestamp() });
    }
  }

  if (!dryRun && (linked.length > 0 || cleaned > 0)) await batch.commit();
  return { linked, unmatched, cleaned };
}