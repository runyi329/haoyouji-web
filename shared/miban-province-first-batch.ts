// 全国省份精选第一批：先定特色，再做商品。
// 每省只设 1 款主打，另列 2 款本批同看；图片为选品与陈列示意，
// 包装、规格和正式售价以实际商品页及发货为准。

export type MibanProvinceBatchHighlight = Readonly<{
  label: string;
  text: string;
}>;

export type MibanProvinceBatchStory = Readonly<{
  title: string;
  paragraphs: readonly string[];
}>;

export type MibanProvinceBatchSecondary = Readonly<{
  name: string;
  city: string;
  line: string;
}>;

export type MibanProvinceBatchFeature = Readonly<{
  slug: string;
  eyebrow: string;
  heroTitle: readonly [string, string];
  heroIntro: string;
  productName: string;
  productSubtitle: string;
  productCategory: string;
  city: string;
  image: string;
  imageAlt: string;
  priceLabel: string;
  priceNote: string;
  specs: readonly string[];
  highlights: readonly MibanProvinceBatchHighlight[];
  story: readonly MibanProvinceBatchStory[];
  detailRows: readonly { label: string; value: string }[];
  secondary: readonly MibanProvinceBatchSecondary[];
  source: Readonly<{ title: string; url: string }>;
  existingDetailPath?: string;
}>;

const COS = "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/provinces";

