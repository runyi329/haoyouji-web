// 新疆精选：按“草原牛羊肉、火洲瓜果、坚果干果、主食点心”四组做完整选品。
// 图片为选品与陈列示意，包装、规格、价格以正式商品页及实际发货为准。

export type MibanXinjiangGroupKey = "pasture" | "fruit" | "nut" | "staple";

export type MibanXinjiangHighlight = Readonly<{
  label: string;
  text: string;
}>;

export type MibanXinjiangStory = Readonly<{
  title: string;
  paragraphs: readonly string[];
}>;

export type MibanXinjiangProduct = Readonly<{
  slug: string;
  name: string;
  category: string;
  group: MibanXinjiangGroupKey;
  origin: string;
  originShort: string;
  subtitle: string;
  intro: string;
  image: string;
  imageAlt: string;
  priceLabel: string;
  priceNote: string;
  specs: readonly string[];
  tags: readonly string[];
  highlights: readonly MibanXinjiangHighlight[];
  story: readonly MibanXinjiangStory[];
  detailRows: readonly { label: string; value: string }[];
  source: Readonly<{ title: string; url: string }>;
}>;

export const mibanXinjiangGroups: readonly {
  key: MibanXinjiangGroupKey;
  index: string;
  title: string;
  subtitle: string;
  intro: string;
}[] = [
  {
    key: "pasture",
    index: "01",
    title: "草原牛羊肉",
    subtitle: "阿勒泰 · 伊犁",
    intro: "阿尔泰山前的羊群、伊犁河谷的褐牛。先看产地和部位，再决定清炖、手抓还是烤。",
  },
  {
    key: "fruit",
    index: "02",
    title: "火洲瓜果",
    subtitle: "吐鲁番 · 库尔勒 · 阿克苏 · 哈密 · 若羌 · 伽师 · 阿图什",
    intro: "从晾房里的葡萄干，到孔雀河边的香梨、天山南麓的冰糖心苹果。新疆的甜，不只一种。",
  },
  {
    key: "nut",
    index: "03",
    title: "坚果与干果",
    subtitle: "和田 · 喀什 · 精河",
    intro: "薄皮核桃、巴旦木、精河枸杞。原味、少调味，先把原料本身的味道做好。",
  },
  {
    key: "staple",
    index: "04",
    title: "主食与点心",
    subtitle: "喀什 · 伊犁",
    intro: "馕坑里烤出的馕、压紧切块的玛仁糖、牧区酸奶做成的奶疙瘩。能当主食，也能配茶。",
  },
];

const COS = "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/provinces/xinjiang/products/v1";

