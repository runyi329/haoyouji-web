export type MibanOfficialCardVisual = {
  image: string;
  sourceImage: string;
  sourceUrl: string;
  crop: [number, number, number, number];
  background: string;
  blend?: "multiply";
};

/** Only list-card photography: no changes to official detail posters or claims. */
export const mibanOfficialCardVisuals: Record<string, MibanOfficialCardVisual> = {
  "nuskin-official-1": {
    image: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/limited-local-v2/a063877c5fea68f85db0-480w-q80.webp",
    sourceImage: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/limited-local-v2/fc9055370a20108670cf-720w-q80.webp",
    sourceUrl: "https://img.cn.nuskin.com/supplychain-prod/undefined/6X4HW6iEpZ.jpg",
    crop: [98, 405, 658, 1105],
    background: "#DCE7EF",
  },
  "nuskin-official-2": {
    image: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/limited-local-v2/8370d64b20ec4cb99b3a-480w-q80.webp",
    sourceImage: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/limited-local-v2/7acdcc601ec63b8a72cf-1080w-q80.webp",
    sourceUrl: "https://img.cn.nuskin.com/supplychain-prod/undefined/rZzEdwFjmw.jpg",
    crop: [134, 360, 966, 1400],
    background: "#ECF4F9",
  },
  "nuskin-official-3": {
    image: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/limited-local-v2/22302673c2deff1c2b58-480w-q80.webp",
    sourceImage: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/limited-local-v2/6dcd2ad59761ceffe692-1080w-q80.webp",
    sourceUrl: "https://img.cn.nuskin.com/supplychain-prod/undefined/R7eJQEAPKa.jpg",
    crop: [440, 620, 1280, 1670],
    background: "#FFF0B9",
  },
  "nuskin-official-4": {
    image: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/limited-local-v2/fb305c4416626861c481-480w-q80.webp",
    sourceImage: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/limited-local-v2/a8350a92bfb596e8cc80-1080w-q80.webp",
    sourceUrl: "https://img.cn.nuskin.com/supplychain-prod/release/F4SyCsmMXn.jpg",
    crop: [500, 60, 4020, 4460],
    background: "#D9EEF3",
  },
  "nuskin-official-5": {
    image: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/limited-local-v2/d165d05f8c31dc9b2650-480w-q80.webp",
    sourceImage: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/limited-local-v2/baf10aee53e79f7feabc-1080w-q80.webp",
    sourceUrl: "https://china.nuskin.com/content/dam/ns-zh/images/product/cn/supplychain-prod/release/Bf37GXCttx.jpg",
    crop: [390, 185, 1990, 2185],
    background: "#FFF0DC",
    blend: "multiply",
  },




  // BEGIN MARYKAY AMWAY IMMERSIVE V5
  "marykay-official-1": {
    "image": "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/limited-local-v2/48f00e81dbe533734a65-480w-q80.webp",
    "sourceImage": "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/limited-local-v2/baa3e5cb731fb672f0a8-1080w-q80.webp",
    "sourceUrl": "https://community-s3-website.marykay.com.cn/mybizcn/PROD/ProductResource/20250326171438_805.jpg",
    "crop": [
      290,
      286,
      990,
      1161
    ],
    "background": "#0F0210"
  },
  "marykay-official-2": {
    "image": "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/limited-local-v2/fe3e1666ee67a16aa976-480w-q80.webp",
    "sourceImage": "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/limited-local-v2/59b774af8b18edb25c9f-1080w-q80.webp",
    "sourceUrl": "https://community-s3.marykay.com.cn/PROD/MyBizIntouch_Content_Cms/ProductResource/20230711153909_529.jpg",
    "crop": [
      339,
      220,
      939,
      970
    ],
    "background": "#31154F"
  },
  "marykay-official-3": {
    "image": "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/limited-local-v2/ea87e80d305d62235151-480w-q80.webp",
    "sourceImage": "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/limited-local-v2/8a8f288d4c62722822c5-720w-q80.webp",
    "sourceUrl": "https://community-s3.marykay.com.cn/PROD/MyBizIntouch_Content_Cms/ProductResource/20230822143338_917.jpg",
    "crop": [
      76,
      200,
      676,
      950
    ],
    "background": "#4C395A"
  },
  "marykay-official-4": {
    "image": "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/limited-local-v2/c78a59d4d7d556d97184-480w-q80.webp",
    "sourceImage": "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/limited-local-v2/e7a71f48e46cb53563d1-720w-q80.webp",
    "sourceUrl": "https://community-s3-website.marykay.com.cn/mybizcn/PROD/ProductResource/20250624154605_662.jpg",
    "crop": [
      87,
      400,
      663,
      1120
    ],
    "background": "#CCC6D4"
  },
  "marykay-official-5": {
    "image": "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/limited-local-v2/41687c08fc7b1dfb0b2b-480w-q80.webp",
    "sourceImage": "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/limited-local-v2/a680593bb99f2a5ba57b-720w-q80.webp",
    "sourceUrl": "https://community-s3.marykay.com.cn/PROD/MyBizIntouch_Content_Cms/ProductResource/20230822141135_72.jpg",
    "crop": [
      5,
      175,
      745,
      1100
    ],
    "background": "#6B4E86"
  },
  "amway-official-1": {
    "image": "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/limited-local-v2/75ef01698a74dcee087e-480w-q80.webp",
    "sourceImage": "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/limited-local-v2/cf3c848f6962d90a38ab-720w-q80.webp",
    "sourceUrl": "https://cc-cdn.amway.com.cn/ContentCenter/prod/assets/2023-05-08/20230508163504bx3yp3SmM4HeHe6XhfRKzXbXbYz3mhbN.jpg",
    "crop": [
      3,
      505,
      747,
      1435
    ],
    "background": "#E6F3FB"
  },
  "amway-official-2": {
    "image": "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/limited-local-v2/710f1bafe5a4f3782c75-480w-q80.webp",
    "sourceImage": "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/limited-local-v2/2eccddf04b39eaa26d52-1080w-q72.webp",
    "sourceUrl": "https://resources.amway.com.cn/product/1735611780640/12.27雅蜜身体乳详情页_01.jpg",
    "crop": [
      0,
      590,
      1100,
      1965
    ],
    "background": "#091603"
  },
  "amway-official-3": {
    "image": "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/limited-local-v2/c1c5b0effbb7b4e40c91-480w-q80.webp",
    "sourceImage": "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/limited-local-v2/520d77297cbd13d3a2d6-1080w-q80.webp",
    "sourceUrl": "https://cc-cdn.amway.com.cn/ContentCenter/prod/assets/2026-06-25/20260625142405DhxchfhtAQAYAWRpZAHx7aDeGXHDWjA5.jpg",
    "crop": [
      75,
      0,
      1075,
      1250
    ],
    "background": "#F5FAFD"
  },
  "amway-official-4": {
    "image": "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/limited-local-v2/45e1203db28a36e4e80b-480w-q80.webp",
    "sourceImage": "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/limited-local-v2/53b3e6e078b307ffbf82-1080w-q80.webp",
    "sourceUrl": "https://resources.amway.com.cn/product/1769578267609/11_%E7%9C%8B%E5%9B%BE%E7%8E%8B.jpg",
    "crop": [
      202,
      400,
      906,
      1280
    ],
    "background": "#FDFCF7"
  },
  "amway-official-5": {
    "image": "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/limited-local-v2/2c52fb081625d57ede72-480w-q80.webp",
    "sourceImage": "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/limited-local-v2/d78384cd024f2ddd870d-1080w-q64.webp",
    "sourceUrl": "https://cc-cdn.amway.com.cn/ContentCenter/prod/assets/2023-12-08/20231208215905GH3WKK44pP7p6bSRTdA3wXNEMRFs48pp.jpg",
    "crop": [
      376,
      1010,
      944,
      1720
    ],
    "background": "#2D4818"
  },
  // END MARYKAY AMWAY IMMERSIVE V5

};

export const getMibanOfficialCardVisual = (key: string) => mibanOfficialCardVisuals[key];
