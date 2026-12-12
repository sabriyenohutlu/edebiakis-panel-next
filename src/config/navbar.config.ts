import {
  Home,
  Boxes,
  ChartColumnStacked,
  MessageSquareMore,
  Package,
  Store,
  Quote,
  Feather,
  UserRound,
} from "lucide-react";

export type NavbarNestItem = {
  title: string;
  url: string;
  breadcrumpTitle?: string;
};

export type NavbarItemMeta = {
  count?: number;
  label?: string;
  extra?: { count: number; label: string }[];
};

export type NavbarItem = {
  id: number;
  title: string;
  url: string;
  icon: React.ComponentType<any>;
  nested?: boolean;
  nest?: NavbarNestItem[];
  localization: string;
  notification?: boolean;
  meta?: NavbarItemMeta;
  iconOnly?: boolean;
  breadcrumpTitle?: string;
};

export const navbarItems: NavbarItem[] = [
  {
    id: 1,
    title: "",
    url: "/icerik-yonetimi",
    breadcrumpTitle: "Anasayfa",
    icon: Home,
    nested: false,
    localization: "navbar-content",
    notification: false,
    meta: { count: 0 },
  },
  {
    id: 2,
    title:  "Yazılar",
    breadcrumpTitle: "Edebiyat Yazıları",
    url: "/icerik-yonetimi/edebiyat-yazilari",
    icon: Boxes,
    nested: true,
    nest: [
      {
        title: "Tüm Yazılar",
        url: "/icerik-yonetimi/edebiyat-yazilari/tum-yazilar",
        breadcrumpTitle: "Tüm Yazılar",
      },
    ],
    localization: "navbar-content",
    notification: false,
    meta: { count: 48, label: "yayınlanan yazı" },
  },
  {
    id: 3,
    title: "Kitap",
    url: "/icerik-yonetimi/kitap/inceleme",
    icon: Store,
    breadcrumpTitle: "Kitap",
    nested: true,
    nest: [
      {
        title: "Tüm İncelemeler",
        url: "/icerik-yonetimi/kitap/inceleme/tum-incelemeler",
        breadcrumpTitle: "Tüm İncelemeler",
      },
      {
        title: "Tüm Öneriler",
        url: "/icerik-yonetimi/kitap/oneriler/tum-oneriler",
        breadcrumpTitle: "Tüm Öneriler",
      },
    ],
    localization: "navbar-content",
    notification: false,
    meta: { count: 23, label: "inceleme" },
  },
  {
    id: 5,
    title: "Şiirler",
    url: "/icerik-yonetimi/siir",
    breadcrumpTitle: "Şiirler",
    icon: Feather,
    nested: true,
    nest: [
      {
        title: "Tüm Şiirler",
        url: "/icerik-yonetimi/siir/tum-siirler",
        breadcrumpTitle: "Tüm Şiirler",
      },
    ],
    localization: "navbar-content",
    notification: false,
    meta: { count: 134, label: "şiir" },
  },
  {
    id: 6,
    title: "Yazarlar",
    url: "/icerik-yonetimi/biyografi",
    breadcrumpTitle: "Yazarlar",
    icon: UserRound,
    nested: true,
    nest: [
      {
        title: "Tüm Biyografiler",
        url: "/icerik-yonetimi/biyografi/tum-biyografiler",
        breadcrumpTitle: "Tüm Biyografiler",
      },
    ],
    localization: "navbar-content",
    notification: false,
    meta: { count: 134, label: "biyografi" },
  },
  {
    id: 10,
    title: "Alıntılar",
    url: "/icerik-yonetimi/gunluk-soz",
    breadcrumpTitle: "Günün Alıntısı",
    icon: Quote,
    nested: true,
    nest: [
      {
        title: "Tüm Alıntılar",
        url: "/icerik-yonetimi/gunluk-soz/tum-sozler",
        breadcrumpTitle: "Tüm Alıntılar",
      },
    ],
    localization: "navbar-content",
    notification: false,
    meta: { count: 0, label: "alıntı" },
  },
  {
    id: 7,
    title: "Kategoriler",
    url: "/icerik-yonetimi/kategoriler",
    breadcrumpTitle: "Kategoriler",
    icon: ChartColumnStacked,
    nested: false,
    localization: "navbar-content",
    notification: false,
    meta: { count: 12, label: "kategori" },
  },
  {
    id: 8,
    title: "Tanımlamalar",
    url: "/icerik-yonetimi/tanimlamalar",
    breadcrumpTitle: "Tanımlamalar",
    icon: ChartColumnStacked,
    nested: false,
    localization: "navbar-content",
    notification: false,
    meta: { count: 12, label: "tanımlama" },
  },
  {
    id: 9,
    title: "Mesajlar",
    url: "/icerik-yonetimi/mesajlar",
    icon: MessageSquareMore,
    nested: false,
    localization: "navbar-content",
    breadcrumpTitle: "Mesajlar",
    notification: false,
    meta: { count: 5, label: "okunmamış mesaj" },
  },
];

// Breadcrumb etiketleri: burada olmayan sayfaların adı adresten üretilir
// ("yazi-ekle" → "Yazi Ekle"), bu yüzden Türkçe karakterli sayfalar buraya yazılır.
export const routeLabels: Record<string, string> = {
  "/icerik-yonetimi/profil-ayarlari": "Profil Ayarları",
  "/icerik-yonetimi/genel-ayarlar": "Genel Ayarlar",
  "/icerik-yonetimi/genel-ayarlar/site-ayarlari": "Site Ayarları",
  "/icerik-yonetimi/genel-ayarlar/editorler": "Editörler",
  "/icerik-yonetimi/bildirimler": "Bildirimler",

  // Edebiyat Yazıları
  "/icerik-yonetimi/edebiyat-yazilari": "Edebiyat Yazıları",
  "/icerik-yonetimi/edebiyat-yazilari/yazi-ekle": "Yeni Edebiyat Yazısı",

  // Kitap
  "/icerik-yonetimi/kitap": "Kitap",
  "/icerik-yonetimi/kitap/inceleme": "Kitap İncelemeleri",
  "/icerik-yonetimi/kitap/inceleme/inceleme-ekle": "Yeni İnceleme",
  "/icerik-yonetimi/kitap/oneriler": "Kitap Önerileri",
  "/icerik-yonetimi/kitap/oneriler/oneri-ekle": "Yeni Öneri",

  // Şiir
  "/icerik-yonetimi/siir": "Şiirler",
  "/icerik-yonetimi/siir/siir-ekle": "Yeni Şiir",

  // Yazar biyografileri
  "/icerik-yonetimi/biyografi": "Yazarlar",
  "/icerik-yonetimi/biyografi/biyografi-ekle": "Yeni Biyografi",

  // Günün Alıntısı
  "/icerik-yonetimi/gunluk-soz": "Günün Alıntısı",
  "/icerik-yonetimi/gunluk-soz/soz-ekle": "Yeni Alıntı",
};