import headerCover from "@/assets/ledger-cover/header-105.jpg";

/**
 * 105 号“羊肉炉”定制账本的线下门店资料。
 * 该资料只用于 105 号账本的地址页，不影响其他账本。
 */
export const VENUE_105 = {
  ledgerId: 105,
  name: "祥盈羊肉炉",
  subtitle: "古法现炖 · 温补养元",
  address: "浙江省杭州市临安区锦城街道石镜街128号",
  headerAddress: "浙江省杭州市临安区石镜街128号",
  phone: "15067176777",
  phoneDisplay: "150 6717 6777",
  latitude: 30.22829,
  longitude: 119.72959,
  coverImage: headerCover,
  mapZoom: 17,
  amapMarkerUrl:
    "https://uri.amap.com/marker?position=119.72959,30.22829&name=%E7%A5%A5%E7%9B%88%E7%BE%8A%E8%82%89%E7%82%89&src=haoyouji&coordinate=gaode&callnative=1",
  amapNavigationUrl:
    "https://uri.amap.com/navigation?to=119.72959,30.22829,%E7%A5%A5%E7%9B%88%E7%BE%8A%E8%82%89%E7%82%89&mode=car&policy=1&src=haoyouji&coordinate=gaode&callnative=1",
} as const;
