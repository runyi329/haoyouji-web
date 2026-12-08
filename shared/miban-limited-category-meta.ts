/**
 * 限时商品列表的分类筛选元数据（MVP）。
 *
 * 现在先用静态配置跑通前台交互；后台分类管理上线后，这一层会改成
 * 接口返回的分类组、选项和商品归类，组件本身不需要重写。
 */
import { mibanProvinceCollections } from "./miban-province-collections";

/** 后台可新增任意维度；品牌、品类、营养成分、产地、用途、价格是内置底稿。 */
export type MibanLimitedFilterGroupKey = string;

export type MibanLimitedFilterGroup = {
  key: MibanLimitedFilterGroupKey;
  label: string;
  shortLabel: string;
  options: Array<{ value: string; label: string }>;
};

export const MIBAN_LIMITED_FILTER_GROUPS: MibanLimitedFilterGroup[] = [
  {
    key: "brand",
    label: "品牌",
    shortLabel: "品牌",
    options: [
      { value: "guizhou", label: "贵州精选" },
      { value: "spain", label: "西班牙精选" },
      { value: "france", label: "法国精选" },
      { value: "germany", label: "德国精选" },
      { value: "belgium", label: "比利时精选" },
      { value: "netherlands", label: "荷兰精选" },
      { value: "italy", label: "意大利精选" },
      { value: "switzerland", label: "瑞士精选" },
      { value: "norway", label: "挪威精选" },
      { value: "herbalife", label: "康宝莱精选" },
      { value: "tuoquetang", label: "佗鹊堂精选" },
      { value: "lingchuang", label: "凌创生物精选" },
      { value: "fruits", label: "四季水果精选" },
      { value: "midaniang", label: "米大娘精选" },
      { value: "wangka", label: "旺咔宠物口粮精选" },
      { value: "amway", label: "安利日用精选" },
      { value: "marykay", label: "玫琳凯美肤精选" },
      { value: "nuskin", label: "如新美肤精选" },
      { value: "jianghai", label: "江海鲜选" },
      { value: "guangxi", label: "广西精选" },
      { value: "xinjiang", label: "新疆精选" },
      { value: "tibet", label: "西藏精选" },
      { value: "heilongjiang", label: "黑龙江精选" },
      { value: "beijing", label: "北京精选" },
      { value: "zhejiang", label: "浙江精选" },
      { value: "yunnan", label: "云南精选" },
      { value: "hainan", label: "海南精选" },
      { value: "fujian", label: "福建精选" },
      { value: "shaanxi", label: "陕西精选" },
      { value: "guangdong", label: "广东精选" },
      { value: "tianjin", label: "天津精选" },
      { value: "hebei", label: "河北精选" },
      { value: "shanxi", label: "山西精选" },
      { value: "inner-mongolia", label: "内蒙古精选" },
      { value: "liaoning", label: "辽宁精选" },
      { value: "jilin", label: "吉林精选" },
      { value: "shanghai", label: "上海精选" },
      { value: "jiangsu", label: "江苏精选" },
      { value: "anhui", label: "安徽精选" },
      { value: "jiangxi", label: "江西精选" },
      { value: "shandong", label: "山东精选" },
      { value: "henan", label: "河南精选" },
      { value: "hubei", label: "湖北精选" },
      { value: "hunan", label: "湖南精选" },
      { value: "chongqing", label: "重庆精选" },
      { value: "sichuan", label: "四川精选" },
      { value: "gansu", label: "甘肃精选" },
      { value: "qinghai", label: "青海精选" },
      { value: "ningxia", label: "宁夏精选" },
      { value: "taiwan", label: "台湾精选" },
      { value: "hong-kong", label: "香港精选" },
      { value: "macau", label: "澳门精选" },
    ],
  },
  {
    key: "category",
    label: "品类",
    shortLabel: "品类",
    options: [
      { value: "酒水", label: "酒水" },
      { value: "食品", label: "食品" },
      { value: "营养保健", label: "营养保健" },
      { value: "美妆护肤", label: "美妆护肤" },
      { value: "日用清洁", label: "日用清洁" },
      { value: "宠物", label: "宠物" },
      { value: "生鲜", label: "生鲜" },
    ],
  },
  {
    key: "nutrition",
    label: "营养成分",
    shortLabel: "营养",
    options: [
      { value: "protein", label: "蛋白质" },
      { value: "fat", label: "脂肪" },
      { value: "carbs", label: "碳水" },
      { value: "vitamins", label: "维生素" },
      { value: "minerals", label: "矿物质" },
      { value: "water", label: "水" },
      { value: "fiber", label: "膳食纤维" },
    ],
  },
  {
    key: "origin",
    label: "产地",
    shortLabel: "产地",
    options: [
      { value: "中国", label: "中国" },
      { value: "西班牙", label: "西班牙" },
      { value: "法国", label: "法国" },
      { value: "德国", label: "德国" },
      { value: "比利时", label: "比利时" },
      { value: "荷兰", label: "荷兰" },
      { value: "意大利", label: "意大利" },
      { value: "瑞士", label: "瑞士" },
      { value: "挪威", label: "挪威" },
      { value: "美国", label: "美国" },
      { value: "全球", label: "全球采购" },
    ],
  },
  {
    key: "use",
    label: "用途",
    shortLabel: "用途",
    options: [
      { value: "自用", label: "自用" },
      { value: "送礼", label: "送礼" },
      { value: "家庭", label: "家庭" },
      { value: "日常", label: "日常" },
    ],
  },
  {
    key: "price",
    label: "价格",
    shortLabel: "价格",
    options: [
      { value: "100元以下", label: "100元以下" },
      { value: "100-300元", label: "100-300元" },
      { value: "300-1000元", label: "300-1000元" },
      { value: "1000元以上", label: "1000元以上" },
    ],
  },
];

