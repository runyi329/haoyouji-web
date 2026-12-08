export type MibanNutrientIcon =
  | "protein"
  | "fat"
  | "carbs"
  | "vitamins"
  | "minerals"
  | "water"
  | "fiber";

export type MibanNutrientSource = {
  name: string;
  examples: string;
  note: string;
  image?: string;
};

export type MibanProteinFoodGroup =
  | "redMeat"
  | "poultry"
  | "seafood"
  | "egg"
  | "dairy"
  | "soy"
  | "legume"
  | "grainNut";

export type MibanProteinFood = {
  name: string;
  amount: number;
  basis: string;
  group: MibanProteinFoodGroup;
};

export type MibanNutrientCollection = {
  key: string;
  index: string;
  title: string;
  english: string;
  icon: MibanNutrientIcon;
  accent: string;
  short: string;
  status: "ready" | "soon";
  cardImage?: string;
  heroImage?: string;
  heroCaption?: string;
  quote?: string;
  intro?: string[];
  daily?: {
    headline: string;
    detail: string;
    note: string;
  };
  functions?: Array<{ title: string; text: string }>;
  sources?: MibanNutrientSource[];
  proteinTable?: {
    note: string;
    items: MibanProteinFood[];
  };
  tips?: Array<{ title: string; text: string }>;
  products?: string[];
  sourceLinks?: Array<{ label: string; url: string }>;
};

export const MIBAN_NUTRITION_PATH = "/p/proj_hzxm2t/limited/nutrition";

const DIETARY_GUIDELINES_LINK = {
  label: "中国营养学会《中国居民膳食指南（2022）》",
  url: "https://dg.cnsoc.org/",
};
const DRIS_LINK = {
  label: "WS/T 578.1—2017《中国居民膳食营养素参考摄入量 第1部分：宏量营养素》",
  url: "https://www.nhc.gov.cn/ewebeditor/uploadfile/2017/10/20171017152901174.pdf",
};
const WHO_HEALTHY_DIET_LINK = {
  label: "世界卫生组织 WHO：Healthy diet",
  url: "https://www.who.int/news-room/fact-sheets/detail/healthy-diet",
};

