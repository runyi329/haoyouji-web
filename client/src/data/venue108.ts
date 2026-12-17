import headerCover from "@/assets/ledger-cover/header-108.jpg";

/**
 * 108 号“沐颜”定制账本的线下门店资料。
 * 该资料只用于 108 号账本的地址页，不影响其他账本。
 */
export const VENUE_108 = {
  ledgerId: 108,
  name: "沐颜",
  subtitle: "皮肤管理 · SPA · 美肌",
  address: "上海市静安区共康路538号",
  headerAddress: "上海市静安区共康路538号",
  latitude: 31.320733,
  longitude: 121.434738,
  coverImage: headerCover,
  mapZoom: 17,
  amapMarkerUrl:
    "https://uri.amap.com/marker?position=121.434738,31.320733&name=%E6%B2%90%E9%A2%9C&src=haoyouji&coordinate=gaode&callnative=1",
  amapNavigationUrl:
    "https://uri.amap.com/navigation?to=121.434738,31.320733,%E6%B2%90%E9%A2%9C&mode=car&policy=1&src=haoyouji&coordinate=gaode&callnative=1",
} as const;
