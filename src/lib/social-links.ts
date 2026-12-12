// Sosyal medya bağlantılarından platform, format ve kapak çıkarımı

export type Platform = "instagram" | "youtube" | "tiktok" | "x" | "facebook" | "linkedin";
export type SocialFormat = "single" | "carousel" | "reels" | "shorts" | "video" | "story" | "x_post";

function parse(url: string): URL | null {
  try {
    return new URL(url.trim());
  } catch {
    return null;
  }
}

const host = (u: URL) => u.hostname.replace(/^(www\.|m\.)/, "");

export function detectPlatform(url: string): Platform | null {
  const u = parse(url);
  if (!u) return null;
  const h = host(u);
  if (h === "instagram.com") return "instagram";
  if (h === "youtube.com" || h === "youtu.be") return "youtube";
  if (h === "tiktok.com") return "tiktok";
  if (h === "x.com" || h === "twitter.com") return "x";
  if (h === "facebook.com" || h === "fb.watch") return "facebook";
  if (h === "linkedin.com") return "linkedin";
  return null;
}

// Yalnızca adresten kesin anlaşılabilenler; Instagram /p/ tek gönderi de carousel de olabilir, tahmin edilmez
function formatOf(url: string): SocialFormat | null {
  const u = parse(url);
  if (!u) return null;
  const path = u.pathname;
  switch (detectPlatform(url)) {
    case "youtube":
      return path.startsWith("/shorts/") ? "shorts" : "video";
    case "instagram":
      if (path.startsWith("/reel/") || path.startsWith("/reels/")) return "reels";
      if (path.startsWith("/stories/")) return "story";
      return null;
    case "x":
      return "x_post";
    case "tiktok":
      return "video";
    default:
      return null;
  }
}

export function guessFormat(urls: string[]): SocialFormat | null {
  for (const url of urls) {
    const f = formatOf(url);
    if (f) return f;
  }
  return null;
}

function youtubeId(url: string): string | null {
  const u = parse(url);
  if (!u || detectPlatform(url) !== "youtube") return null;
  if (host(u) === "youtu.be") return u.pathname.slice(1) || null;
  if (u.pathname.startsWith("/shorts/")) return u.pathname.split("/")[2] || null;
  return u.searchParams.get("v");
}

// YouTube kapakları herkese açık bir adresten alınabilir; Instagram ve TikTok izin vermez
export function youtubeThumbnail(urls: string[]): string | null {
  for (const url of urls) {
    const id = youtubeId(url);
    if (id) return `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
  }
  return null;
}
// Paylaşım bağlantılarından takip eklerini temizler; içeriği belirten parametreler (v, t…) kalır
const TRACKING_PARAMS = [/^utm_/i, /^fbclid$/i, /^gclid$/i, /^igsh(id)?$/i, /^si$/i, /^feature$/i, /^mibextid$/i];

export function cleanShareUrl(raw: string) {
  const value = raw.trim();
  try {
    const url = new URL(value);
    [...url.searchParams.keys()].forEach((key) => {
      if (TRACKING_PARAMS.some((re) => re.test(key))) url.searchParams.delete(key);
    });
    url.hash = url.hash === "#" ? "" : url.hash;
    // Parametre kalmadıysa sondaki "?" de gider
    return url.toString().replace(/\?$/, "");
  } catch {
    return value; // Geçersiz bağlantıysa olduğu gibi bırak (doğrulama zaten uyarır)
  }
}