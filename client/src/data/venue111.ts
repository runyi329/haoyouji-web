const headerCover =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/venue-covers/1797845225687-yeeqcurry-header-wide_c.jpg";

/**
 * 111 号“一起汤咖喱”定制账本的线下门店资料。
 * 该资料只用于 111 号账本的地址页，不影响其他账本。
 */
export const VENUE_111 = {
  ledgerId: 111,
  name: "一起汤咖喱",
  subtitle: "日式汤咖喱 · 饮品 · 甜点",
  address: "广东省惠州市惠城区南坛路2-2号",
  headerAddress: "广东省惠州市惠城区南坛路2-2号",
  latitude: 23.080194,
  longitude: 114.403878,
  coverImage: headerCover,
  mapZoom: 17,
  amapMarkerUrl:
    "https://uri.amap.com/marker?position=114.403878,23.080194&name=%E4%B8%80%E8%B5%B7%E6%B1%A4%E5%92%96%E5%96%B1&src=haoyouji&coordinate=gaode&callnative=1",
  amapNavigationUrl:
    "https://uri.amap.com/navigation?to=114.403878,23.080194,%E4%B8%80%E8%B5%B7%E6%B1%A4%E5%92%96%E5%96%B1&mode=car&policy=1&src=haoyouji&coordinate=gaode&callnative=1",
} as const;
