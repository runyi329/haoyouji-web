import headerCover from "@/assets/ledger-cover/header-109.jpg";

/**
 * 109 号“博雅口腔”门店资料，只用于该账本的地址页，不影响其他账本。
 */
export const VENUE_109 = {
  ledgerId: 109,
  name: "博雅口腔",
  subtitle: "口腔门诊 · 24h门诊",
  address: "上海市普陀区清峪路242号",
  headerAddress: "上海市普陀区清峪路242号",
  latitude: 31.239645,
  longitude: 121.371924,
  coverImage: headerCover,
  mapZoom: 17,
  amapMarkerUrl: "https://uri.amap.com/search?keyword=%E4%B8%8A%E6%B5%B7%E5%B8%82%E6%99%AE%E9%99%80%E5%8C%BA%E6%B8%85%E5%B3%AA%E8%B7%AF242%E5%8F%B7&name=%E5%8D%9A%E9%9B%85%E5%8F%A3%E8%85%94&src=haoyouji&callnative=1",
  amapNavigationUrl: "https://uri.amap.com/search?keyword=%E4%B8%8A%E6%B5%B7%E5%B8%82%E6%99%AE%E9%99%80%E5%8C%BA%E6%B8%85%E5%B3%AA%E8%B7%AF242%E5%8F%B7&name=%E5%8D%9A%E9%9B%85%E5%8F%A3%E8%85%94&src=haoyouji&callnative=1",
} as const;
