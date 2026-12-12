// src/lib/breadcrumb-labels.ts
"use client";

import { useEffect, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";

// Adres parçası → görünen ad ("/icerik-yonetimi/siir/H69nq…" → "Merdiven")
let labels: Record<string, string> = {};
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function subscribeBreadcrumbLabels(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export const getBreadcrumbLabels = () => labels;

// Firestore belge kimliği: 20 karakter, harf ve rakam
export const isDocId = (segment: string) => /^[A-Za-z0-9]{20}$/.test(segment);

// Sayfa, kendi adını breadcrumb'a bildirir.
// Adreste kayıt kimliği varsa o parçanın, yoksa son parçanın (ör. "ekle") yerine yazılır.
export function useBreadcrumbTitle(title: string | null | undefined) {
  const pathname = usePathname();

  useEffect(() => {
    if (!title) return;
    const segments = pathname.split("/").filter(Boolean);
    const idIndex = segments.findIndex(isDocId);
    const end = idIndex === -1 ? segments.length - 1 : idIndex;
    if (end < 0) return;
    const key = `/${segments.slice(0, end + 1).join("/")}`;
    labels = { ...labels, [key]: title };
    emit();
    return () => {
      const { [key]: _removed, ...rest } = labels;
      labels = rest;
      emit();
    };
  }, [pathname, title]);
}

export function useBreadcrumbLabels() {
  return useSyncExternalStore(subscribeBreadcrumbLabels, getBreadcrumbLabels, () => labels);
}