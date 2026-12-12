// src/lib/definition-counts.ts
"use client";

import { useEffect, useState } from "react";
import { subscribeDefinitionCount } from "@/services/definition.service";

// Birden çok tanım koleksiyonunun kayıt sayıları, canlı
export function useDefinitionCounts(collections: string[]) {
  const [counts, setCounts] = useState<Record<string, number>>({});
  const key = collections.join("|");

  useEffect(() => {
    const unsubs = key
      .split("|")
      .filter(Boolean)
      .map((name) => subscribeDefinitionCount(name, (n) => setCounts((prev) => ({ ...prev, [name]: n }))));
    return () => unsubs.forEach((u) => u());
  }, [key]);

  return counts;
}