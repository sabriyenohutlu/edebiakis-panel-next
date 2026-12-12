import { navbarItems, routeLabels } from "@/config/navbar.config";
import { isDocId, useBreadcrumbLabels } from "@/apilib/breadcrumb-labels";
import { useNavCounts } from "@/apilib/nav-counts";
// Her bölümde tekrar eden adres parçaları
const segmentLabels: Record<string, string> = {
  duzenle: "Düzenle",
};

export function getBreadcrumbs(pathname: string, dynamicLabels: Record<string, string> = {}) {
  const allItems = navbarItems.flatMap((item) => [
    { url: item.url, title: item.breadcrumpTitle ?? item.title },
    ...(item.nest ?? []).map((sub) => ({
      url: sub.url,
      title: sub.breadcrumpTitle ?? sub.title,
    })),
  ]);

  const segments = pathname.split("/").filter(Boolean);
  const crumbs: { title: string; url: string }[] = [];
  let currentPath = "";

  for (const segment of segments) {
    currentPath += `/${segment}`;

    // Sıra: sayfanın bildirdiği kayıt adı → navbar → routeLabels → ortak parçalar → adresten üret
    const fromPage = dynamicLabels[currentPath];
    const fromNav = allItems.find((i) => i.url === currentPath);
    const fromMap = routeLabels[currentPath];

    const title =
      fromPage ||
      fromNav?.title ||
      fromMap ||
      segmentLabels[segment] ||
      // Kimlik parçası: kayıt adı gelene kadar kimlik yerine "…" görünür
      (isDocId(segment)
        ? "…"
        : segment
            .split("-")
            .map((w) => w.charAt(0).toLocaleUpperCase("tr") + w.slice(1))
            .join(" "));

    crumbs.push({ title, url: currentPath });
  }

  return crumbs;
}

// Bileşenlerde bunu kullanın: kayıt adı gelince breadcrumb kendiliğinden yenilenir
export function useBreadcrumbs(pathname: string) {
  const dynamicLabels = useBreadcrumbLabels();
  return getBreadcrumbs(pathname, dynamicLabels);
}

export function getActiveMeta(pathname: string, liveCounts: Record<number, { count: number; label: string }> = {}) {
  for (const item of navbarItems) {
    const match = item.url === pathname || item.nest?.some((s) => s.url === pathname);
    if (!match) continue;
    const live = liveCounts[item.id];
    // Canlı sayı varsa sabit değerin yerine geçer
    return live ? { ...item.meta, count: live.count, label: live.label } : item.meta;
  }
  return undefined;
}

// Bileşenlerde bunu kullanın: kayıt eklenince/silinince sayı kendiliğinden güncellenir
export function useActiveMeta(pathname: string) {
  return getActiveMeta(pathname, useNavCounts());
}

export function getAddUrl(pathname: string) {
  const parent = navbarItems.find(
    (item) =>
      item.url === pathname || item.nest?.some((s) => s.url === pathname),
  );
  return (
    parent?.nest?.find((s) => s.title.toLowerCase().includes("ekle"))?.url ??
    null
  );
}

export function getAddLabel(pathname: string) {
  const parent = navbarItems.find(
    (item) =>
      item.url === pathname || item.nest?.some((s) => s.url === pathname),
  );
  return (
    parent?.nest?.find((s) => s.title.toLowerCase().includes("ekle"))?.title ??
    null
  );
}