export const mibanNutrientCollections: MibanNutrientCollection[] = [
  {
    key: "protein",
    index: "01",
    title: "蛋白质精选",
    english: "PROTEIN",
    icon: "protein",
    accent: "#9c5b3f",
    short: "鱼虾、肉蛋奶豆，每天换着吃。",
    status: "ready",
    cardImage: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/all-images-20261206/nutrition/e2de4c7a286ae886e3d9a3a2a434ce06af219376-1080w-q82.webp",
    heroImage: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/all-images-20261206/nutrition/cd38ac0a08888e7df8823ae6f565e7846102e1f5-900w-q76.webp",
    heroCaption: "鱼虾、红肉、禽肉、蛋奶、豆制品、杂豆和坚果种子，都可以是蛋白质来源。",
    quote: "蛋白质，是身体修修补补的原材料。",
    intro: [
      "蛋白质不只来自鸡蛋和肉。鱼虾、禽肉、红肉、蛋奶、豆制品、杂豆和坚果种子都能提供，差别在含量、氨基酸组成，以及它们一起带来的营养素。",
      "它不能像脂肪那样大量储存，所以更适合分散到三餐里，和主食、蔬菜一起吃。",
    ],
    daily: {
      headline: "成年男性约 65 g/天\n女性约 55 g/天",
      detail: "这是中国居民膳食蛋白质参考摄入量中，18 岁以上轻体力活动人群的推荐值。",
      note: "按体重粗略折算约为 0.8–1.0 g/kg。把一天的量分散到三餐，每餐大约一掌心鱼禽肉，或一份蛋奶豆，比晚餐一次吃一大盘更容易利用。规律力量训练、孕期哺乳期、老年人或慢性病患者，需要按专业建议调整。",
    },
    functions: [
      { title: "建造与修复", text: "肌肉、皮肤、指甲和骨骼的更新，都需要氨基酸作为原料。" },
      { title: "酶与激素", text: "很多消化酶、运输蛋白和部分激素，本质上是蛋白质或肽。" },
      { title: "免疫与运输", text: "抗体、血红蛋白等参与免疫防御和氧气、营养的运输。" },
    ],
    sources: [
      { name: "红肉", examples: "牛肉、羊肉、猪里脊", note: "蛋白密度高，也带来血红素铁和维生素 B12；优先选瘦肉，每周适量。", image: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/all-images-20261206/nutrition/84ab9fed6e550988b24ad70a143457f590eaa81b-900w-q82.webp" },
      { name: "禽肉", examples: "鸡胸肉、鸡腿肉、鸭胸肉", note: "鸡胸肉脂肪较低，是日常最容易控制分量的优质蛋白。", image: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/all-images-20261206/nutrition/37e188353aacc529486dad1b27d287b617630a29-900w-q82.webp" },
      { name: "鱼虾海鲜", examples: "三文鱼、鳕鱼、虾、金枪鱼", note: "多数鱼虾脂肪较低；三文鱼还提供 Omega-3 脂肪酸。", image: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/all-images-20261206/nutrition/15ff0f0aca4fd32c6ae64c79370dd36a909ceadb-900w-q82.webp" },
      { name: "蛋类", examples: "鸡蛋、鸭蛋、鹌鹑蛋", note: "氨基酸组成接近人体需要，蛋黄同时带来卵磷脂和多种维生素。", image: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/all-images-20261206/nutrition/75e8174cd4e8db6ea273c32b71c74c276c321395-900w-q82.webp" },
      { name: "奶类", examples: "牛奶、希腊酸奶、奶酪", note: "乳清蛋白吸收快，酪蛋白释放慢；同时提供钙。", image: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/all-images-20261206/nutrition/19dc5d3ffba2ed2778833231cb7a23b4ec8821ff-900w-q82.webp" },
      { name: "大豆与豆制品", examples: "黄豆、豆腐、豆浆、毛豆、天贝", note: "优质植物蛋白，适合与谷物搭配，补足赖氨酸。", image: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/all-images-20261206/nutrition/6a54a3d0c025ee7d62b4c3d28cb70458b48127be-900w-q82.webp" },
      { name: "杂豆", examples: "扁豆、鹰嘴豆、红豆、绿豆", note: "蛋白和膳食纤维一起吃，适合作为主食的一部分。", image: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/all-images-20261206/nutrition/1348504bb4a499afb05a4dfaa7a9f544a263fe4b-900w-q82.webp" },
      { name: "谷物与坚果", examples: "藜麦、燕麦、花生、杏仁、南瓜籽", note: "作为补充来源，搭配豆类或奶类，氨基酸谱更完整。", image: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/all-images-20261206/nutrition/911bcddad0e5d6a65100925f2ea691810ad20ae4-900w-q82.webp" },
    ],
    proteinTable: {
      note: "每 100 克约含蛋白质，按生重、干重或市售状态标注；熟制后水分变化会影响数值，不同部位和品牌也会有差异。",
      items: [
        { name: "黄豆", amount: 36.5, basis: "干重", group: "soy" },
        { name: "花生", amount: 25.8, basis: "生重", group: "grainNut" },
        { name: "切达奶酪", amount: 24.9, basis: "市售", group: "dairy" },
        { name: "扁豆", amount: 24.6, basis: "干重", group: "legume" },
        { name: "鸡胸肉", amount: 22.5, basis: "生重", group: "poultry" },
        { name: "牛肉", amount: 21.0, basis: "生重", group: "redMeat" },
        { name: "三文鱼", amount: 20.4, basis: "生重", group: "seafood" },
        { name: "虾", amount: 20.1, basis: "生重", group: "seafood" },
        { name: "燕麦", amount: 16.9, basis: "干重", group: "grainNut" },
        { name: "藜麦", amount: 14.1, basis: "干重", group: "grainNut" },
        { name: "鸡蛋", amount: 12.6, basis: "生重", group: "egg" },
        { name: "希腊酸奶", amount: 10.0, basis: "市售", group: "dairy" },
        { name: "北豆腐", amount: 8.1, basis: "市售", group: "soy" },
        { name: "牛奶", amount: 3.3, basis: "市售", group: "dairy" },
      ],
    },
    tips: [
      { title: "每餐留一掌心", text: "鱼禽肉先按一掌心估，再配一份蛋、奶或豆制品；比晚餐一次吃一大盘更容易利用。" },
      { title: "动物 + 植物搭配", text: "红肉、禽肉、鱼虾和豆制品轮换着吃，氨基酸谱更完整，饮食也更丰富。" },
      { title: "看含量，也看搭配", text: "鸡胸、牛肉、三文鱼、虾的蛋白密度较高；豆腐、豆浆、杂豆数值低一些，可以靠份量和搭配补上。" },
      { title: "优先蒸煮炖", text: "少油炸、少腌制，保留食材本身的味道，也减少额外油盐。" },
    ],
    products: [
      "herbalife-protein-400g",
      "herbalife-protein-shake-portable",
      "herbalife-youth-protein-portable",
    ],
    sourceLinks: [
      DIETARY_GUIDELINES_LINK,
      DRIS_LINK,
      { label: "USDA FoodData Central：食物营养成分数据库", url: "https://fdc.nal.usda.gov/" },
      WHO_HEALTHY_DIET_LINK,
    ],
  },
  {
    key: "fat",
    index: "02",
    title: "脂肪精选",
    english: "FAT",
    icon: "fat",
    accent: "#b07a3c",
    short: "选对油和坚果，补足好脂肪。",
    status: "ready",
    cardImage: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/all-images-20261206/nutrition/055f7d2dec221c0a1cf6ef54dcfbed9963940d5d-1080w-q82.webp",
    heroImage: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/all-images-20261206/nutrition/8b2f891034236f2b20927632446abdd167d28223-900w-q82.webp",
    heroCaption: "橄榄油、牛油果、坚果、深海鱼、奶类和肉类，都能提供脂肪，关键在于来源和总量。",
    quote: "脂肪不是敌人，选对来源比一味少吃更重要。",
    intro: [
      "脂肪不是越少越好。它参与能量储存、保护器官、合成激素，也帮助身体吸收维生素 A、D、E、K。",
      "关键不是完全不吃，而是选对来源、控制总量，让不饱和脂肪多承担一些，把饱和脂肪和反式脂肪降下来。",
    ],
    daily: {
      headline: "脂肪供能约占 20%–30%\n烹调油每天 25–30 g",
      detail: "中国居民膳食指南建议，成人膳食脂肪供能比控制在 20%–30%；日常烹调油约 25–30 g/天。",
      note: "饱和脂肪尽量低于总能量的 10%，反式脂肪越少越好。橄榄油、坚果、深海鱼可以轮换，但都要算进一天的总油量。",
    },
    functions: [
      { title: "能量储备", text: "脂肪是身体最紧凑的能量仓库，也能在长时间空腹或运动时提供能量。" },
      { title: "激素与细胞膜", text: "性激素、部分前列腺素和细胞膜结构，都需要脂类参与。" },
      { title: "吸收与保护", text: "脂溶性维生素需要脂肪帮助吸收；内脏周围的脂肪也起到缓冲保护作用。" },
    ],
    sources: [
      { name: "植物油", examples: "橄榄油、菜籽油、亚麻籽油", note: "以不饱和脂肪为主；橄榄油和亚麻籽油更适合凉拌或低温烹调。" },
      { name: "坚果与种子", examples: "核桃、杏仁、花生、南瓜籽", note: "同时带来蛋白、纤维和矿物质，但热量高，一小把即可。" },
      { name: "深海鱼", examples: "三文鱼、鲭鱼、沙丁鱼", note: "提供 EPA 和 DHA，建议每周吃鱼 2 次左右。" },
      { name: "牛油果", examples: "牛油果", note: "单不饱和脂肪丰富，口感绵密，可以代替部分沙拉酱。" },
      { name: "奶类与蛋", examples: "牛奶、奶酪、蛋黄", note: "带来一定饱和脂肪，也有钙、维生素 A、D 等，适量搭配。" },
      { name: "肉类与肥肉", examples: "猪肉肥肉、牛腩、鸡皮", note: "饱和脂肪较高，偶尔吃可以，日常优先选瘦肉、去皮禽肉。" },
    ],
    tips: [
      { title: "先看总量", text: "坚果、牛油果、橄榄油都很健康，但仍然是油；一天一小把坚果、两三勺油就够。" },
      { title: "换着用油", text: "橄榄油、菜籽油、花生油轮换，凉拌和低温烹调优先，少反复高温煎炸。" },
      { title: "躲开反式脂肪", text: "看配料表里的“氢化植物油”“起酥油”“植脂末”，能少则少。" },
      { title: "鱼和坚果优先", text: "用深海鱼、坚果替代一部分肥肉和加工肉，饱和脂肪会自然降下来。" },
    ],
    sourceLinks: [DIETARY_GUIDELINES_LINK, DRIS_LINK, WHO_HEALTHY_DIET_LINK],
  },
  {
    key: "carbs",
    index: "03",
    title: "碳水精选",
    english: "CARBOHYDRATE",
    icon: "carbs",
    accent: "#8a7b4f",
    short: "主食不是敌人，粗细搭配。",
    status: "ready",
    cardImage: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/all-images-20261206/nutrition/222e871f6c4a366c1c84b5acd82043daaa7eff95-1080w-q82.webp",
    heroImage: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/all-images-20261206/nutrition/80306f03aaf6a783dd948fb3d6706266f35c48ce-900w-q76.webp",
    heroCaption: "米饭、面条、全谷物、薯类、杂豆和水果，都是碳水化合物来源，差别在加工程度和搭配。",
    quote: "主食不是敌人，会选会搭配才是。",
    intro: [
      "碳水化合物是身体最直接的能量来源，大脑和红细胞尤其依赖葡萄糖。",
      "主食不是越少越好。选对种类、控制精制糖，比完全不吃更可持续，也更容易坚持。",
    ],
    daily: {
      headline: "碳水供能约占 50%–65%\n成人最低需要约 120 g/天",
      detail: "中国居民膳食指南建议，碳水供能比 50%–65%；WS/T 578.1—2017 给出成人碳水 EAR 约 120 g/天。",
      note: "全谷物和杂豆建议占主食的一部分。少喝含糖饮料，甜点留在偶尔，主食搭配蔬菜和蛋白质一起吃更稳。",
    },
    functions: [
      { title: "直接供能", text: "葡萄糖是大脑、红细胞和高强度运动最直接的能量来源。" },
      { title: "膳食纤维", text: "全谷物、杂豆和薯类同时带来纤维，帮助肠道和饱腹感。" },
      { title: "节约蛋白质", text: "碳水吃得太少时，身体会分解蛋白质供能；主食吃够，蛋白质才能更多用于修复。" },
    ],
    sources: [
      { name: "全谷物", examples: "燕麦、糙米、藜麦、全麦面包", note: "保留麸皮和胚芽，带来更多纤维和 B 族维生素。" },
      { name: "精制主食", examples: "白米饭、面条、馒头", note: "消化快，适合运动前后；搭配蔬菜和蛋白质一起吃更稳。" },
      { name: "薯类", examples: "土豆、红薯、山药", note: "可以替代一部分主食，蒸煮比油炸好。" },
      { name: "杂豆", examples: "红豆、绿豆、鹰嘴豆、扁豆", note: "蛋白和纤维一起补，和大米一起煮更均衡。" },
      { name: "水果", examples: "苹果、香蕉、橙子、浆果", note: "完整水果比果汁好，一天约 200–350 g。" },
      { name: "玉米与根茎", examples: "玉米、南瓜、莲藕", note: "它们也算主食的一部分，不要当蔬菜无限吃。" },
    ],
    tips: [
      { title: "粗细搭配", text: "白米里加一把糙米、燕麦或杂豆，口感更容易接受，纤维也上来了。" },
      { title: "先菜后饭", text: "先吃蔬菜和蛋白质，再吃主食，餐后血糖会更平稳。" },
      { title: "运动前后吃", text: "运动前 1–2 小时补一点易消化主食，运动后再搭配蛋白质帮助恢复。" },
      { title: "少喝甜饮料", text: "一瓶含糖饮料的糖可能就接近一天上限，白水、淡茶更合适。" },
    ],
    sourceLinks: [DIETARY_GUIDELINES_LINK, DRIS_LINK, WHO_HEALTHY_DIET_LINK],
  },
  {
    key: "vitamins",
    index: "04",
    title: "维生素精选",
    english: "VITAMINS",
    icon: "vitamins",
    accent: "#c06a4a",
    short: "把彩虹色蔬果吃进每天一餐。",
    status: "ready",
    cardImage: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/all-images-20261206/nutrition/5ace80f3abb78293e477305e65b6f651f6d82d30-1080w-q82.webp",
    heroImage: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/all-images-20261206/nutrition/52fe214170f70d462e32c919817d291ebf7e31b8-900w-q76.webp",
    heroCaption: "深绿色叶菜、橙黄色蔬果、柑橘浆果、蛋奶和全谷物，颜色越丰富，维生素来源越全。",
    quote: "把颜色吃进身体，比盯着一种维生素更重要。",
    intro: [
      "维生素不提供能量，却参与身体几乎每一个代谢环节。",
      "它们分为脂溶性和水溶性，最好的策略不是盯着一种补，而是每天吃够颜色和种类。",
    ],
    daily: {
      headline: "餐餐有蔬菜\n天天有水果",
      detail: "膳食指南建议，每天蔬菜 300–500 g，其中深色蔬菜占一半；水果 200–350 g。",
      note: "维生素 C 成人 RNI 约 100 mg/天；维生素 A 约 800/700 μgRAE、维生素 D 约 10 μg/天。具体需求会随年龄、孕期、哺乳期和日照情况变化。",
    },
    functions: [
      { title: "辅酶与代谢", text: "B 族维生素参与能量代谢，维生素 C 参与胶原合成和抗氧化。" },
      { title: "抗氧化与免疫", text: "维生素 C、E 和类胡萝卜素帮助身体应对氧化应激，支持免疫系统。" },
      { title: "视力、骨骼与凝血", text: "维生素 A 参与视力，维生素 D 帮助钙吸收，维生素 K 参与凝血。" },
    ],
    sources: [
      { name: "深绿色蔬菜", examples: "菠菜、西兰花、油菜", note: "叶酸、维生素 K、β-胡萝卜素和镁。" },
      { name: "橙黄色蔬果", examples: "胡萝卜、南瓜、芒果", note: "β-胡萝卜素可以在体内转化为维生素 A。" },
      { name: "柑橘与浆果", examples: "橙子、猕猴桃、草莓、蓝莓", note: "维生素 C 和多种抗氧化物质。" },
      { name: "蛋奶与肝脏", examples: "鸡蛋、牛奶、动物肝脏", note: "维生素 A、D、B12；肝脏每周一次即可，不用天天吃。" },
      { name: "全谷物与豆类", examples: "糙米、燕麦、黄豆", note: "B 族维生素，尤其 B1、B6 和叶酸。" },
      { name: "坚果与种子", examples: "杏仁、葵花籽、芝麻", note: "维生素 E 和健康脂肪，少量搭配即可。" },
    ],
    tips: [
      { title: "吃彩虹", text: "一天里尽量出现绿、橙、红、紫、白几种颜色，比只吃一种水果更全面。" },
      { title: "先洗后切", text: "蔬菜先洗后切，急火快炒或蒸，水溶性维生素流失更少。" },
      { title: "脂溶性配点油", text: "胡萝卜、南瓜、菠菜里的脂溶性维生素，和少量油一起吃吸收更好。" },
      { title: "不盲目叠加", text: "复合维生素不是吃得越多越好；饮食已经多样时，先问清楚是否真的需要。" },
    ],
    sourceLinks: [DIETARY_GUIDELINES_LINK, WHO_HEALTHY_DIET_LINK],
  },
  {
    key: "minerals",
    index: "05",
    title: "矿物质精选",
    english: "MINERALS",
    icon: "minerals",
    accent: "#6f7f86",
    short: "钙铁锌硒，来自土地与海洋。",
    status: "ready",
    cardImage: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/all-images-20261206/nutrition/ef01903ea8fafd6deaff04d5285f16417e6c6ae9-1080w-q82.webp",
    heroImage: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/all-images-20261206/nutrition/a4df6ef112be167784418298799e5375e8111977-900w-q82.webp",
    heroCaption: "奶类、豆制品、深绿叶菜、红肉、海产品和坚果种子，是矿物质的主要来源。",
    quote: "矿物质，藏在日常的一日三餐里。",
    intro: [
      "矿物质是骨骼、血液、神经和免疫系统的基础材料。",
      "它们不能在体内自行合成，需要每天从食物里补充；多样化饮食比单一补充更重要。",
    ],
    daily: {
      headline: "钙约 800 mg/天\n铁 12 mg（男）/ 20 mg（女）",
      detail: "成人钙 RNI 约 800 mg/天；铁 RNI 成年男性约 12 mg/天，育龄女性约 20 mg/天。",
      note: "锌、硒、碘的需求量小，但同样重要。奶类、豆制品、深绿叶菜、海产品和瘦肉轮换着吃，比盯着一种矿物质补更稳妥。",
    },
    functions: [
      { title: "骨骼与牙齿", text: "钙、磷、镁是骨骼和牙齿的主要成分，也参与肌肉收缩。" },
      { title: "氧运输与免疫", text: "铁参与血红蛋白合成，锌和硒参与免疫和抗氧化酶系统。" },
      { title: "酶与神经传导", text: "钾、钠、钙、镁维持神经传导、心跳和体液平衡。" },
    ],
    sources: [
      { name: "奶类与豆制品", examples: "牛奶、酸奶、奶酪、豆腐", note: "钙的主要来源；豆腐可以选含钙凝固剂的产品。" },
      { name: "深绿色蔬菜", examples: "菠菜、芥蓝、油菜", note: "钙、镁、叶酸；草酸高的蔬菜焯水后再吃。" },
      { name: "红肉与动物血", examples: "牛肉、瘦猪肉、鸭血", note: "血红素铁吸收率高，搭配维生素 C 更好。" },
      { name: "海产品", examples: "虾、牡蛎、海带、紫菜", note: "碘、锌、硒；海带紫菜注意碘摄入量，不用天天大量吃。" },
      { name: "坚果与种子", examples: "芝麻、杏仁、南瓜籽", note: "钙、镁、锌、硒；热量高，少量搭配。" },
      { name: "全谷物与杂豆", examples: "燕麦、糙米、红豆", note: "镁、钾和膳食纤维，和精制主食轮换。" },
    ],
    tips: [
      { title: "钙铁错开", text: "钙片和铁剂不要同时吃；吃饭时搭配维生素 C，铁吸收更好。" },
      { title: "控盐保钙", text: "盐吃多了会增加钙流失；少腌制、少重口味，对骨骼更友好。" },
      { title: "海产品适量", text: "海带、紫菜、贝类带来碘和硒，但碘不是越多越好，按日常份量吃。" },
      { title: "先食物后补充", text: "没有明确缺乏时，优先用奶、豆、菜、肉搭配；需要补充时再按检查结果来。" },
    ],
    sourceLinks: [DIETARY_GUIDELINES_LINK, WHO_HEALTHY_DIET_LINK],
  },
  {
    key: "water",
    index: "06",
    title: "水精选",
    english: "WATER",
    icon: "water",
    accent: "#5f7f86",
    short: "少量多次，别等口渴。",
    status: "ready",
    cardImage: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/all-images-20261206/nutrition/26a8d9446bb235260e8847d3fb20d5d4f1d784cc-1080w-q82.webp",
    heroImage: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/all-images-20261206/nutrition/4c98f375399213091b493f7ed7c4a353bdf100a1-900w-q82.webp",
    heroCaption: "白水、淡茶、汤羹、奶类和高水分蔬果都能补水，白水仍然是最直接的选择。",
    quote: "水喝够了，身体才转得动。",
    intro: [
      "水占成年人体重约 60%，参与运输、代谢、体温调节和关节润滑。",
      "口渴时身体往往已经轻度缺水；把水放在看得见的地方，少量多次，比一次猛灌更有效。",
    ],
    daily: {
      headline: "直接饮水：男 1700 ml/天\n女 1500 ml/天",
      detail: "中国居民膳食指南（2022）建议，成年男性每天饮水 1700 ml，女性 1500 ml；加上食物中的水，总水摄入约 2700/2000 ml。",
      note: "运动、出汗、发热、哺乳期需要增加。心肾功能不全等特殊人群，按医生建议调整，不要机械照搬固定数字。",
    },
    functions: [
      { title: "运输与代谢", text: "水是血液、淋巴和细胞内液的主要成分，把营养和代谢废物运到该去的地方。" },
      { title: "体温调节", text: "出汗和呼吸带走热量，帮助身体在运动和环境变化中保持稳定。" },
      { title: "润滑与保护", text: "关节液、唾液、泪液和肠道黏液，都离不开水。" },
    ],
    sources: [
      { name: "白水", examples: "白开水、矿泉水", note: "最直接、最经济；少量多次，每次约 200 ml。" },
      { name: "茶", examples: "绿茶、红茶、乌龙茶", note: "无糖茶可以计入饮水；咖啡因敏感的人下午少喝。" },
      { name: "汤羹", examples: "清汤、蔬菜汤、粥", note: "补充水分，也要注意盐和油，别把汤当成越浓越好。" },
      { name: "奶类", examples: "牛奶、酸奶、豆浆", note: "既补水，也带来蛋白和钙；含糖饮料不算好选择。" },
      { name: "水果", examples: "西瓜、橙子、梨", note: "含水量高，但不要用水果完全代替白水。" },
      { name: "蔬菜", examples: "黄瓜、生菜、番茄", note: "含水量高，同时带来纤维和维生素。" },
    ],
    tips: [
      { title: "起床先喝一杯", text: "睡了一夜，身体处在轻度缺水状态；起床后先喝 200 ml 左右温水。" },
      { title: "少量多次", text: "每次 150–200 ml，分散到一天，比一次喝一大瓶更容易吸收。" },
      { title: "看尿色", text: "浅黄色通常说明水分够；颜色偏深时，先补一杯水，再观察。" },
      { title: "运动前后补", text: "长时间运动要提前补水，出汗多时再考虑电解质，不用只喝白水。" },
    ],
    sourceLinks: [DIETARY_GUIDELINES_LINK, WHO_HEALTHY_DIET_LINK],
  },
  {
    key: "fiber",
    index: "07",
    title: "膳食纤维精选",
    english: "FIBER",
    icon: "fiber",
    accent: "#6f7d52",
    short: "全谷物豆类蔬果，喂饱肠道。",
    status: "ready",
    cardImage: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/all-images-20261206/nutrition/1a548497d6b3fee081b97bf8015a1d65a5c13699-1080w-q82.webp",
    heroImage: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/all-images-20261206/nutrition/7ab82b18528679e3bc9401974c719a2b77de1842-850w-q76.webp",
    heroCaption: "全谷物、杂豆、蔬菜、水果、坚果和菌藻类，都是膳食纤维的来源。",
    quote: "喂饱肠道，也是在照顾全身。",
    intro: [
      "膳食纤维不被人体消化吸收，却是肠道菌群的食物。",
      "它帮助排便、增加饱腹感，也和血糖、血脂管理有关；吃够纤维，通常也意味着吃得更接近天然食物。",
    ],
    daily: {
      headline: "成人约 25–30 g/天",
      detail: "中国居民膳食纤维 AI 约 25–30 g/天；膳食指南建议全谷物 50–150 g、杂豆 50–150 g、蔬菜 300–500 g、水果 200–350 g。",
      note: "突然大幅增加纤维可能胀气，循序渐进，并同时增加饮水。胃肠功能较弱的人，先从少量、易消化的来源开始。",
    },
    functions: [
      { title: "肠道蠕动", text: "不溶性纤维增加粪便体积，帮助排便，减少久坐带来的肠道迟钝。" },
      { title: "菌群与短链脂肪酸", text: "可溶性纤维被肠道菌群发酵，产生短链脂肪酸，支持肠道屏障。" },
      { title: "饱腹、血糖和血脂", text: "纤维延缓胃排空和糖吸收，帮助餐后血糖更平稳，也有助于血脂管理。" },
    ],
    sources: [
      { name: "全谷物", examples: "燕麦、糙米、藜麦、全麦面包", note: "保留麸皮，纤维和 B 族维生素更丰富。" },
      { name: "杂豆", examples: "红豆、绿豆、鹰嘴豆、扁豆", note: "纤维和植物蛋白一起补，和大米一起煮更容易坚持。" },
      { name: "蔬菜", examples: "西兰花、胡萝卜、芹菜、菌菇", note: "每天 300–500 g，深色蔬菜占一半。" },
      { name: "水果", examples: "苹果、梨、香蕉、浆果", note: "带皮吃纤维更多，果汁不能代替完整水果。" },
      { name: "坚果与种子", examples: "杏仁、核桃、奇亚籽、亚麻籽", note: "一小把即可，热量较高，别把坚果当零食无限吃。" },
      { name: "菌藻类", examples: "木耳、香菇、海带", note: "可溶性纤维丰富，口感也有层次。" },
    ],
    tips: [
      { title: "循序渐进", text: "从每天多一份蔬菜或半碗杂粮开始，给肠道适应时间，别突然加到很高。" },
      { title: "能带皮就带皮", text: "苹果、梨、土豆等洗净后带皮吃，纤维保留更多。" },
      { title: "配够水", text: "纤维需要水才能发挥作用；增加纤维的同时，也要把饮水跟上。" },
      { title: "看配料表", text: "全麦粉、燕麦、豆类排在配料表前面的，通常比精制糕点更值得选。" },
    ],
    sourceLinks: [DIETARY_GUIDELINES_LINK, WHO_HEALTHY_DIET_LINK],
  },
];

export function getMibanNutrient(key: string | undefined) {
  return key ? mibanNutrientCollections.find(item => item.key === key) : undefined;
}