export const mibanProvinceFirstBatch: readonly MibanProvinceBatchFeature[] = [
  {
    slug: "guangxi",
    eyebrow: "八桂山海",
    heroTitle: ["北部湾的鲜", "一味的本真"],
    heroIntro: "广西的海味，不靠重调味。北部湾的干贝瑶柱，渔民自晒、手工挑选；鲜香甘爽，肉丝分明，煲粥、蒸蛋、炖汤都合适。",
    productName: "干贝瑶柱",
    productSubtitle: "广西北海 · 北部湾 · 大中小三档 · 150g/份",
    productCategory: "海味干货",
    city: "广西北海 · 北部湾",
    image: `${COS}/guangxi/v1/feature-main.webp`,
    imageAlt: "广西北海干贝瑶柱主视觉，大粒瑶柱盛放在深色木桌上，呈现自然琥珀色泽与清晰肉丝。",
    priceLabel: "¥100",
    priceNote: "演示价 · 大中小三档同价 · 每份150g",
    specs: ["大粒 40-60 头/斤", "中粒 80-120 头/斤", "小粒 200-500 头/斤"],
    highlights: [
      { label: "鲜香甘爽", text: "淡干不糖干，保留瑶柱本身的鲜甜与海味，不靠重调味遮味。" },
      { label: "肉丝分明", text: "大粒瑶柱纤维清晰，泡发后仍有咬感，适合整粒蒸、炖或入粥。" },
      { label: "手工挑选", text: "按颗粒大小分档，剔除碎粒与杂质；包装和规格以实际发货为准。" },
    ],
    story: [
      {
        title: "从一只扇贝，到一粒瑶柱",
        paragraphs: [
          "瑶柱是扇贝的闭壳肌。扇贝开壳后，取出去除裙边和内脏的圆柱形肌肉，清洗、煮制定型，再摊开晾晒，才有我们熟悉的干贝。",
          "北海北部湾的渔民把当天收来的扇贝及时开壳取柱，再靠海风和日头慢慢收干水分。淡干不糖干，颜色自然，闻起来是海味而不是糖味。",
        ],
      },
      {
        title: "北海的晒场，海风里的鲜",
        paragraphs: [
          "广西合浦、北海一带临北部湾，海产加工是当地日常。干贝不是越白越好：自然晒干的瑶柱多呈浅金到琥珀色，表面有细密纹理，泡发后汤色清亮。",
          "我们首批只选大中小三档，同价销售。大粒适合宴客和整粒炖汤，中粒适合蒸蛋、炒饭，小粒更适合煲粥提鲜。",
        ],
      },
    ],
    detailRows: [
      { label: "品名", value: "干贝瑶柱" },
      { label: "产地", value: "广西北海 · 北部湾" },
      { label: "规格", value: "大粒、中粒、小粒；150g/份" },
      { label: "工艺", value: "渔民自晒、淡干不糖干；野生或养殖以实际批次为准" },
      { label: "保存", value: "阴凉干燥处密封保存，开封后建议冷藏" },
      { label: "吃法", value: "清水泡发约2-4小时；煲粥、蒸蛋、炖汤、炒饭" },
    ],
    secondary: [
      { name: "横州茉莉花茶", city: "南宁市横州市", line: "地理标志产区，窨制花香清雅，适合日常饮用与礼赠。" },
      { name: "六堡茶", city: "梧州市苍梧县六堡镇", line: "山地茶园与陈化工艺，茶汤温润，适合自饮和送礼。" },
    ],
    source: { title: "广西北海市人民政府", url: "https://www.beihai.gov.cn/" },
    existingDetailPath: "/miban-jianghai/ganbei.html",
  },
  {
    slug: "yunnan",
    eyebrow: "云岭山珍",
    heroTitle: ["高黎贡山的晨雾", "一杯保山小粒"],
    heroIntro: "云南保山的小粒咖啡，种在怒江干热河谷与高海拔山地之间。昼夜温差大，咖啡樱桃成熟慢，杯里是明亮的果酸和坚果、焦糖的甜。",
    productName: "保山小粒咖啡",
    productSubtitle: "云南保山 · 焙炒豆 / 挂耳 · 高海拔山地",
    productCategory: "咖啡",
    city: "云南保山 · 隆阳区",
    image: `${COS}/yunnan/v1/feature-main.webp`,
    imageAlt: "云南保山小粒咖啡主视觉，烘焙咖啡豆、手冲分享壶与咖啡花置于木桌，窗外是晨雾中的山地咖啡园。",
    priceLabel: "待核价",
    priceNote: "首批选品 · 焙炒豆与挂耳规格确认后公布",
    specs: ["焙炒豆 250g", "挂耳 10 包", "礼盒装"],
    highlights: [
      { label: "高海拔山地", text: "保山潞江坝一带是云南小粒咖啡的传统产区，山地昼夜温差让咖啡樱桃慢慢成熟。" },
      { label: "坚果与焦糖", text: "中深烘焙下，杯中常见坚果、可可与焦糖调性，酸质明亮但不尖。" },
      { label: "小批次新鲜烘焙", text: "首批优先小批次烘焙与充氮/单向排气包装，具体烘焙日期以商品页为准。" },
    ],
    story: [
      {
        title: "怒江边的咖啡园",
        paragraphs: [
          "保山小粒咖啡的核心产区在隆阳区潞江坝一带，怒江干热河谷与高黎贡山形成明显的立体气候。白天日照足，夜里降温快，咖啡樱桃成熟慢，风味物质积累得更充分。",
          "云南小粒咖啡是阿拉比卡种的地方称呼，不等同于某一个单一品种。首批以可追溯庄园或合作社的批次为准，杯测后再定烘焙曲线。",
        ],
      },
      {
        title: "从樱桃到杯中",
        paragraphs: [
          "咖啡樱桃采摘后，经水洗或日晒处理、脱壳、分级，再烘焙。水洗批次通常更干净、酸质更清晰；日晒批次果香更足。两种处理各有风格，首批以实际批次标示为准。",
          "建议手冲或挂耳冲泡，水温约90-93摄氏度，粉水比约1:15。开袋后密封避光，尽量在烘焙后一个月内喝完。",
        ],
      },
    ],
    detailRows: [
      { label: "品名", value: "保山小粒咖啡" },
      { label: "产地", value: "云南省保山市隆阳区" },
      { label: "品种", value: "阿拉比卡种；具体品种以批次标示为准" },
      { label: "处理", value: "水洗或日晒，以实际批次为准" },
      { label: "烘焙", value: "中深烘焙；小批次新鲜烘焙" },
      { label: "保存", value: "密封、避光、阴凉干燥；开袋后尽快饮用" },
    ],
    secondary: [
      { name: "普洱茶", city: "普洱市", line: "熟茶温润，适合日常煮饮；原料产区与批次以商品页为准。" },
      { name: "宣威火腿", city: "曲靖市宣威市", line: "云南传统腌腊风味，熟制切片更适合常温寄递与家常入菜。" },
    ],
    source: { title: "保山市人民政府", url: "https://www.baoshan.gov.cn/info/14406/9511104.htm" },
  },
  {
    slug: "xinjiang",
    eyebrow: "天山南北",
    heroTitle: ["晾房里的风", "把葡萄慢慢吹甜"],
    heroIntro: "吐鲁番的葡萄干，靠晾房的干热风慢慢阴干，不靠糖渍。颗粒饱满，果香浓，酸甜有层次；抓一把当零食，也适合做抓饭、面包和酸奶。",
    productName: "吐鲁番葡萄干",
    productSubtitle: "新疆吐鲁番 · 晾房阴干 · 单一品种 / 混合礼盒",
    productCategory: "干果",
    city: "新疆吐鲁番",
    image: `${COS}/xinjiang/v1/feature-main.webp`,
    imageAlt: "新疆吐鲁番葡萄干主视觉，琥珀色葡萄干盛在陶碗中，背景是传统葡萄晾房木格栅与暖色阳光。",
    priceLabel: "待核价",
    priceNote: "首批选品 · 品种与净含量确认后公布",
    specs: ["无核白 250g", "混合品种 250g", "礼盒装"],
    highlights: [
      { label: "晾房阴干", text: "吐鲁番传统晾房用土坯花格墙通风，葡萄在荫凉处慢慢失水，颜色和果香保留得更好。" },
      { label: "自然酸甜", text: "不额外糖渍，甜味来自葡萄本身；不同品种有青绿、琥珀、紫黑等自然色泽。" },
      { label: "颗粒饱满", text: "优选肉厚、无核或小核品种，入口有嚼劲，不干硬、不粘牙。" },
    ],
    story: [
      {
        title: "火洲里的晾房",
        paragraphs: [
          "吐鲁番盆地夏季干热、昼夜温差大，是葡萄生长的天然温室。当地传统的葡萄晾房用土坯砌出花格墙，把一串串葡萄挂在木架上，靠穿堂风自然阴干。",
          "阴干比暴晒更慢，也更考验天气。温度太高容易发硬，湿度太大又容易返潮，所以晾房要通风、避雨，还要有人每天查看。",
        ],
      },
      {
        title: "一把葡萄干，几种吃法",
        paragraphs: [
          "无核白颗粒偏青绿，甜度高、酸度低；红香妃、黑加仑等品种颜色更深，果香更浓。首批可做单一品种，也可做混合礼盒，具体以商品页标示为准。",
          "直接当零食之外，葡萄干也常放进抓饭、馕、面包、酸奶和沙拉里。开袋后密封防潮，阴凉处保存。",
        ],
      },
    ],
    detailRows: [
      { label: "品名", value: "吐鲁番葡萄干" },
      { label: "产地", value: "新疆吐鲁番市" },
      { label: "品种", value: "无核白 / 红香妃 / 黑加仑等，以包装标示为准" },
      { label: "工艺", value: "晾房自然阴干，不额外糖渍" },
      { label: "规格", value: "250g、500g、礼盒装" },
      { label: "保存", value: "密封防潮，阴凉干燥处保存" },
    ],
    secondary: [
      { name: "和田薄皮核桃", city: "和田地区", line: "壳薄、仁香，适合日常坚果与礼盒组合。" },
      { name: "伽师新梅干", city: "喀什地区伽师县", line: "西梅原料产地，酸甜适口，适合做零食与早餐搭配。" },
    ],
    source: { title: "吐鲁番市人民政府", url: "https://www.tlf.gov.cn/tlfs/c106311/202103/699db5ad210647be8458c97ca20121f8.shtml" },
  },
  {
    slug: "sichuan",
    eyebrow: "天府百味",
    heroTitle: ["郫都的晒场", "一缸豆瓣慢慢红"],
    heroIntro: "四川的底味，常常从一勺郫县豆瓣开始。蚕豆、辣椒和盐，靠日晒夜露慢慢发酵；红亮、醇厚，炒回锅肉、烧鱼、做麻婆豆腐都少不了。",
    productName: "郫县豆瓣",
    productSubtitle: "四川成都郫都区 · 传统发酵 · 小规格复购装",
    productCategory: "发酵调味",
    city: "四川成都 · 郫都区",
    image: `${COS}/sichuan/v1/feature-main.webp`,
    imageAlt: "四川郫县豆瓣主视觉，红褐色豆瓣酱盛在粗陶浅碟中，旁置干辣椒、蚕豆与竹制翻晒工具。",
    priceLabel: "待核价",
    priceNote: "首批选品 · 年份、净含量与包装确认后公布",
    specs: ["200g 袋装", "500g 瓶装", "三年陈酿礼盒"],
    highlights: [
      { label: "日晒夜露", text: "传统豆瓣靠晒场自然发酵，白天晒太阳、夜里接露水，慢慢转红、转香。" },
      { label: "红亮醇厚", text: "蚕豆与辣椒发酵后形成红褐色，油润有颗粒，不是靠色素调出来的红。" },
      { label: "家常高频", text: "炒回锅肉、烧鱼、麻婆豆腐、拌面都能用，小规格更适合日常复购。" },
    ],
    story: [
      {
        title: "一缸豆瓣的四季",
        paragraphs: [
          "郫县豆瓣以蚕豆、辣椒和盐为主要原料，传统工艺要经过制瓣、制椒、发酵、翻晒、露晒等步骤。晒场里的陶缸白天晒太阳，夜里接露水，靠时间和微生物慢慢把豆香、椒香和酱香揉在一起。",
          "法规对传统发酵型豆瓣的主要原料和发酵时间有明确要求。首批只选标签、执行标准和发酵年份清楚的商品，不用“年份越久越好”做绝对承诺。",
        ],
      },
      {
        title: "川菜的底味",
        paragraphs: [
          "豆瓣下锅要先炒香、炒出红油，再放其他食材。回锅肉、麻婆豆腐、豆瓣鱼、干煸四季豆，都靠这一勺红亮的底味。",
          "开封后冷藏，取用时用干净干燥的勺子，避免生水和油污。瓶装适合家庭常备，小袋装更适合一次用完。",
        ],
      },
    ],
    detailRows: [
      { label: "品名", value: "郫县豆瓣（传统发酵型）" },
      { label: "产地", value: "四川省成都市郫都区" },
      { label: "主要原料", value: "蚕豆、辣椒、盐" },
      { label: "工艺", value: "传统制瓣、制椒、发酵、翻晒、露晒" },
      { label: "规格", value: "200g、500g、礼盒装" },
      { label: "保存", value: "未开封阴凉干燥；开封后冷藏并尽快食用" },
    ],
    secondary: [
      { name: "宜宾芽菜", city: "宜宾市", line: "川南腌制风味，拌面、燃面、炒饭都好用。" },
      { name: "蒙顶山茶", city: "雅安市名山区", line: "蒙顶山春茶，甘露、黄芽等品类，适合日常与礼赠。" },
    ],
    source: { title: "成都市郫县豆瓣产业发展促进办法", url: "https://www.moj.gov.cn/pub/sfbgw/flfggz/flfggzdfzwgz/202505/t20250509_518954.html" },
  },
  {
    slug: "zhejiang",
    eyebrow: "钱塘风物",
    heroTitle: ["西湖边的茶山", "一口春天的豆香"],
    heroIntro: "西湖龙井的春天，从一口锅开始。鲜叶摊青、杀青、回潮、辉锅，靠手掌在热锅里压出扁平光滑的叶片。茶汤清绿，豆香、栗香都在。",
    productName: "西湖龙井",
    productSubtitle: "浙江杭州西湖区 · 明前 / 雨前 · 小罐装",
    productCategory: "绿茶",
    city: "浙江杭州 · 西湖区",
    image: `${COS}/zhejiang/v1/feature-main.webp`,
    imageAlt: "浙江西湖龙井主视觉，扁平绿茶盛在竹筛中，白瓷盖碗冲泡，窗外是西湖茶山与晨雾。",
    priceLabel: "待核价",
    priceNote: "首批选品 · 采摘批次、等级与净含量确认后公布",
    specs: ["明前小罐 50g", "雨前小罐 100g", "双罐礼盒"],
    highlights: [
      { label: "扁平光滑", text: "龙井靠炒制压扁，叶片扁平挺直，不是揉成卷曲的珠茶。" },
      { label: "豆香清雅", text: "优质西湖龙井常有豆香、栗香或清香，茶汤清绿明亮，滋味鲜爽。" },
      { label: "核心产区可追溯", text: "首批只选能提供西湖产区证明、采摘批次和等级信息的货源。" },
    ],
    story: [
      {
        title: "一口锅，炒出春天的形状",
        paragraphs: [
          "西湖龙井属于炒青绿茶。鲜叶采摘后要摊青，让水分和青气散掉一部分；再高温杀青，随后回潮、辉锅，在锅里用手掌压、推、扣、甩，把茶叶压成扁平光滑的形状。",
          "明前茶采于清明前，芽叶细嫩，产量少；雨前茶采于谷雨前，滋味更浓，耐泡度更好。两个批次各有风格，首批都会标明采摘时间和等级。",
        ],
      },
      {
        title: "怎么泡，才不辜负这一口鲜",
        paragraphs: [
          "建议用玻璃杯或白瓷盖碗，水温约80-85摄氏度，茶水比约1:50。先倒少量水润茶，再高冲注水，看叶片慢慢舒展。",
          "绿茶不宜久闷。开封后密封、避光、防潮，最好冷藏保存；从冰箱取出后先回温再开罐，避免冷凝水打湿茶叶。",
        ],
      },
    ],
    detailRows: [
      { label: "品名", value: "西湖龙井茶" },
      { label: "产地", value: "浙江省杭州市西湖区" },
      { label: "品类", value: "炒青绿茶" },
      { label: "采摘", value: "明前 / 雨前，以包装标示为准" },
      { label: "规格", value: "50g、100g、双罐礼盒" },
      { label: "保存", value: "密封、避光、防潮；建议冷藏" },
    ],
    secondary: [
      { name: "绍兴黄酒", city: "绍兴市", line: "地理标志产品，秋冬温饮、烹饪入菜都合适。" },
      { name: "金华火腿", city: "金华市", line: "传统腌腊工艺，熟制切片更适合家常与礼赠。" },
    ],
    source: { title: "农业农村部：数字赋能擦亮西湖龙井金字招牌", url: "https://jgs.moa.gov.cn/gzjb/202301/t20230131_6419547.htm" },
  },
  {
    slug: "heilongjiang",
    eyebrow: "黑土粮仓",
    heroTitle: ["黑土地的一年一熟", "一碗新米的甜"],
    heroIntro: "五常大米的好，不在包装，在米饭本身。黑土地、一年一熟、昼夜温差大，新米煮出来油亮、软糯，冷饭也不容易回生。",
    productName: "五常大米",
    productSubtitle: "黑龙江哈尔滨五常市 · 稻花香2号 · 小规格精米",
    productCategory: "大米",
    city: "黑龙江哈尔滨 · 五常市",
    image: `${COS}/heilongjiang/v1/feature-main.webp`,
    imageAlt: "黑龙江五常大米主视觉，白瓷碗盛新蒸米饭冒热气，旁置稻穗、米袋与木饭勺，窗外是雪后稻田。",
    priceLabel: "待核价",
    priceNote: "首批选品 · 新米批次与净含量确认后公布",
    specs: ["2.5kg 真空装", "5kg 真空装", "新米礼盒"],
    highlights: [
      { label: "一年一熟", text: "东北黑土地冬季寒冷，水稻一年只种一季，生长期长，米粒灌浆更充分。" },
      { label: "稻花香2号", text: "五常主栽品种之一，米粒细长，蒸煮后有明显的米香，口感软糯有弹性。" },
      { label: "新米油亮", text: "新米煮饭油亮、颗粒分明，冷饭不易回生；陈米则容易发干、发柴。" },
    ],
    story: [
      {
        title: "黑土地里的一年一熟",
        paragraphs: [
          "五常市位于黑龙江省南部，拉林河、牤牛河冲积形成的黑土肥沃，冬季漫长寒冷，水稻一年只种一季。春季插秧，秋季收割，生长期比南方双季稻长得多。",
          "稻花香2号是当地主栽品种之一，米粒细长，蒸煮后米香明显、口感软糯。首批只选当季新米，标注收割年份和加工日期，不用陈米冒充新米。",
        ],
      },
      {
        title: "一碗好米饭，水米比例要对",
        paragraphs: [
          "新米含水量高，煮饭时水可以略少一些。建议米水比约1:1.1到1:1.2，先淘洗一到两次，浸泡20分钟再煮，煮好后焖10分钟再开盖。",
          "五常大米适合白米饭、寿司饭、粥和炒饭。开袋后密封防潮，放在阴凉干燥处；夏天建议冷藏，避免生虫。",
        ],
      },
    ],
    detailRows: [
      { label: "品名", value: "五常大米（小规格精米）" },
      { label: "产地", value: "黑龙江省哈尔滨市五常市" },
      { label: "品种", value: "稻花香2号，以包装标示为准" },
      { label: "种植", value: "一年一熟，黑土地种植" },
      { label: "规格", value: "2.5kg、5kg、新米礼盒" },
      { label: "保存", value: "密封、阴凉、干燥、避光；夏季建议冷藏" },
    ],
    secondary: [
      { name: "克东腐乳", city: "齐齐哈尔市克东县", line: "地方传统发酵风味，佐粥、拌饭、入菜都合适。" },
      { name: "东宁黑木耳", city: "牡丹江市东宁市", line: "地理标志产区，干制耐存，泡发后凉拌、炒菜皆宜。" },
    ],
    source: { title: "五常市人民政府：稻香五常", url: "https://www.hljwch.gov.cn/hebwcs/c112317/202502/c01_1044752.shtml" },
  },
] as const;

export const MIBAN_PROVINCE_FIRST_BATCH_SLUGS = mibanProvinceFirstBatch.map(item => item.slug);

export function getMibanProvinceFirstBatch(slug: string): MibanProvinceBatchFeature | undefined {
  return mibanProvinceFirstBatch.find(item => item.slug === slug);
}