export type MibanLimitedBrandMeta = {
  brand: string;
  categories: string[];
  origins: string[];
  uses: string[];
  price: string;
  keywords: string[];
};

export const MIBAN_LIMITED_BRAND_META: Record<string, MibanLimitedBrandMeta> = {
  guizhou: {
    brand: "贵州精选",
    categories: ["酒水"],
    origins: ["中国"],
    uses: ["送礼", "自用"],
    price: "1000元以上",
    keywords: ["茅台", "飞天", "生肖", "酱香", "白酒", "贵州", "仁怀", "酒"],
  },
  spain: {
    brand: "西班牙精选",
    categories: ["酒水", "食品"],
    origins: ["西班牙"],
    uses: ["送礼", "家庭"],
    price: "300-1000元",
    keywords: ["红酒", "葡萄酒", "火腿", "伊比利亚", "酒窖", "西班牙"],
  },
  france: {
    brand: "法国精选",
    categories: ["酒水", "食品"],
    origins: ["法国"],
    uses: ["送礼", "家庭"],
    price: "300-1000元",
    keywords: ["红酒", "葡萄酒", "奶酪", "香槟", "法国"],
  },
  germany: {
    brand: "德国精选",
    categories: ["酒水", "食品"],
    origins: ["德国"],
    uses: ["家庭", "自用"],
    price: "100-300元",
    keywords: ["啤酒", "巧克力", "牛奶", "德国"],
  },
  belgium: {
    brand: "比利时精选",
    categories: ["酒水", "食品"],
    origins: ["比利时"],
    uses: ["送礼", "家庭"],
    price: "100-300元",
    keywords: ["巧克力", "啤酒", "焦糖饼干", "比利时"],
  },
  netherlands: {
    brand: "荷兰精选",
    categories: ["食品"],
    origins: ["荷兰"],
    uses: ["家庭", "自用"],
    price: "100-300元",
    keywords: ["牛奶", "奶粉", "奶酪", "豪达", "荷兰"],
  },
  italy: {
    brand: "意大利精选",
    categories: ["酒水", "食品"],
    origins: ["意大利"],
    uses: ["送礼", "家庭"],
    price: "300-1000元",
    keywords: ["咖啡", "意面", "意大利面", "榛果巧克力", "意大利"],
  },
  switzerland: {
    brand: "瑞士精选",
    categories: ["食品"],
    origins: ["瑞士"],
    uses: ["送礼", "家庭"],
    price: "300-1000元",
    keywords: ["巧克力", "黄油薄脆", "饼干", "瑞士"],
  },
  norway: {
    brand: "挪威精选",
    categories: ["食品", "生鲜"],
    origins: ["挪威"],
    uses: ["家庭", "送礼"],
    price: "100-300元",
    keywords: ["三文鱼", "棕奶酪", "海鲜", "挪威"],
  },
  herbalife: {
    brand: "康宝莱精选",
    categories: ["营养保健"],
    origins: ["美国"],
    uses: ["自用", "送礼", "日常"],
    price: "300-1000元",
    keywords: ["康宝莱", "营养", "代餐", "奶昔", "蛋白", "体重管理"],
  },
  tuoquetang: {
    brand: "佗鹊堂精选",
    categories: ["日用清洁"],
    origins: ["中国"],
    uses: ["自用", "日常", "家庭"],
    price: "100元以下",
    keywords: ["佗鹊堂", "牙膏", "草本", "口腔", "蓝布正", "复生1号"],
  },
  lingchuang: {
    brand: "凌创生物精选",
    categories: ["营养保健"],
    origins: ["中国"],
    uses: ["自用", "日常"],
    price: "300-1000元",
    keywords: ["凌创", "营养", "固体饮料", "PQQ", "氨糖", "透明质酸钠"],
  },
  fruits: {
    brand: "四季水果精选",
    categories: ["食品", "生鲜"],
    origins: ["中国"],
    uses: ["家庭", "送礼"],
    price: "100-300元",
    keywords: ["水果", "生鲜", "应季", "江西", "上饶", "广丰"],
  },
  midaniang: {
    brand: "米大娘精选",
    categories: ["食品"],
    origins: ["中国"],
    uses: ["家庭", "送礼"],
    price: "100-300元",
    keywords: ["米大娘", "大米", "五常", "龙凤山", "粮油", "食用油", "年糕"],
  },
  wangka: {
    brand: "旺咔宠物口粮精选",
    categories: ["宠物"],
    origins: ["全球"],
    uses: ["家庭", "日常"],
    price: "100-300元",
    keywords: ["旺咔", "宠物", "猫粮", "狗粮", "猫罐头", "主食罐", "辅食"],
  },
  amway: {
    brand: "安利日用精选",
    categories: ["日用清洁"],
    origins: ["美国"],
    uses: ["家庭", "日常", "自用"],
    price: "100元以下",
    keywords: ["安利", "日用", "清洁", "牙膏", "个人护理", "家居"],
  },
  marykay: {
    brand: "玫琳凯美肤精选",
    categories: ["美妆护肤"],
    origins: ["美国"],
    uses: ["送礼", "自用"],
    price: "300-1000元",
    keywords: ["玫琳凯", "护肤", "美妆", "精华", "眼霜", "幻时5X"],
  },
  nuskin: {
    brand: "如新美肤精选",
    categories: ["美妆护肤"],
    origins: ["美国"],
    uses: ["送礼", "自用"],
    price: "300-1000元",
    keywords: ["如新", "护肤", "美妆", "净肤", "眼霜", "iO"],
  },
  jianghai: {
    brand: "江海鲜选",
    categories: ["生鲜", "食品"],
    origins: ["中国"],
    uses: ["家庭", "送礼"],
    price: "100-300元",
    keywords: ["江海", "海鲜", "水产", "干贝", "瑶柱", "北海", "北部湾", "海味干货"],
  },
  guangxi: {
    brand: "广西精选",
    categories: ["食品", "生鲜"],
    origins: ["中国"],
    uses: ["家庭", "送礼", "自用"],
    price: "100-300元",
    keywords: ["广西", "北海", "北部湾", "干贝", "瑶柱", "六堡茶", "罗汉果", "柿饼", "海鸭蛋", "牛巴"],
  },
  xinjiang: {
    brand: "新疆精选",
    categories: ["食品", "生鲜"],
    origins: ["中国"],
    uses: ["家庭", "送礼", "自用"],
    price: "100-300元",
    keywords: [
      "新疆", "天山", "草原", "绿洲", "牛羊肉", "葡萄干", "哈密瓜", "香梨",
      "冰糖心苹果", "红枣", "核桃", "巴旦木", "枸杞", "烤馕", "切糕", "奶疙瘩",
      "吐鲁番", "库尔勒", "阿克苏", "喀什", "和田", "伊犁", "阿勒泰",
    ],
  },
  tibet: {
    brand: "西藏精选",
    categories: ["食品", "生鲜"],
    origins: ["中国"],
    uses: ["家庭", "送礼", "自用"],
    price: "100-300元",
    keywords: [
      "西藏", "雪域", "高原", "冰川", "5100", "冰川矿泉水", "牦牛", "牦牛奶",
      "青稞", "糌粑", "酥油茶", "藏红花", "松茸", "灵芝", "牦牛肉干",
      "拉萨", "林芝", "日喀则", "山南", "当雄", "尼木",
    ],
  },
  heilongjiang: {
    brand: "黑龙江精选",
    categories: ["食品", "生鲜"],
    origins: ["中国"],
    uses: ["家庭", "送礼", "自用"],
    price: "100-300元",
    keywords: [
      "黑龙江", "黑土", "五常", "五常大米", "米大娘", "龙凤山", "哈尔滨", "红肠",
      "秋林里道斯", "秋林", "哈尔滨红肠", "百年秋林",
      "克东腐乳", "东宁黑木耳", "饶河", "东北黑蜂", "蜂蜜", "林口滑子蘑",
      "蓝莓", "松子", "雪原", "东北",
    ],
  },
  beijing: {
    brand: "北京精选",
    categories: ["食品", "生鲜"],
    origins: ["中国"],
    uses: ["家庭", "送礼", "自用"],
    price: "100-300元",
    keywords: [
      "北京", "京味", "京畿", "全聚德", "烤鸭", "北京烤鸭", "荷叶饼",
      "京八件", "密云甘栗", "甘栗", "柿子", "冰糖葫芦", "炸酱面",
      "驴打滚", "稻香村", "六必居", "二锅头",
    ],
  },
  zhejiang: {
    brand: "浙江精选",
    categories: ["食品", "生鲜"],
    origins: ["中国"],
    uses: ["家庭", "送礼", "自用"],
    price: "100-300元",
    keywords: [
      "浙江", "江南", "越地", "鉴湖", "古越龙山", "绍兴黄酒", "黄酒",
      "大闸蟹", "龙井", "西湖龙井", "金华火腿", "粽子", "香榧",
      "青瓷", "绍兴", "杭州", "金华",
    ],
  },
  yunnan: {
    brand: "云南精选",
    categories: ["食品", "生鲜"],
    origins: ["中国"],
    uses: ["家庭", "送礼", "自用"],
    price: "100-300元",
    keywords: [
      "云南", "云岭", "高原", "大益", "普洱", "普洱茶", "熟茶",
      "保山咖啡", "小粒咖啡", "宣威火腿", "鲜花饼", "野生菌", "松茸",
      "石榴", "乳扇", "勐海", "普洱市", "保山",
    ],
  },
  hainan: {
    brand: "海南精选",
    categories: ["食品", "生鲜"],
    origins: ["中国"],
    uses: ["家庭", "送礼", "自用"],
    price: "100-300元",
    keywords: [
      "海南", "椰岛", "椰林", "春光", "椰子糖", "椰子", "兴隆咖啡",
      "文昌鸡", "儋州粽子", "芒果", "胡椒", "椰子油", "东郊椰林",
      "文昌", "万宁", "儋州",
    ],
  },
  fujian: {
    brand: "福建精选",
    categories: ["食品", "生鲜"],
    origins: ["中国"],
    uses: ["家庭", "送礼", "自用"],
    price: "100-300元",
    keywords: [
      "福建", "闽南", "八马", "安溪", "铁观音", "乌龙茶", "佛跳墙",
      "福州鱼丸", "鱼丸", "肉燕", "荔枝", "土笋冻", "沙县小吃",
      "武夷岩茶", "大红袍", "福鼎白茶", "厦门", "泉州", "福州",
    ],
  },
  shaanxi: {
    brand: "陕西精选",
    categories: ["食品", "生鲜"],
    origins: ["中国"],
    uses: ["家庭", "送礼", "自用"],
    price: "100-300元",
    keywords: [
      "陕西", "秦川", "长安", "西安", "西凤酒", "凤香型", "凤翔",
      "肉夹馍", "羊肉泡馍", "凉皮", "甑糕", "biangbiang面",
      "洛川苹果", "狗头枣", "黄桂稠酒", "宝鸡",
    ],
  },
  guangdong: {
    brand: "广东精选",
    categories: ["食品", "生鲜"],
    origins: ["中国"],
    uses: ["家庭", "送礼", "自用"],
    price: "100-300元",
    keywords: [
      "广东", "岭南", "广式", "广州", "皇上皇", "腊肠", "腊味",
      "煲仔饭", "虾饺", "烧卖", "叉烧包", "烧鹅", "早茶",
      "荔枝", "陈皮", "潮汕牛肉丸", "顺德",
    ],
  },
  tianjin: {
    brand: "天津精选",
    categories: ["食品", "生鲜"],
    origins: ["中国"],
    uses: ["家庭", "送礼", "自用"],
    price: "100-300元",
    keywords: ["天津", "津门", "桂发祥", "十八街麻花", "麻花", "狗不理", "包子", "耳朵眼炸糕", "煎饼馃子", "板栗", "海河"],
  },
  hebei: {
    brand: "河北精选",
    categories: ["食品", "生鲜"],
    origins: ["中国"],
    uses: ["家庭", "送礼", "自用"],
    price: "100-300元",
    keywords: ["河北", "燕赵", "太行", "六个核桃", "核桃", "核桃乳", "驴肉火烧", "赵州雪花梨", "唐山麻糖", "承德板栗"],
  },
  shanxi: {
    brand: "山西精选",
    categories: ["食品", "生鲜"],
    origins: ["中国"],
    uses: ["家庭", "送礼", "自用"],
    price: "100-300元",
    keywords: ["山西", "晋地", "汾酒", "青花汾酒", "平遥牛肉", "刀削面", "太谷饼", "老陈醋", "沁州黄小米", "平遥"],
  },
  "inner-mongolia": {
    brand: "内蒙古精选",
    categories: ["食品", "生鲜"],
    origins: ["中国"],
    uses: ["家庭", "送礼", "自用"],
    price: "100-300元",
    keywords: ["内蒙古", "草原", "伊利", "牛奶", "奶豆腐", "奶皮子", "风干牛肉", "炒米", "奶茶", "手把肉", "蒙古包"],
  },
  liaoning: {
    brand: "辽宁精选",
    categories: ["食品", "生鲜"],
    origins: ["中国"],
    uses: ["家庭", "送礼", "自用"],
    price: "100-300元",
    keywords: ["辽宁", "辽海", "獐子岛", "海参", "大连", "沟帮子熏鸡", "盘锦大米", "丹东草莓", "大连鲍鱼", "老龙口"],
  },
  jilin: {
    brand: "吉林精选",
    categories: ["食品", "生鲜"],
    origins: ["中国"],
    uses: ["家庭", "送礼", "自用"],
    price: "100-300元",
    keywords: ["吉林", "长白山", "人参", "延边", "辣白菜", "吉林大米", "松子", "蓝莓", "鹿茸", "泉阳泉"],
  },
  shanghai: {
    brand: "上海精选",
    categories: ["食品", "生鲜"],
    origins: ["中国"],
    uses: ["家庭", "送礼", "自用"],
    price: "100-300元",
    keywords: ["上海", "海派", "大白兔", "奶糖", "梨膏糖", "五香豆", "南翔小笼", "生煎", "蟹壳黄", "石库门"],
  },
  jiangsu: {
    brand: "江苏精选",
    categories: ["食品", "生鲜"],
    origins: ["中国"],
    uses: ["家庭", "送礼", "自用"],
    price: "100-300元",
    keywords: ["江苏", "江南", "洋河", "蓝色经典", "阳澄湖", "大闸蟹", "南京盐水鸭", "扬州炒饭", "无锡酱排骨", "碧螺春"],
  },
  anhui: {
    brand: "安徽精选",
    categories: ["食品", "生鲜"],
    origins: ["中国"],
    uses: ["家庭", "送礼", "自用"],
    price: "100-300元",
    keywords: ["安徽", "徽州", "古井贡酒", "古井", "臭鳜鱼", "毛豆腐", "黄山毛峰", "符离集烧鸡", "砀山梨", "徽派"],
  },
  jiangxi: {
    brand: "江西精选",
    categories: ["食品", "生鲜"],
    origins: ["中国"],
    uses: ["家庭", "送礼", "自用"],
    price: "100-300元",
    keywords: ["江西", "赣鄱", "江中", "猴姑饼干", "赣南脐橙", "南昌拌粉", "瓦罐汤", "庐山云雾茶", "南丰蜜桔", "景德镇"],
  },
  shandong: {
    brand: "山东精选",
    categories: ["食品", "生鲜"],
    origins: ["中国"],
    uses: ["家庭", "送礼", "自用"],
    price: "100-300元",
    keywords: ["山东", "齐鲁", "青岛啤酒", "青啤", "德州扒鸡", "烟台苹果", "章丘大葱", "周村烧饼", "潍坊萝卜", "阿胶"],
  },
  henan: {
    brand: "河南精选",
    categories: ["食品", "生鲜"],
    origins: ["中国"],
    uses: ["家庭", "送礼", "自用"],
    price: "100-300元",
    keywords: ["河南", "中原", "双汇", "火腿肠", "烩面", "胡辣汤", "道口烧鸡", "开封灌汤包", "铁棍山药", "新郑红枣"],
  },
  hubei: {
    brand: "湖北精选",
    categories: ["食品", "生鲜"],
    origins: ["中国"],
    uses: ["家庭", "送礼", "自用"],
    price: "100-300元",
    keywords: ["湖北", "荆楚", "周黑鸭", "鸭脖", "热干面", "武昌鱼", "莲藕排骨汤", "孝感麻糖", "秭归脐橙", "黄鹤楼"],
  },
  hunan: {
    brand: "湖南精选",
    categories: ["食品", "生鲜"],
    origins: ["中国"],
    uses: ["家庭", "送礼", "自用"],
    price: "100-300元",
    keywords: ["湖南", "潇湘", "绝味", "鸭脖", "臭豆腐", "剁椒鱼头", "湘西腊肉", "糖油粑粑", "米粉", "君山银针"],
  },
  chongqing: {
    brand: "重庆精选",
    categories: ["食品", "生鲜"],
    origins: ["中国"],
    uses: ["家庭", "送礼", "自用"],
    price: "100-300元",
    keywords: ["重庆", "山城", "乌江", "榨菜", "火锅", "小面", "毛血旺", "酸辣粉", "陈麻花", "雾都"],
  },
  sichuan: {
    brand: "四川精选",
    categories: ["食品", "生鲜"],
    origins: ["中国"],
    uses: ["家庭", "送礼", "自用"],
    price: "100-300元",
    keywords: ["四川", "天府", "五粮液", "火锅", "担担面", "麻辣兔头", "腊肉", "郫县豆瓣", "成都", "竹椅"],
  },
  gansu: {
    brand: "甘肃精选",
    categories: ["食品", "生鲜"],
    origins: ["中国"],
    uses: ["家庭", "送礼", "自用"],
    price: "100-300元",
    keywords: ["甘肃", "丝路", "敦煌", "兰州牛肉面", "马子禄", "手抓羊肉", "兰州百合", "白兰瓜", "杏皮水", "枸杞"],
  },
  qinghai: {
    brand: "青海精选",
    categories: ["食品", "生鲜"],
    origins: ["中国"],
    uses: ["家庭", "送礼", "自用"],
    price: "100-300元",
    keywords: ["青海", "青海湖", "高原", "天佑德", "青稞酒", "牦牛肉", "青海湖酸奶", "酿皮", "甜醅", "冬虫夏草"],
  },
  ningxia: {
    brand: "宁夏精选",
    categories: ["食品", "生鲜"],
    origins: ["中国"],
    uses: ["家庭", "送礼", "自用"],
    price: "100-300元",
    keywords: ["宁夏", "贺兰山", "塞上江南", "百瑞源", "枸杞", "盐池滩羊", "贺兰山葡萄酒", "沙湖大鱼头", "硒砂瓜"],
  },
  taiwan: {
    brand: "台湾精选",
    categories: ["食品", "生鲜"],
    origins: ["中国"],
    uses: ["家庭", "送礼", "自用"],
    price: "100-300元",
    keywords: ["台湾", "宝岛", "微热山丘", "凤梨酥", "珍珠奶茶", "牛肉面", "卤肉饭", "太阳饼", "高山茶", "凤梨"],
  },
  "hong-kong": {
    brand: "香港精选",
    categories: ["食品", "生鲜"],
    origins: ["中国"],
    uses: ["家庭", "送礼", "自用"],
    price: "100-300元",
    keywords: ["香港", "维港", "美心", "月饼", "虾饺", "烧鹅", "蛋挞", "菠萝包", "丝袜奶茶", "老婆饼"],
  },
  macau: {
    brand: "澳门精选",
    categories: ["食品", "生鲜"],
    origins: ["中国"],
    uses: ["家庭", "送礼", "自用"],
    price: "100-300元",
    keywords: ["澳门", "濠江", "钜记", "杏仁饼", "葡挞", "猪肉干", "花生糖", "水蟹粥", "非洲鸡", "议事亭前地"],
  },
  provinces: {
    brand: "全国省份精选",
    categories: ["食品", "生鲜"],
    origins: ["中国"],
    uses: ["家庭", "送礼", "自用"],
    price: "100-300元",
    keywords: [
      "全国", "省份", "省级", "地方", "特产", "精选", "34", "城市",
      ...mibanProvinceCollections.flatMap(province => [
        province.name,
        province.shortName,
        province.region,
        province.eyebrow,
        ...province.featured,
      ]),
    ],
  },
};