export const mibanXinjiangProducts: readonly MibanXinjiangProduct[] = [
  {
    slug: "altay-mutton",
    name: "阿勒泰大尾羊",
    category: "草原羊肉",
    group: "pasture",
    origin: "新疆阿勒泰 · 阿尔泰山前草原",
    originShort: "阿勒泰",
    subtitle: "草原放牧 · 脂香不膻 · 适合手抓、清炖与烤串",
    intro: "阿勒泰大尾羊在阿尔泰山前草原放牧，尾巴储脂、肉质紧实。清炖能喝到奶白色的汤，烤串则脂香更足。",
    image: `${COS}/altay-mutton.webp`,
    imageAlt: "阿勒泰大尾羊主视觉，带脂羊腿与羊排放在深色木板上，旁边是孜然、干辣椒与洋葱。",
    priceLabel: "待核价",
    priceNote: "首批选品 · 部位、切法与净含量确认后公布",
    specs: ["羊腿 / 羊排", "整羊分割", "真空冷链"],
    tags: ["草原放牧", "脂香不膻", "手抓 / 清炖"],
    highlights: [
      { label: "草原放牧", text: "阿勒泰大尾羊长期在阿尔泰山前草原放牧，运动量大，肌肉纤维紧实，脂肪集中在尾部。" },
      { label: "脂香不膻", text: "好的阿勒泰羊肉膻味轻，清炖后汤色奶白，脂香明显；烤串则外焦里嫩。" },
      { label: "按部位选", text: "羊腿适合手抓和烤，羊排适合清炖和煎，羊蝎子适合火锅；首批按部位分规格。" },
    ],
    story: [
      {
        title: "阿尔泰山前的羊群",
        paragraphs: [
          "阿勒泰地区位于新疆北部，阿尔泰山前草原水草丰茂，牧民有长期放牧大尾羊的传统。大尾羊的尾巴能储存脂肪，帮助羊群度过寒冷季节，也让肉带上一层独特的脂香。",
          "羊肉好不好，除了品种，还看月龄、放牧方式和屠宰后的排酸。首批只选能说清产地、月龄和分割部位的货源，不用“草原羊”三个字一概而论。",
        ],
      },
      {
        title: "清炖、手抓与烤串",
        paragraphs: [
          "阿勒泰羊肉适合清炖：冷水下锅，撇净浮沫，只放姜、葱和少量盐，煮到肉能轻松脱骨，汤色自然奶白。手抓肉则更看重原味，蘸盐或皮牙子汁即可。",
          "烤羊肉串要选带一点脂肪的部位，切块后先用洋葱水、盐和孜然腌一下，穿串后大火快烤，表面焦香、里面多汁。首批包装与切法以商品页标示为准。",
        ],
      },
    ],
    detailRows: [
      { label: "品名", value: "阿勒泰大尾羊" },
      { label: "产地", value: "新疆阿勒泰地区" },
      { label: "品种 / 月龄", value: "阿勒泰大尾羊；具体月龄以批次标示为准" },
      { label: "切法", value: "羊腿、羊排、羊蝎子等部位分割" },
      { label: "保存", value: "真空冷链；收到后按餐分装冷冻" },
      { label: "吃法", value: "清炖、手抓、烤串、火锅" },
    ],
    source: { title: "阿勒泰地区行政公署", url: "https://www.alt.gov.cn/" },
  },
  {
    slug: "ili-beef",
    name: "伊犁褐牛",
    category: "草原牛肉",
    group: "pasture",
    origin: "新疆伊犁 · 伊犁河谷",
    originShort: "伊犁",
    subtitle: "伊犁河谷 · 肉质细嫩 · 炖煮与煎烤皆宜",
    intro: "伊犁河谷水草丰足，褐牛体格结实、肉质细嫩。牛腩适合炖，牛肋条适合烤，里脊适合快炒。",
    image: `${COS}/ili-beef.webp`,
    imageAlt: "伊犁褐牛主视觉，带大理石纹的牛肉切块放在深色石板上，旁边是黑胡椒、大蒜与粗盐。",
    priceLabel: "待核价",
    priceNote: "首批选品 · 部位、切法与净含量确认后公布",
    specs: ["牛腩 / 牛肋条", "牛里脊", "真空冷链"],
    tags: ["伊犁河谷", "肉质细嫩", "炖煮 / 煎烤"],
    highlights: [
      { label: "河谷牧养", text: "伊犁河谷有天然草场和玉米、苜蓿种植基础，褐牛以舍饲与放牧结合为主，肉质细嫩。" },
      { label: "部位分明", text: "牛腩、牛肋条、牛里脊口感差别大，炖煮选腩，煎烤选肋条，快炒选里脊。" },
      { label: "排酸与冷链", text: "牛肉屠宰后需要排酸，冷链稳定才能保住汁水；首批优先能提供分割与冷链信息的货源。" },
    ],
    story: [
      {
        title: "伊犁河谷的牛",
        paragraphs: [
          "伊犁褐牛是伊犁河谷常见的兼用型牛种，体格结实、耐粗饲，在草原和农区都有分布。河谷气候湿润，草料充足，牛肉纤维较细，脂肪分布均匀。",
          "不同部位适合不同做法：牛腩筋多、适合慢炖；牛肋条肥瘦相间、适合烤；牛里脊嫩、适合快炒。首批按部位分规格，不把不同部位混成一个价格。",
        ],
      },
      {
        title: "炖一锅，或煎一块",
        paragraphs: [
          "牛腩冷水下锅焯水，和番茄、洋葱、土豆一起慢炖，汤汁浓稠；牛肋条切薄片，用盐、黑胡椒和孜然腌一下，大火煎到表面焦香。",
          "牛肉不要反复解冻。收到后按一餐分量分装冷冻，吃前提前放冷藏室解冻；煎之前把表面水分擦干，锅要够热，才能锁住汁水。",
        ],
      },
    ],
    detailRows: [
      { label: "品名", value: "伊犁褐牛" },
      { label: "产地", value: "新疆伊犁哈萨克自治州" },
      { label: "品种", value: "伊犁褐牛；具体血统以批次标示为准" },
      { label: "部位", value: "牛腩、牛肋条、牛里脊等" },
      { label: "保存", value: "真空冷链；收到后按餐分装冷冻" },
      { label: "吃法", value: "番茄牛腩、煎牛肋条、快炒牛里脊" },
    ],
    source: { title: "伊犁哈萨克自治州人民政府", url: "https://www.xjyl.gov.cn/" },
  },
  {
    slug: "turpan-raisins",
    name: "吐鲁番葡萄干",
    category: "火洲干果",
    group: "fruit",
    origin: "新疆吐鲁番 · 葡萄晾房",
    originShort: "吐鲁番",
    subtitle: "晾房阴干 · 无核白 / 红香妃 / 黑加仑 · 自然酸甜",
    intro: "吐鲁番的葡萄干靠晾房穿堂风慢慢阴干，不额外糖渍。无核白清甜，红香妃果香浓，黑加仑颜色深、酸度更明显。",
    image: `${COS}/turpan-raisins.webp`,
    imageAlt: "吐鲁番葡萄干主视觉，青绿、琥珀、紫黑三种葡萄干盛在陶碗中，旁边是新鲜葡萄与葡萄叶。",
    priceLabel: "待核价",
    priceNote: "首批选品 · 品种、净含量与礼盒形式确认后公布",
    specs: ["无核白 250g", "红香妃 250g", "混合礼盒"],
    tags: ["晾房阴干", "不糖渍", "三种品种"],
    highlights: [
      { label: "晾房阴干", text: "土坯花格墙通风避雨，葡萄串挂在木架上慢慢失水，颜色和果香保留得更好。" },
      { label: "自然酸甜", text: "甜味来自葡萄本身，不同品种有青绿、琥珀、紫黑等自然色泽，不靠色素。" },
      { label: "颗粒饱满", text: "优选肉厚品种，入口有嚼劲，不干硬、不粘牙；开袋后密封防潮。" },
    ],
    story: [
      {
        title: "火洲里的晾房",
        paragraphs: [
          "吐鲁番盆地夏季干热、昼夜温差大，是葡萄生长的天然温室。当地传统葡萄晾房用土坯砌出花格墙，把一串串葡萄挂在木架上，靠穿堂风自然阴干。",
          "阴干比暴晒慢，也更考验天气。温度太高容易发硬，湿度太大又容易返潮，所以晾房要通风、避雨，还要有人每天查看。",
        ],
      },
      {
        title: "一把葡萄干，几种吃法",
        paragraphs: [
          "无核白颗粒偏青绿，甜度高、酸度低；红香妃颜色偏琥珀，果香更浓；黑加仑颜色深，酸度更明显。首批可做单一品种，也可做混合礼盒。",
          "直接当零食之外，葡萄干也常放进抓饭、馕、面包、酸奶和沙拉里。开袋后密封防潮，阴凉处保存。",
        ],
      },
    ],
    detailRows: [
      { label: "品名", value: "吐鲁番葡萄干" },
      { label: "产地", value: "新疆吐鲁番市" },
      { label: "品种", value: "无核白、红香妃、黑加仑等，以包装标示为准" },
      { label: "工艺", value: "晾房自然阴干，不额外糖渍" },
      { label: "规格", value: "250g、500g、混合礼盒" },
      { label: "保存", value: "密封防潮，阴凉干燥处保存" },
    ],
    source: { title: "吐鲁番市人民政府", url: "https://www.tlf.gov.cn/" },
  },
  {
    slug: "korla-pear",
    name: "库尔勒香梨",
    category: "梨果",
    group: "fruit",
    origin: "新疆巴州 · 库尔勒孔雀河灌区",
    originShort: "库尔勒",
    subtitle: "孔雀河畔 · 皮薄多汁 · 香气清甜",
    intro: "库尔勒香梨个头不大，果皮薄、果肉细，成熟后带一点红晕。咬开汁水足，香气清甜，冷藏后更脆。",
    image: `${COS}/korla-pear.webp`,
    imageAlt: "库尔勒香梨主视觉，黄绿带红晕的香梨盛在柳编篮中，一只切开露出白色果肉，旁边是梨叶。",
    priceLabel: "待核价",
    priceNote: "首批选品 · 果径、等级与净重确认后公布",
    specs: ["特级果 5斤", "一级果 5斤", "礼盒装"],
    tags: ["皮薄多汁", "孔雀河畔", "清甜香气"],
    highlights: [
      { label: "小个头大汁水", text: "库尔勒香梨果形偏小，皮薄、核小，果肉细嫩，汁水足。" },
      { label: "孔雀河灌区", text: "库尔勒位于塔里木盆地北缘，孔雀河灌区光照足、昼夜温差大，梨果糖分积累充分。" },
      { label: "分级采摘", text: "首批按果径、糖度和外观分级，不用“特大果”模糊描述；冷藏后口感更脆。" },
    ],
    story: [
      {
        title: "孔雀河边的梨",
        paragraphs: [
          "库尔勒香梨是新疆巴音郭楞蒙古自治州的代表果品，核心产区在孔雀河灌区。这里日照时间长、昼夜温差大，梨果在生长后期积累糖分，成熟时果皮会带一层自然的红晕。",
          "香梨不是越大越好。特级果果形端正、果皮细，一级果个头略小但风味不减；首批会标明果径区间和采摘批次。",
        ],
      },
      {
        title: "怎么挑，怎么存",
        paragraphs: [
          "挑香梨先看果形是否端正，再看果皮有没有明显擦伤。香梨皮薄，轻微果锈不影响食用，但大面积黑斑要避开。",
          "收到后放冰箱冷藏，吃前取出回温十分钟，香气更明显。香梨也可以炖银耳、煮梨汤，但清甜香气最适合鲜食。",
        ],
      },
    ],
    detailRows: [
      { label: "品名", value: "库尔勒香梨" },
      { label: "产地", value: "新疆巴音郭楞蒙古自治州库尔勒市" },
      { label: "品种", value: "库尔勒香梨" },
      { label: "等级", value: "特级、一级，按果径与外观分级" },
      { label: "规格", value: "5斤装、礼盒装" },
      { label: "保存", value: "冷藏保存，吃前回温" },
    ],
    source: { title: "库尔勒市人民政府", url: "https://www.xjkel.gov.cn/" },
  },
  {
    slug: "aksu-apple",
    name: "阿克苏冰糖心苹果",
    category: "苹果",
    group: "fruit",
    origin: "新疆阿克苏 · 天山南麓",
    originShort: "阿克苏",
    subtitle: "天山雪水灌溉 · 果心半透明 · 脆甜多汁",
    intro: "阿克苏苹果生长在天山南麓，昼夜温差大，糖分在果心附近堆积，切开常能看到半透明的“冰糖心”。",
    image: `${COS}/aksu-apple.webp`,
    imageAlt: "阿克苏冰糖心苹果主视觉，深红色苹果放在木板上，一只切开露出半透明果心，旁边是苹果枝。",
    priceLabel: "待核价",
    priceNote: "首批选品 · 果径、等级与净重确认后公布",
    specs: ["果径 80-85mm", "果径 85-90mm", "礼盒装"],
    tags: ["冰糖心", "脆甜多汁", "天山雪水"],
    highlights: [
      { label: "冰糖心", text: "冰糖心是糖分在果心附近聚集形成的半透明现象，不是每个果子都有，也不能作为唯一甜度标准。" },
      { label: "昼夜温差", text: "阿克苏光照足、昼夜温差大，苹果糖分积累充分，果肉脆、汁水多。" },
      { label: "按果径分级", text: "首批按果径和外观分级，不用“个个冰糖心”做绝对承诺，以实际果子为准。" },
    ],
    story: [
      {
        title: "天山南麓的苹果",
        paragraphs: [
          "阿克苏位于天山南麓、塔里木盆地北缘，苹果产区依赖天山雪水灌溉。这里日照时间长、昼夜温差大，苹果在秋季成熟时糖分积累充分，果心附近常出现半透明的冰糖心。",
          "冰糖心是自然现象，受品种、成熟度和储存条件影响，不是每个苹果都有。首批按果径、色泽和糖度分级，切开后以实际果子为准。",
        ],
      },
      {
        title: "脆甜的吃法",
        paragraphs: [
          "阿克苏苹果适合鲜食，果肉脆、汁水多，切开后不容易很快氧化。也可以切片拌酸奶、烤苹果片，或者和胡萝卜一起榨汁。",
          "苹果怕闷热，收到后放阴凉处或冰箱冷藏。冰糖心苹果在低温下糖心更明显，但不要冷冻，冻伤后口感会变粉。",
        ],
      },
    ],
    detailRows: [
      { label: "品名", value: "阿克苏冰糖心苹果" },
      { label: "产地", value: "新疆阿克苏地区" },
      { label: "品种", value: "富士系；具体品种以批次标示为准" },
      { label: "等级", value: "按果径、色泽与糖度分级" },
      { label: "规格", value: "80-85mm、85-90mm、礼盒装" },
      { label: "保存", value: "阴凉处或冰箱冷藏，避免冷冻" },
    ],
    source: { title: "阿克苏地区行政公署", url: "https://www.aks.gov.cn/" },
  },
  {
    slug: "hami-melon",
    name: "哈密瓜",
    category: "甜瓜",
    group: "fruit",
    origin: "新疆哈密 / 吐鲁番 · 哈密盆地与火洲",
    originShort: "哈密",
    subtitle: "网纹密布 · 橙肉脆甜 · 香气浓",
    intro: "哈密瓜不是只有哈密产。哈密、吐鲁番、鄯善一带的甜瓜各有品种，成熟后香气浓、果肉橙黄，切开汁水足。",
    image: `${COS}/hami-melon.webp`,
    imageAlt: "哈密瓜主视觉，网纹哈密瓜与切开的橙色瓜瓣放在民族纹样布上，旁边是瓜藤与绿叶。",
    priceLabel: "待核价",
    priceNote: "首批选品 · 品种、果重与成熟度确认后公布",
    specs: ["整瓜 2-3kg", "整瓜 3-4kg", "礼盒装"],
    tags: ["网纹甜瓜", "橙肉脆甜", "地理标志"],
    highlights: [
      { label: "产区不止哈密", text: "哈密瓜是新疆甜瓜的地方称呼，哈密、吐鲁番、鄯善等地都有优质产区，品种和风味各有不同。" },
      { label: "闻香识熟", text: "成熟哈密瓜有自然果香，瓜脐软硬适中，果皮网纹清晰；没香味的瓜通常还没熟透。" },
      { label: "按成熟度发货", text: "首批按品种、成熟度和果重分级，长途运输会选八成熟左右的瓜，到家后放一两天再吃。" },
    ],
    story: [
      {
        title: "火洲与哈密盆地的甜瓜",
        paragraphs: [
          "新疆甜瓜种植历史悠久，哈密、吐鲁番、鄯善一带是传统产区。这里日照强、昼夜温差大，甜瓜糖分积累充分，果肉橙黄、香气浓。",
          "哈密瓜不是一个单一品种，而是一类甜瓜的地方称呼。不同产区、不同品种的网纹、果形和成熟期都不一样，首批会标明具体品种和产地。",
        ],
      },
      {
        title: "切瓜与保存",
        paragraphs: [
          "切哈密瓜前先洗净瓜皮，切开后去掉瓜瓤和种子，再切块。成熟的瓜靠近瓜脐的一端最甜，瓜皮薄的品种口感更脆。",
          "整瓜放阴凉通风处，切开后密封冷藏，尽快吃完。哈密瓜甜度高，搭配火腿、酸奶或沙拉都合适。",
        ],
      },
    ],
    detailRows: [
      { label: "品名", value: "哈密瓜（新疆甜瓜）" },
      { label: "产地", value: "新疆哈密市、吐鲁番市等，以批次标示为准" },
      { label: "品种", value: "以商品页标示为准" },
      { label: "规格", value: "2-3kg、3-4kg、礼盒装" },
      { label: "成熟度", value: "按发货距离选八至九成熟" },
      { label: "保存", value: "整瓜阴凉通风；切开后密封冷藏" },
    ],
    source: { title: "哈密市人民政府", url: "https://www.hami.gov.cn/" },
  },
  {
    slug: "ruoqiang-jujube",
    name: "若羌红枣",
    category: "红枣",
    group: "fruit",
    origin: "新疆巴州 · 若羌绿洲",
    originShort: "若羌",
    subtitle: "塔克拉玛干边缘 · 皮薄肉厚 · 自然晒干",
    intro: "若羌红枣生长在塔克拉玛干沙漠边缘的绿洲，日照长、温差大，晒干后皮薄肉厚，甜味浓而不腻。",
    image: `${COS}/ruoqiang-jujube.webp`,
    imageAlt: "若羌红枣主视觉，深红色干枣与鲜枣盛在柳编篮中，旁边是带叶的枣枝，暖色木桌。",
    priceLabel: "待核价",
    priceNote: "首批选品 · 等级、净含量与包装确认后公布",
    specs: ["特级 500g", "一级 500g", "礼盒装"],
    tags: ["皮薄肉厚", "自然晒干", "绿洲红枣"],
    highlights: [
      { label: "绿洲光照", text: "若羌位于塔里木盆地东南缘，绿洲光照充足、昼夜温差大，红枣糖分积累充分。" },
      { label: "皮薄肉厚", text: "优质若羌红枣果皮薄、果肉厚，捏起来有弹性，不是干硬发柴。" },
      { label: "自然晒干", text: "自然晾晒的红枣颜色深红、表皮有细纹，不靠糖渍或染色；清洗后可直接吃或煮粥。" },
    ],
    story: [
      {
        title: "沙漠边缘的红枣",
        paragraphs: [
          "若羌县位于塔克拉玛干沙漠东南缘，绿洲依赖阿尔金山雪水和地下水灌溉。这里日照时间长、昼夜温差大，红枣在秋季成熟后糖分积累充分。",
          "若羌红枣以皮薄、肉厚、核小著称。自然晾晒后颜色深红，表皮有细密皱纹；如果颜色过于鲜亮，反而要留意是否经过额外处理。",
        ],
      },
      {
        title: "直接吃，或煮一锅",
        paragraphs: [
          "若羌红枣清洗后可以直接当零食，也可以和小米、银耳、枸杞一起煮粥或炖汤。红枣皮薄，煮久了容易破，最后十分钟再放更好。",
          "红枣含糖量高，开袋后密封防潮，放阴凉干燥处；夏天建议冷藏，避免生虫。",
        ],
      },
    ],
    detailRows: [
      { label: "品名", value: "若羌红枣" },
      { label: "产地", value: "新疆巴音郭楞蒙古自治州若羌县" },
      { label: "品种", value: "灰枣等，以包装标示为准" },
      { label: "等级", value: "特级、一级，按果形与肉质分级" },
      { label: "规格", value: "500g、礼盒装" },
      { label: "保存", value: "密封防潮，阴凉干燥；夏季建议冷藏" },
    ],
    source: { title: "若羌县人民政府", url: "https://www.xjrq.gov.cn/" },
  },
  {
    slug: "jiashi-prune",
    name: "伽师新梅干",
    category: "西梅干",
    group: "fruit",
    origin: "新疆喀什 · 伽师县",
    originShort: "伽师",
    subtitle: "伽师新梅 · 自然晾干 · 酸甜软糯",
    intro: "伽师新梅是欧洲李的一种，成熟后紫皮黄肉，晾干后酸甜软糯。当零食、配酸奶或做早餐都合适。",
    image: `${COS}/jiashi-prune.webp`,
    imageAlt: "伽师新梅干主视觉，深紫色西梅干盛在陶碗中，旁边是新鲜紫李与绿叶，粗麻布背景。",
    priceLabel: "待核价",
    priceNote: "首批选品 · 果径、含水量与净含量确认后公布",
    specs: ["250g", "500g", "礼盒装"],
    tags: ["伽师新梅", "酸甜软糯", "自然晾干"],
    highlights: [
      { label: "伽师新梅", text: "伽师县位于喀什噶尔冲积平原，光照足、昼夜温差大，新梅成熟后糖酸比协调。" },
      { label: "自然晾干", text: "新梅干颜色深紫、表皮有自然皱纹，不额外糖渍；果肉软糯，不是干硬发柴。" },
      { label: "酸甜平衡", text: "好的新梅干酸味清爽、甜味不腻，直接吃或泡水都合适；首批按果径和含水量分级。" },
    ],
    story: [
      {
        title: "伽师的新梅",
        paragraphs: [
          "伽师新梅是新疆喀什地区伽师县的代表果品，属于欧洲李。当地光照充足、昼夜温差大，新梅在秋季成熟，紫皮黄肉，糖酸比协调。",
          "新梅干由新鲜新梅晾干或烘干而成。自然晾干的果皮有细密皱纹，颜色深紫；如果颜色过于鲜亮，可能是额外处理过的。",
        ],
      },
      {
        title: "零食与早餐",
        paragraphs: [
          "新梅干可以直接当零食，也可以切碎拌酸奶、燕麦或沙拉。泡水后加一点蜂蜜，酸甜清爽；炖肉时放几颗，也能解腻。",
          "新梅干含糖量不低，开袋后密封防潮，放阴凉干燥处。表面有自然糖霜是正常现象，不是发霉。",
        ],
      },
    ],
    detailRows: [
      { label: "品名", value: "伽师新梅干" },
      { label: "产地", value: "新疆喀什地区伽师县" },
      { label: "品种", value: "伽师新梅（欧洲李）" },
      { label: "工艺", value: "自然晾干或低温烘干，不额外糖渍" },
      { label: "规格", value: "250g、500g、礼盒装" },
      { label: "保存", value: "密封防潮，阴凉干燥处保存" },
    ],
    source: { title: "伽师县人民政府", url: "https://www.xjjs.gov.cn/" },
  },
  {
    slug: "atushi-fig",
    name: "阿图什无花果干",
    category: "无花果干",
    group: "fruit",
    origin: "新疆克州 · 阿图什",
    originShort: "阿图什",
    subtitle: "糖包子无花果 · 自然晾干 · 软糯香甜",
    intro: "阿图什被称为“无花果之乡”，当地无花果皮薄、糖分高。晾干后颜色金黄，果肉软糯，咬开有细密籽粒。",
    image: `${COS}/atushi-fig.webp`,
    imageAlt: "阿图什无花果干主视觉，金黄无花果干盛在陶碗中，一只切开露出籽粒，旁边是新鲜无花果与叶片。",
    priceLabel: "待核价",
    priceNote: "首批选品 · 果形、含水量与净含量确认后公布",
    specs: ["250g", "500g", "礼盒装"],
    tags: ["无花果之乡", "软糯香甜", "自然晾干"],
    highlights: [
      { label: "阿图什产区", text: "阿图什位于天山南麓、塔里木盆地西缘，光照足、昼夜温差大，无花果糖分积累充分。" },
      { label: "软糯果肉", text: "无花果干果肉软糯、籽粒细密，颜色金黄到琥珀，不是干硬发白。" },
      { label: "自然晾干", text: "自然晾干的无花果干表面有细纹，果蒂完整；不额外糖渍，甜味来自果子本身。" },
    ],
    story: [
      {
        title: "无花果之乡",
        paragraphs: [
          "阿图什市位于新疆克孜勒苏柯尔克孜自治州，是新疆无花果的传统产区。当地无花果果皮薄、糖分高，成熟后柔软多汁，被称为“糖包子”。",
          "无花果不耐长途运输，鲜果多在当地销售，外地更常见的是无花果干。自然晾干后颜色金黄，果肉软糯，籽粒细密。",
        ],
      },
      {
        title: "怎么吃",
        paragraphs: [
          "无花果干可以直接当零食，也可以切碎拌酸奶、燕麦，或者和排骨、鸡肉一起炖汤。泡水后加一点蜂蜜，味道清甜。",
          "无花果干含糖量高，开袋后密封防潮，放阴凉干燥处；表面有自然糖霜是正常现象。",
        ],
      },
    ],
    detailRows: [
      { label: "品名", value: "阿图什无花果干" },
      { label: "产地", value: "新疆克孜勒苏柯尔克孜自治州阿图什市" },
      { label: "品种", value: "新疆无花果；具体品种以批次标示为准" },
      { label: "工艺", value: "自然晾干，不额外糖渍" },
      { label: "规格", value: "250g、500g、礼盒装" },
      { label: "保存", value: "密封防潮，阴凉干燥处保存" },
    ],
    source: { title: "阿图什市人民政府", url: "https://www.xjats.gov.cn/" },
  },
  {
    slug: "hotan-walnut",
    name: "和田薄皮核桃",
    category: "核桃",
    group: "nut",
    origin: "新疆和田 · 昆仑山北麓",
    originShort: "和田",
    subtitle: "壳薄如纸 · 仁香不涩 · 手剥即开",
    intro: "和田薄皮核桃壳薄、仁饱满，双手一捏就能开。生吃清香，烤过之后更香，适合日常坚果和礼盒。",
    image: `${COS}/hotan-walnut.webp`,
    imageAlt: "和田薄皮核桃主视觉，带壳核桃与金黄核桃仁放在木碗中，几只核桃捏开，暖色木桌。",
    priceLabel: "待核价",
    priceNote: "首批选品 · 等级、净含量与仁装形式确认后公布",
    specs: ["原味 500g", "手剥核桃仁 250g", "礼盒装"],
    tags: ["壳薄如纸", "仁香不涩", "手剥即开"],
    highlights: [
      { label: "薄皮易剥", text: "和田薄皮核桃壳薄，双手一捏或两个核桃对着一挤就能开，不用核桃夹。" },
      { label: "仁香不涩", text: "好核桃仁饱满、颜色浅黄，入口清香，不苦不涩；哈喇味说明油脂氧化，不要买。" },
      { label: "原味与仁装", text: "带壳核桃耐存，核桃仁开袋即食；首批做原味，不额外调味，保留核桃本香。" },
    ],
    story: [
      {
        title: "和田的核桃",
        paragraphs: [
          "和田地区位于塔里木盆地南缘，光照足、昼夜温差大，核桃在秋季成熟。和田薄皮核桃以壳薄、仁饱满著称，是当地传统干果。",
          "核桃好不好，先看壳色是否自然，再看仁是否饱满。薄皮核桃壳薄，运输中容易磕碰，轻微裂纹不影响食用，但仁发黑、有哈喇味就不能吃。",
        ],
      },
      {
        title: "每天几颗",
        paragraphs: [
          "带壳核桃放阴凉干燥处，核桃仁开袋后密封冷藏，尽量在一个月内吃完。生吃清香，烤箱150度烤8-10分钟更香，注意不要烤焦。",
          "核桃仁可以拌酸奶、做面包、打豆浆，也可以和红枣、葡萄干一起做切糕。油脂含量高，适量吃。",
        ],
      },
    ],
    detailRows: [
      { label: "品名", value: "和田薄皮核桃" },
      { label: "产地", value: "新疆和田地区" },
      { label: "品种", value: "薄皮核桃；具体品种以批次标示为准" },
      { label: "规格", value: "带壳 500g、核桃仁 250g、礼盒装" },
      { label: "保存", value: "带壳阴凉干燥；仁装密封冷藏" },
      { label: "吃法", value: "生吃、烘烤、拌酸奶、做点心" },
    ],
    source: { title: "和田市人民政府", url: "https://www.hts.gov.cn/" },
  },
  {
    slug: "kashgar-almond",
    name: "喀什巴旦木",
    category: "坚果",
    group: "nut",
    origin: "新疆喀什 · 喀什噶尔绿洲",
    originShort: "喀什",
    subtitle: "薄壳巴旦木 · 仁香脆 · 原味不调味",
    intro: "巴旦木是新疆传统坚果，喀什、和田一带都有种植。薄壳品种容易剥，仁香脆，原味最适合日常。",
    image: `${COS}/kashgar-almond.webp`,
    imageAlt: "喀什巴旦木主视觉，带壳巴旦木与浅黄色果仁盛在铜碗中，旁边是深色陶盘与杏枝。",
    priceLabel: "待核价",
    priceNote: "首批选品 · 壳型、净含量与仁装形式确认后公布",
    specs: ["带壳 500g", "巴旦木仁 250g", "礼盒装"],
    tags: ["薄壳易剥", "仁香脆", "原味"],
    highlights: [
      { label: "薄壳品种", text: "巴旦木壳薄，剥开后果仁饱满，颜色浅黄，入口脆香。" },
      { label: "原味不调味", text: "首批做原味，不额外加盐、糖或油，保留巴旦木本身的坚果香。" },
      { label: "喀什产区", text: "喀什地区光照足、昼夜温差大，巴旦木在秋季成熟，是当地传统干果之一。" },
    ],
    story: [
      {
        title: "巴旦木不是杏仁",
        paragraphs: [
          "巴旦木是扁桃的果实，和杏核里的杏仁不是同一种东西。新疆喀什、和田一带有巴旦木种植传统，薄壳品种用手就能剥开。",
          "巴旦木仁饱满、颜色浅黄，入口脆香；如果仁发黑、有油哈味，说明存放太久或受潮。",
        ],
      },
      {
        title: "原味最好",
        paragraphs: [
          "巴旦木适合直接当零食，也可以切碎拌酸奶、做烘焙或撒在沙拉上。原味不额外调味，更能吃出坚果本身的香。",
          "带壳巴旦木放阴凉干燥处，仁装开袋后密封冷藏，尽量在一个月内吃完。",
        ],
      },
    ],
    detailRows: [
      { label: "品名", value: "喀什巴旦木" },
      { label: "产地", value: "新疆喀什地区" },
      { label: "品种", value: "扁桃（巴旦木）；具体品种以批次标示为准" },
      { label: "规格", value: "带壳 500g、仁装 250g、礼盒装" },
      { label: "保存", value: "带壳阴凉干燥；仁装密封冷藏" },
      { label: "吃法", value: "原味零食、酸奶、烘焙、沙拉" },
    ],
    source: { title: "喀什市人民政府", url: "https://www.xjks.gov.cn/" },
  },
  {
    slug: "jinghe-goji",
    name: "精河枸杞",
    category: "枸杞",
    group: "nut",
    origin: "新疆博州 · 精河县",
    originShort: "精河",
    subtitle: "博尔塔拉河谷 · 粒大色红 · 泡水清甜",
    intro: "精河枸杞生长在博尔塔拉河谷，日照长、温差大，果实粒大、颜色深红。泡水、煮粥、炖汤都合适。",
    image: `${COS}/jinghe-goji.webp`,
    imageAlt: "精河枸杞主视觉，深红色枸杞干盛在木碗中，旁边是带叶的新鲜枸杞枝，粗麻布背景。",
    priceLabel: "待核价",
    priceNote: "首批选品 · 等级、净含量与包装确认后公布",
    specs: ["250g", "500g", "礼盒装"],
    tags: ["粒大色红", "泡水清甜", "河谷产区"],
    highlights: [
      { label: "河谷光照", text: "精河县位于博尔塔拉河谷，光照充足、昼夜温差大，枸杞果实糖分和色素积累充分。" },
      { label: "粒大肉厚", text: "精河枸杞果粒较大、肉厚，颜色深红，泡水后汤色清亮，不是一泡就掉色。" },
      { label: "自然晾晒", text: "自然晾晒的枸杞颜色偏暗红，表面有细纹；过于鲜亮、一泡就红得发艳的要注意。" },
    ],
    story: [
      {
        title: "博尔塔拉河谷的枸杞",
        paragraphs: [
          "精河县位于新疆博尔塔拉蒙古自治州，是新疆枸杞主产区之一。河谷光照足、昼夜温差大，枸杞在夏季成熟，果粒大、肉厚。",
          "枸杞采摘后要尽快晾晒或烘干，颜色才能保持自然深红。自然晾晒的枸杞表面有细纹，不是每一粒都鲜亮均匀。",
        ],
      },
      {
        title: "泡水与煮粥",
        paragraphs: [
          "精河枸杞可以直接泡水，也可以和小米、红枣、银耳一起煮粥。泡水水温不要太高，80度左右即可，泡太久会发酸。",
          "枸杞含糖量高，开袋后密封防潮，放阴凉干燥处；夏天建议冷藏。",
        ],
      },
    ],
    detailRows: [
      { label: "品名", value: "精河枸杞" },
      { label: "产地", value: "新疆博尔塔拉蒙古自治州精河县" },
      { label: "品种", value: "宁夏枸杞等；具体品种以批次标示为准" },
      { label: "等级", value: "按果粒大小、色泽与含水量分级" },
      { label: "规格", value: "250g、500g、礼盒装" },
      { label: "保存", value: "密封防潮，阴凉干燥；夏季建议冷藏" },
    ],
    source: { title: "精河县人民政府", url: "https://www.xjjh.gov.cn/" },
  },
  {
    slug: "xinjiang-naan",
    name: "新疆烤馕",
    category: "主食",
    group: "staple",
    origin: "新疆喀什 / 乌鲁木齐 · 馕坑烤制",
    originShort: "喀什",
    subtitle: "馕坑烤制 · 芝麻皮牙子 · 麦香耐存",
    intro: "馕是新疆人的日常主食。面团发酵后贴在馕坑壁上烤，外皮金黄，里面松软，芝麻和皮牙子（洋葱）是最经典的两种。",
    image: `${COS}/xinjiang-naan.webp`,
    imageAlt: "新疆烤馕主视觉，带芝麻与洋葱花纹的金黄馕饼叠放在布篮中，一只掰开露出松软内里，背景是馕坑。",
    priceLabel: "待核价",
    priceNote: "首批选品 · 口味、规格与保质期确认后公布",
    specs: ["芝麻馕 2个", "皮牙子馕 2个", "混合装"],
    tags: ["馕坑烤制", "芝麻 / 皮牙子", "麦香耐存"],
    highlights: [
      { label: "馕坑烤制", text: "馕坑高温让馕快速定型，外皮金黄酥脆，里面保留水分，放几天也不容易硬。" },
      { label: "芝麻与皮牙子", text: "芝麻馕香、皮牙子馕带洋葱甜味，两种都是新疆日常吃法。" },
      { label: "耐存主食", text: "馕含水量低，常温密封能放几天；吃前喷点水回烤，外脆里软。" },
    ],
    story: [
      {
        title: "一只馕坑",
        paragraphs: [
          "馕是新疆各民族日常主食之一，用小麦粉、盐、酵母和水和面，发酵后压出花纹，贴在馕坑壁上烤。馕坑温度高，馕很快鼓起，外皮金黄。",
          "芝麻馕表面撒芝麻，皮牙子馕加洋葱碎，烤出来带一点甜味。不同地区、不同店家的馕厚度和花纹不一样，首批选薄厚适中、麦香明显的。",
        ],
      },
      {
        title: "怎么吃",
        paragraphs: [
          "刚出炉的馕外脆里软，直接掰着吃；放凉后喷一点水，烤箱或空气炸锅160度回烤3-5分钟，又能恢复脆感。",
          "馕可以配奶茶、羊肉汤，也可以夹烤肉、蔬菜。常温密封保存，避免受潮；长时间不吃放冷冻，吃前回烤。",
        ],
      },
    ],
    detailRows: [
      { label: "品名", value: "新疆烤馕" },
      { label: "产地", value: "新疆喀什市、乌鲁木齐市等，以批次标示为准" },
      { label: "原料", value: "小麦粉、水、盐、酵母、芝麻或洋葱" },
      { label: "规格", value: "芝麻馕、皮牙子馕、混合装" },
      { label: "保存", value: "常温密封防潮；长期保存可冷冻" },
      { label: "吃法", value: "直接吃、配奶茶/羊肉汤、夹烤肉" },
    ],
    source: { title: "喀什市人民政府", url: "https://www.xjks.gov.cn/" },
  },
  {
    slug: "xinjiang-qiegao",
    name: "新疆切糕",
    category: "坚果点心",
    group: "staple",
    origin: "新疆喀什 / 和田 · 玛仁糖",
    originShort: "喀什",
    subtitle: "玛仁糖 · 核桃巴旦木葡萄干 · 切块压紧",
    intro: "切糕在新疆叫玛仁糖，用核桃、巴旦木、葡萄干等坚果和糖浆压紧，切块吃。坚果香浓，甜度高，配茶刚好。",
    image: `${COS}/xinjiang-qiegao.webp`,
    imageAlt: "新疆切糕主视觉，核桃、巴旦木、开心果与葡萄干压成的玛仁糖切块叠放，周围散落坚果。",
    priceLabel: "待核价",
    priceNote: "首批选品 · 坚果配比、糖浆比例与净含量确认后公布",
    specs: ["核桃味 250g", "混合坚果 250g", "礼盒装"],
    tags: ["玛仁糖", "坚果压紧", "配茶点心"],
    highlights: [
      { label: "坚果含量高", text: "好的切糕坚果饱满、切面紧实，不是用糖浆和碎渣凑重量。" },
      { label: "甜度有分寸", text: "切糕本身甜度高，配无糖茶或黑咖啡刚好；首批控制糖浆比例，突出坚果香。" },
      { label: "切块耐存", text: "压紧的切糕耐存，切小块密封保存；天热时糖浆会变软，建议冷藏。" },
    ],
    story: [
      {
        title: "玛仁糖的名字",
        paragraphs: [
          "切糕在新疆常被称为玛仁糖，是维吾尔族的传统坚果点心。核桃、巴旦木、葡萄干等坚果和糖浆一起熬煮、压紧，冷却后切块。",
          "切糕不是越甜越好。坚果新鲜、切面紧实、糖浆不粘牙，才是好切糕；如果坚果有油哈味，说明原料放久了。",
        ],
      },
      {
        title: "切一小块，配茶",
        paragraphs: [
          "切糕甜度高，一次切一小块，配无糖茶、黑咖啡或酸奶刚好。也可以切碎撒在酸奶、冰淇淋上。",
          "切糕密封后放阴凉干燥处，天热建议冷藏。糖浆遇冷变硬，吃前回温几分钟，口感更软。",
        ],
      },
    ],
    detailRows: [
      { label: "品名", value: "新疆切糕（玛仁糖）" },
      { label: "产地", value: "新疆喀什地区、和田地区等，以批次标示为准" },
      { label: "原料", value: "核桃、巴旦木、葡萄干、糖浆等" },
      { label: "规格", value: "核桃味 250g、混合坚果 250g、礼盒装" },
      { label: "保存", value: "密封阴凉干燥；天热建议冷藏" },
      { label: "吃法", value: "切块配茶、配咖啡、拌酸奶" },
    ],
    source: { title: "喀什市人民政府", url: "https://www.xjks.gov.cn/" },
  },
  {
    slug: "xinjiang-kurut",
    name: "新疆奶疙瘩",
    category: "乳制品",
    group: "staple",
    origin: "新疆伊犁 / 阿勒泰 · 牧区",
    originShort: "伊犁",
    subtitle: "牧民酸奶 · 自然晾干 · 酸香有嚼劲",
    intro: "奶疙瘩是新疆牧区的传统乳制品，用酸奶脱水、成型、晾干。酸香浓，口感有嚼劲，配奶茶或当零食都合适。",
    image: `${COS}/xinjiang-kurut.webp`,
    imageAlt: "新疆奶疙瘩主视觉，白色奶疙瘩盛在柳编篮中，旁边是一碗浓稠酸奶与木勺，毡布背景。",
    priceLabel: "待核价",
    priceNote: "首批选品 · 酸度、含盐量与净含量确认后公布",
    specs: ["原味 250g", "低糖 250g", "混合装"],
    tags: ["牧民酸奶", "自然晾干", "酸香有嚼劲"],
    highlights: [
      { label: "酸奶脱水", text: "奶疙瘩用酸奶或鲜奶发酵后脱水、成型、晾干，酸香来自发酵，不是额外加酸。" },
      { label: "口感有嚼劲", text: "好的奶疙瘩外干内软，嚼起来有奶香；太硬或太咸，可能是脱水过度或调味过重。" },
      { label: "原味与低糖", text: "首批做原味和低糖两种，原味偏酸，低糖更适合第一次尝试的人。" },
    ],
    story: [
      {
        title: "牧区的奶疙瘩",
        paragraphs: [
          "奶疙瘩是新疆哈萨克族、维吾尔族等牧区常见的传统乳制品。鲜奶发酵成酸奶，去掉部分乳清，再煮制、成型、晾干，得到酸香的奶疙瘩。",
          "不同牧区的做法不一样，有的偏酸，有的偏咸，有的加糖。首批做原味和低糖两种，尽量保留酸奶本身的酸香。",
        ],
      },
      {
        title: "配奶茶，或当零食",
        paragraphs: [
          "奶疙瘩可以直接当零食，也可以泡在奶茶里，酸香和茶香很搭。第一次吃建议选低糖，接受酸味后再试原味。",
          "奶疙瘩怕潮，开袋后密封冷藏，尽快吃完。表面有少量白色结晶是乳糖或盐分，不是发霉。",
        ],
      },
    ],
    detailRows: [
      { label: "品名", value: "新疆奶疙瘩" },
      { label: "产地", value: "新疆伊犁哈萨克自治州、阿勒泰地区等，以批次标示为准" },
      { label: "原料", value: "鲜奶或酸奶、盐（部分产品）" },
      { label: "规格", value: "原味 250g、低糖 250g、混合装" },
      { label: "保存", value: "密封冷藏，尽快食用" },
      { label: "吃法", value: "直接吃、泡奶茶、配馕" },
    ],
    source: { title: "伊犁哈萨克自治州人民政府", url: "https://www.xjyl.gov.cn/" },
  },
] as const;

export const MIBAN_XINJIANG_PRODUCT_SLUGS = mibanXinjiangProducts.map(item => item.slug);

export function getMibanXinjiangProduct(slug: string): MibanXinjiangProduct | undefined {
  return mibanXinjiangProducts.find(item => item.slug === slug);
}

export function getMibanXinjiangThumb(image: string): string {
  return image.replace("/products/v1/", "/products/thumbs/v1/");
}

export function getMibanXinjiangProductsByGroup(group: MibanXinjiangGroupKey): readonly MibanXinjiangProduct[] {
  return mibanXinjiangProducts.filter(item => item.group === group);
}
