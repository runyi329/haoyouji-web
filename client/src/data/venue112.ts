import headerCover from "@/assets/ledger-cover/header-112.jpg";

/**
 * 112 号“海上映像旅拍摄影中心”门店资料，只用于该账本的地址页，不影响其他账本。
 */
export const VENUE_112 = {
  ledgerId: 112,
  name: "海上映像旅拍摄影中心",
  subtitle: "民族服饰旅拍 · 写真 · 化妆造型",
  address: "海南省陵水黎族自治县英州镇赤岭西堤路（赤岭小学西南方向60米）",
  headerAddress: "海南省陵水黎族自治县英州镇赤岭西堤路",
  latitude: 18.38459,
  longitude: 109.82239,
  coverImage: headerCover,
  mapZoom: 17,
  amapMarkerUrl:
    "https://uri.amap.com/marker?position=109.82239,18.38459&name=%E6%B5%B7%E4%B8%8A%E6%98%A0%E5%83%8F%E6%97%85%E6%8B%8D%E6%91%84%E5%BD%B1%E4%B8%AD%E5%BF%83&src=haoyouji&coordinate=gaode&callnative=1",
  amapNavigationUrl:
    "https://uri.amap.com/navigation?to=109.82239,18.38459,%E6%B5%B7%E4%B8%8A%E6%98%A0%E5%83%8F%E6%97%85%E6%8B%8D%E6%91%84%E5%BD%B1%E4%B8%AD%E5%BF%83&mode=car&policy=1&src=haoyouji&coordinate=gaode&callnative=1",
} as const;