function normalize(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, "");
}

export function getMibanLimitedBrandMeta(slug: string): MibanLimitedBrandMeta {
  return (
    MIBAN_LIMITED_BRAND_META[slug] ?? {
      brand: slug,
      categories: [],
      origins: [],
      uses: [],
      price: "",
      keywords: [],
    }
  );
}

export function getMibanLimitedBrandSearchText(slug: string): string {
  const meta = getMibanLimitedBrandMeta(slug);
  return normalize(
    [
      slug,
      meta.brand,
      meta.price,
      ...meta.keywords,
      ...meta.categories,
      ...meta.origins,
      ...meta.uses,
    ].join(" ")
  );
}

export function matchesMibanLimitedBrand(
  slug: string,
  query: string,
  selected: Partial<Record<MibanLimitedFilterGroupKey, string[]>>
): boolean {
  const meta = getMibanLimitedBrandMeta(slug);
  const needle = normalize(query);
  if (needle && !getMibanLimitedBrandSearchText(slug).includes(needle)) {
    return false;
  }
  if (selected.brand?.length && !selected.brand.includes(slug)) return false;
  if (selected.category?.length && !selected.category.some(value => meta.categories.includes(value))) {
    return false;
  }
  if (selected.origin?.length && !selected.origin.some(value => meta.origins.includes(value))) {
    return false;
  }
  if (selected.use?.length && !selected.use.some(value => meta.uses.includes(value))) {
    return false;
  }
  if (selected.price?.length && !selected.price.includes(meta.price)) return false;
  return true;
}
