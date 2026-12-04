import { WANGKA_ASSETS, WANGKA_BATCH1_ASSETS } from "./wangka-selection-assets";
import { WANGKA_BATCH2_CONTENT } from "./wangka-batch2-content";
import { WANGKA_BATCH3_CONTENT } from "./wangka-batch3-content";

export type WangkaContent = {
  key: string;
  section:
    | "猫主食"
    | "猫辅食"
    | "犬主食"
    | "犬零食"
    | "犬猫零食"
    | "犬猫辅食"
    | "犬辅食"
    | "宠物护理";
  card: {
    eyebrow: string;
    title: string;
    badge: string;
    tags: string[];
    spec: string;
    image: string;
    imageAlt: string;
  };
  detail: {
    documentTitle: string;
    brand: string;
    brandAccent?: string;
    accent?: string;
    title: string;
    edition: string;
    tags: string[];
    specs: string[];
    netContent: string;
    unitLabel: "罐" | "盒" | "包" | "袋" | "管";
    unitNetContent: string;
    heroImage: string;
    heroAlt: string;
    posters: Array<{ src: string; alt: string }>;
    video?: {
      src: string;
      poster: string;
      title: string;
      duration: string;
      caption: string;
    };
    sceneNote: string;
    original: { image: string; alt: string; note: string };
    profile: Array<{ label: string; value: string }>;
    nutrition: Array<{ label: string; value: string; unit: string }>;
    energy: { value: string; unit: string };
    taurine: { label: string; value: string; note: string } | null;
    labelNote: string;
    ingredients: Array<{ text: string; note?: string }>;
    feeding: {
      intro: string;
      table?: {
        headers: string[];
        rows: string[][];
      } | null;
      notes: string[];
    };
    sources: Array<{ label: string; url: string; note?: string }>;
    sourceFinal: string;
    endLine: string;
  };
};

export const WANGKA_PRODUCT_ORDER = [
  "wangka-granatapet-surf-turf",
  "wangka-granatapet-wild-huhn",
  "wangka-mjamjam-duett-pute",
  "wangka-mjamjam-duett-rind",
  "wangka-goodstuff-pferd-apfel",
  "wangka-goodstuff-ente-huhn-kuerbis",
  "wangka-goodstuff-wild-huhn",
  "wangka-bubalicious-roe-sarna",
  "wangka-katzenliebe-bio-ente",
  "wangka-puro-miau-fiesta",
  "wangka-felia-winter-gefluegel",
  "wangka-felia-junior-huhn",
  "wangka-felia-huhn",
  "wangka-felia-seehecht",
  "wangka-felia-hirsch",
  "wangka-cookas-beef-salmon",
  "wangka-cookas-chicken-catnip",
  "wangka-baltica-cielecina",
  "wangka-baltica-gesina",
  "wangka-eden-organic-trout",
  "wangka-bettys-wild-gefluegel-prei",
  "wangka-bettys-hirsch-kartoffel",
  "wangka-bettys-pferd-kartoffel-distel",
  "wangka-bettys-kangaroo-kartoffel",
  "wangka-ruitomo-seafood",
  "wangka-ruitomo-hirsch",
  "wangka-ruitomo-pferd",
  "wangka-fred-champions-turkey-pumpkin",
  "wangka-fred-tricolore",
  "wangka-fred-halloween-biscuits",
  "wangka-fred-veggie-squares",
  "wangka-cookas-rainbow-dogfetti",
  "wangka-terra-canis-puppy-chicken-pumpkin",
  "wangka-terra-canis-puppy-beef-apple",
  "wangka-pets-truly-wipes",
  "wangka-strayz-salmon-potato",
  "wangka-deserve-crocodile",
  "wangka-muvore-shrimp",
  "wangka-muvore-quail-neck",
  "wangka-muvore-crocodile",
  "wangka-herzenshund-winter-zauber",
  "wangka-cookas-real-venison",
] as const;

export const WANGKA_CONTENT: Record<string, WangkaContent> = {
  "wangka-granatapet-surf-turf": {
    key: "wangka-granatapet-surf-turf",
    section: "猫主食",
    card: {
      eyebrow: "GranataPet · DeliCATessen",
      title: "牛肉海鲜主食罐",
      badge: "夏季限定",
      tags: ["夏季限定", "德国制造", "成猫"],
      spec: "200g/罐 / Pâté 肉泥",
      image: WANGKA_ASSETS.official,
      imageAlt: "GranataPet 牛肉海鲜主食罐200g原装粉蓝夏季限定包装",
    },
    detail: {
      documentTitle: "GranataPet 牛肉与海鲜主食罐 · 旺咔精选",
      brand: "GranataPet",
      brandAccent: "DeliCATessen",
      title: "牛肉与海鲜主食罐",
      edition: "Summer Edition · Surf'n'Turf",
      tags: ["夏季限定", "德国制造", "成猫"],
      specs: ["200g/罐", "成猫全价湿粮", "Pâté 肉泥"],
      netContent: "200g/罐",
      unitLabel: "罐",
      unitNetContent: "1罐 = 200g",
      heroImage: WANGKA_ASSETS.card,
      heroAlt: "GranataPet DeliCATessen Summer Edition Surf'n'Turf 牛肉与海鲜主食罐200g商品场景",
      posters: [
        { src: WANGKA_ASSETS.detail01, alt: "GranataPet DeliCATessen 夏季限定牛肉海鲜主食罐品牌主视觉" },
        { src: WANGKA_ASSETS.detail02, alt: "Surf'n'Turf 牛肉与海鲜配方场景示意，非开罐实拍" },
        { src: WANGKA_ASSETS.detail03, alt: "石榴籽、三文鱼油与绿唇贻贝配方原料场景示意" },
        { src: WANGKA_ASSETS.detail04, alt: "成猫用餐日常与肉泥质地场景示意，非开罐实拍" },
      ],
      sceneNote: "原料与肉泥图片为场景示意，不等同开罐实拍；原包装请点击主图上的“查看原装”。",
      original: {
        image: WANGKA_ASSETS.official,
        alt: "GranataPet Summer Edition Surf'n'Turf 牛肉与海鲜200g原装罐，粉蓝海洋主题包装",
        note: "官网同款包装图，与实物的 Surf'n'Turf 牛肉与海鲜款对应。配方与营养请以收到的实物标签为准。",
      },
      profile: [
        { label: "食品类型", value: "成猫全价湿粮" },
        { label: "配方口味", value: "牛肉与海鲜" },
        { label: "制造地", value: "德国" },
        { label: "净含量", value: "200g/罐" },
        { label: "质地", value: "Pâté 肉泥" },
      ],
      nutrition: [
        { label: "蛋白质", value: "10.8", unit: "%" },
        { label: "脂肪", value: "8.5", unit: "%" },
        { label: "粗灰分", value: "2.4", unit: "%" },
        { label: "粗纤维", value: "0.4", unit: "%" },
        { label: "水分", value: "75", unit: "%" },
      ],
      energy: { value: "126", unit: "kcal/100g" },
      taurine: { label: "牛磺酸添加量", value: "1500 mg/kg", note: "为每千克食品的营养添加量，非每罐含量。" },
      labelNote: "配方与营养请以收到的实物标签为准。",
      ingredients: [
        {
          text: "牛肉与海鲜70%（牛肉60%，包含肌肉、心、肝、肺；海鲜10%），牛肉与鱼高汤26.9%，石榴籽1%，三文鱼油1%，矿物质1%，绿唇贻贝0.1%。",
          note: "按实物标签整理。官网配方表未单列绿唇贻贝0.1%，此处依据实物标签补充；不同批次请以收到的包装为准。",
        },
      ],
      feeding: {
        intro: "按体重与活动状态参考，以下为每日总喂食量。",
        table: {
          headers: ["体重kg", "室内 / 绝育g/日", "活跃g/日"],
          rows: [
            ["2–3", "105–140", "170–225"],
            ["4–5", "175–200", "270–315"],
            ["6–7", "225–250", "355–390"],
            ["8–10", "275–320", "430–500"],
          ],
        },
        notes: [
          "根据猫咪年龄、体态与活动量调整，换粮请逐步过渡。",
          "常备清洁饮水，建议室温喂食。",
          "开罐后冷藏保存，并尽快食用。",
        ],
      },
      sources: [
        {
          label: "GranataPet 官网 · 同款产品页",
          url: "https://www.granatapet.de/sommeredition-surf-n-turf-200-g-196673",
          note: "本页依据官网 Surf’n’Turf 牛肉与海鲜同款资料及实物标签整理，不与其他夏季限定或常规口味共用配方与营养数据。",
        },
        {
          label: "Zooplus · DeliCATessen 系列",
          url: "https://www.zooplus.com/shop/cats/canned_cat_food_pouches/granatapet/1949335",
          note: "参考该系列 Summer Edition Surf'n'Turf 对应配方与喂食资料，并非页面默认口味的营养数值。",
        },
      ],
      sourceFinal: "配方与营养请以收到的实物标签为准。",
      endLine: "一餐好好吃，日常好好相伴。",
    },
  },
  "wangka-bubalicious-roe-sarna": {
    key: "wangka-bubalicious-roe-sarna",
    section: "猫主食",
    card: {
      eyebrow: "BUBYlicious · More Meat",
      title: "狍鹿肉单一蛋白主食罐",
      badge: "单一蛋白",
      tags: ["单一蛋白", "无谷", "成猫"],
      spec: "185g/罐 / 细腻肉泥",
      image: WANGKA_BATCH1_ASSETS["wangka-bubalicious-roe-sarna"].listCard,
      imageAlt: "BUBYlicious More Meat 狍鹿肉单一蛋白成猫主食罐185g黑红包装",
    },
    detail: {
      documentTitle: "BUBYlicious 狍鹿肉单一蛋白主食罐 · 旺咔精选",
      brand: "BUBYlicious",
      brandAccent: "More Meat",
      title: "狍鹿肉单一蛋白主食罐",
      edition: "Adult Monoprotein · Roe Deer",
      tags: ["单一蛋白", "无谷", "成猫"],
      specs: ["185g/罐", "成猫全价湿粮", "细腻肉泥"],
      netContent: "185g/罐",
      unitLabel: "罐",
      unitNetContent: "1罐 = 185g",
      heroImage: WANGKA_BATCH1_ASSETS["wangka-bubalicious-roe-sarna"].card,
      heroAlt: "BUBYlicious More Meat 狍鹿肉单一蛋白成猫主食罐185g商品场景",
      posters: [
        {
          src: WANGKA_BATCH1_ASSETS["wangka-bubalicious-roe-sarna"].detail01,
          alt: "BUBYlicious 狍鹿肉单一蛋白主食罐品牌主视觉",
        },
        {
          src: WANGKA_BATCH1_ASSETS["wangka-bubalicious-roe-sarna"].detail02,
          alt: "狍鹿肉与磷虾油配方场景示意，非开罐实拍",
        },
        {
          src: WANGKA_BATCH1_ASSETS["wangka-bubalicious-roe-sarna"].detail03,
          alt: "狍鹿肉、磷虾油与矿物质原料场景示意",
        },
        {
          src: WANGKA_BATCH1_ASSETS["wangka-bubalicious-roe-sarna"].detail04,
          alt: "成猫用餐日常与细腻肉泥场景示意，非开罐实拍",
        },
      ],
      sceneNote: "原料与肉泥图片为场景示意，不等同开罐实拍；原包装请点击主图上的“查看原装”。",
      original: {
        image: WANGKA_BATCH1_ASSETS["wangka-bubalicious-roe-sarna"].official,
        alt: "BUBYlicious More Meat 狍鹿肉单一蛋白成猫主食罐185g原装黑红包装",
        note: "官网同款包装图，与实物的 ROE SARNA 狍鹿肉款对应。官网标注 98.8% 狍鹿肉，罐身标注 99% 动物性原料，为 98.8% 狍鹿肉加 0.2% 磷虾油。配方与营养请以收到的实物标签为准。",
      },
      profile: [
        { label: "食品类型", value: "成猫全价湿粮" },
        { label: "配方口味", value: "狍鹿肉（单一动物蛋白）" },
        { label: "制造地", value: "波兰品牌（工厂未披露）" },
        { label: "净含量", value: "185g/罐" },
        { label: "质地", value: "细腻肉泥" },
      ],
      nutrition: [
        { label: "蛋白质", value: "11.1", unit: "%" },
        { label: "脂肪", value: "7.0", unit: "%" },
        { label: "粗灰分", value: "1.5", unit: "%" },
        { label: "粗纤维", value: "0.3", unit: "%" },
        { label: "水分", value: "80", unit: "%" },
      ],
      energy: { value: "106.33", unit: "kcal/100g" },
      taurine: {
        label: "牛磺酸添加量",
        value: "2400 mg/kg",
        note: "为每千克食品的营养添加量，非每罐含量。",
      },
      labelNote: "配方与营养请以收到的实物标签为准。",
      ingredients: [
        {
          text: "98.8% 狍鹿（70% 肌肉肉、28.8% 肉汤）、1% 矿物质、0.2% 磷虾油。",
          note: "按官网配方整理。罐身标注 99% 动物性原料，即 98.8% 狍鹿肉加 0.2% 磷虾油；不同批次请以收到的包装为准。",
        },
      ],
      feeding: {
        intro: "按体重参考，以下为官网建议的每日总喂食量。",
        table: {
          headers: ["体重kg", "每日喂食量g/日"],
          rows: [
            ["2–5", "147–271"],
            ["5–8", "271–371"],
            ["8–10", "371–431"],
            ["10–12", "431–487"],
            ["12–15", "487–566"],
          ],
        },
        notes: [
          "根据猫咪年龄、体态与活动量调整，换粮请用 7 天逐步过渡。",
          "常备清洁饮水，建议在室温下、主人看护时喂食。",
          "开罐后冷藏保存，并尽快食用。",
        ],
      },
      sources: [
        {
          label: "BUBAlicious 官网 · 狍鹿肉 185g 产品页",
          url: "https://www.bubapet.pl/bubalicious/1311-bubalicious-more-meat-karma-dla-kota-mono-pure-185-g-sarna-8707.html",
          note: "本页依据官网 ROE SARNA 狍鹿肉单一蛋白配方及实物标签整理，EAN 5907173287076、SKU 8707。",
        },
        {
          label: "BUBAlicious 官网 · More Meat 系列",
          url: "https://www.bubapet.pl/79-bubalicious",
          note: "参考该系列单一蛋白、无谷配方与喂食资料，不与其他口味共用营养数值。",
        },
      ],
      sourceFinal: "配方与营养请以收到的实物标签为准。",
      endLine: "一餐好好吃，日常好好相伴。",
    },
  },
  "wangka-goodstuff-pferd-apfel": {
    key: "wangka-goodstuff-pferd-apfel",
    section: "猫主食",
    card: {
      eyebrow: "The Good Stuff · For Cats",
      title: "马肉配苹果主食罐",
      badge: "单一蛋白",
      tags: ["单一蛋白", "无谷", "成猫"],
      spec: "200g/罐 / 肉泥",
      image: WANGKA_BATCH1_ASSETS["wangka-goodstuff-pferd-apfel"].listCard,
      imageAlt: "The Good Stuff 马肉配苹果成猫主食罐200g白底黑标包装",
    },
    detail: {
      documentTitle: "The Good Stuff 马肉配苹果主食罐 · 旺咔精选",
      brand: "The Good Stuff",
      brandAccent: "For Cats",
      title: "马肉配苹果主食罐",
      edition: "Pferd mit Apfel · Horse with Apple",
      tags: ["单一蛋白", "无谷", "成猫"],
      specs: ["200g/罐", "成猫全价湿粮", "肉泥"],
      netContent: "200g/罐",
      unitLabel: "罐",
      unitNetContent: "1罐 = 200g",
      heroImage: WANGKA_BATCH1_ASSETS["wangka-goodstuff-pferd-apfel"].card,
      heroAlt: "The Good Stuff 马肉配苹果成猫主食罐200g商品场景",
      posters: [
        {
          src: WANGKA_BATCH1_ASSETS["wangka-goodstuff-pferd-apfel"].detail01,
          alt: "The Good Stuff 马肉配苹果主食罐品牌主视觉",
        },
        {
          src: WANGKA_BATCH1_ASSETS["wangka-goodstuff-pferd-apfel"].detail02,
          alt: "马肉与苹果配方场景示意，非开罐实拍",
        },
        {
          src: WANGKA_BATCH1_ASSETS["wangka-goodstuff-pferd-apfel"].detail03,
          alt: "马肉、苹果与矿物质原料场景示意",
        },
        {
          src: WANGKA_BATCH1_ASSETS["wangka-goodstuff-pferd-apfel"].detail04,
          alt: "成猫用餐日常与肉泥质地场景示意，非开罐实拍",
        },
      ],
      sceneNote: "原料与肉泥图片为场景示意，不等同开罐实拍；原包装请点击主图上的“查看原装”。",
      original: {
        image: WANGKA_BATCH1_ASSETS["wangka-goodstuff-pferd-apfel"].official,
        alt: "The Good Stuff 马肉配苹果成猫主食罐200g原装白底黑标包装",
        note: "官网同款包装图，与实物的 Pferd mit Apfel 马肉配苹果款对应。配方与营养请以收到的实物标签为准。",
      },
      profile: [
        { label: "食品类型", value: "成猫全价湿粮" },
        { label: "配方口味", value: "马肉配苹果（单一动物蛋白）" },
        { label: "制造地", value: "德国制造" },
        { label: "净含量", value: "200g/罐" },
        { label: "质地", value: "肉泥" },
      ],
      nutrition: [
        { label: "蛋白质", value: "11.0", unit: "%" },
        { label: "脂肪", value: "5.0", unit: "%" },
        { label: "粗灰分", value: "2.0", unit: "%" },
        { label: "粗纤维", value: "0.3", unit: "%" },
        { label: "水分", value: "79", unit: "%" },
      ],
      energy: { value: "95", unit: "kcal/100g" },
      taurine: {
        label: "牛磺酸添加量",
        value: "1000 mg/kg",
        note: "为每千克食品的营养添加量，非每罐含量。",
      },
      labelNote: "配方与营养请以收到的实物标签为准。",
      ingredients: [
        {
          text: "70% 马肉（肉、心、肺、胃、肝）、24.9% 肉汤、4% 苹果、1% 矿物质、0.1% 猫薄荷。",
          note: "按官网配方整理。官网标注 70% 新鲜马肉与内脏，单一动物蛋白；不同批次请以收到的包装为准。",
        },
      ],
      feeding: {
        intro: "官网建议成猫每日按体重 50–80 g/kg 喂食，以下为换算参考。",
        table: {
          headers: ["体重kg", "每日喂食量g/日"],
          rows: [
            ["3", "150–240"],
            ["4", "200–320"],
            ["5", "250–400"],
            ["6", "300–480"],
            ["8", "400–640"],
          ],
        },
        notes: [
          "根据猫咪年龄、体态与活动量调整，换粮请逐步过渡。",
          "常备清洁饮水，建议室温喂食。",
          "开罐后 3–6 °C 冷藏，并在 24 小时内吃完。",
        ],
      },
      sources: [
        {
          label: "The Good Stuff 官网 · Pferd mit Apfel",
          url: "https://the-goodstuff.com/de/katzenfutter/pferd-mit-apfel",
          note: "本页依据官网马肉配苹果 200g 同款资料及实物标签整理，不与其他口味共用配方与营养数据。",
        },
        {
          label: "Fressnapf · The Good Stuff 马肉配苹果",
          url: "https://www.fressnapf.de/p/the-goodstuff-pferd-mit-apfel-12x200-g-4365443/",
          note: "参考零售页的配料、营养与喂食资料，数值与官网一致。",
        },
      ],
      sourceFinal: "配方与营养请以收到的实物标签为准。",
      endLine: "一餐好好吃，日常好好相伴。",
    },
  },
  "wangka-goodstuff-ente-huhn-kuerbis": {
    key: "wangka-goodstuff-ente-huhn-kuerbis",
    section: "猫主食",
    card: {
      eyebrow: "The Good Stuff · For Cats",
      title: "鸭肉鸡肉配南瓜主食罐",
      badge: "双肉配方",
      tags: ["双肉配方", "无谷", "成猫"],
      spec: "200g/罐 / 肉泥",
      image: WANGKA_BATCH1_ASSETS["wangka-goodstuff-ente-huhn-kuerbis"].listCard,
      imageAlt: "The Good Stuff 鸭肉鸡肉配南瓜成猫主食罐200g白底黑标包装",
    },
    detail: {
      documentTitle: "The Good Stuff 鸭肉鸡肉配南瓜主食罐 · 旺咔精选",
      brand: "The Good Stuff",
      brandAccent: "For Cats",
      title: "鸭肉与鸡肉配南瓜主食罐",
      edition: "Ente & Huhn mit Kürbis · Duck & Chicken with Pumpkin",
      tags: ["双肉配方", "无谷", "成猫"],
      specs: ["200g/罐", "成猫全价湿粮", "肉泥"],
      netContent: "200g/罐",
      unitLabel: "罐",
      unitNetContent: "1罐 = 200g",
      heroImage: WANGKA_BATCH1_ASSETS["wangka-goodstuff-ente-huhn-kuerbis"].card,
      heroAlt: "The Good Stuff 鸭肉鸡肉配南瓜成猫主食罐200g商品场景",
      posters: [
        {
          src: WANGKA_BATCH1_ASSETS["wangka-goodstuff-ente-huhn-kuerbis"].detail01,
          alt: "The Good Stuff 鸭肉鸡肉配南瓜主食罐品牌主视觉",
        },
        {
          src: WANGKA_BATCH1_ASSETS["wangka-goodstuff-ente-huhn-kuerbis"].detail02,
          alt: "鸭肉、鸡肉与南瓜配方场景示意，非开罐实拍",
        },
        {
          src: WANGKA_BATCH1_ASSETS["wangka-goodstuff-ente-huhn-kuerbis"].detail03,
          alt: "鸭肉、鸡肉、南瓜与矿物质原料场景示意",
        },
        {
          src: WANGKA_BATCH1_ASSETS["wangka-goodstuff-ente-huhn-kuerbis"].detail04,
          alt: "成猫用餐日常与肉泥质地场景示意，非开罐实拍",
        },
      ],
      sceneNote: "原料与肉泥图片为场景示意，不等同开罐实拍；原包装请点击主图上的“查看原装”。",
      original: {
        image: WANGKA_BATCH1_ASSETS["wangka-goodstuff-ente-huhn-kuerbis"].official,
        alt: "The Good Stuff 鸭肉鸡肉配南瓜成猫主食罐200g原装白底黑标包装",
        note: "官网同款包装图，与实物的 Ente & Huhn mit Kürbis 鸭肉鸡肉配南瓜款对应。配方与营养请以收到的实物标签为准。",
      },
      profile: [
        { label: "食品类型", value: "成猫全价湿粮" },
        { label: "配方口味", value: "鸭肉、鸡肉配南瓜" },
        { label: "制造地", value: "德国制造" },
        { label: "净含量", value: "200g/罐" },
        { label: "质地", value: "肉泥" },
      ],
      nutrition: [
        { label: "蛋白质", value: "10.5", unit: "%" },
        { label: "脂肪", value: "7.0", unit: "%" },
        { label: "粗灰分", value: "2.0", unit: "%" },
        { label: "粗纤维", value: "0.3", unit: "%" },
        { label: "水分", value: "78", unit: "%" },
      ],
      energy: { value: "97", unit: "kcal/100g" },
      taurine: {
        label: "牛磺酸添加量",
        value: "1000 mg/kg",
        note: "为每千克食品的营养添加量，非每罐含量。",
      },
      labelNote: "配方与营养请以收到的实物标签为准。",
      ingredients: [
        {
          text: "40% 鸡肉（肉、心、肝、胃）、29% 肉汤、26% 鸭肉（肉、心）、4% 南瓜、0.9% 矿物质、0.1% 猫薄荷。",
          note: "按官网配方整理。官网标注 40% 鸡肉加 26% 鸭肉，合计 66% 肉含量；不同批次请以收到的包装为准。",
        },
      ],
      feeding: {
        intro: "官网建议成猫每日按体重 50–80 g/kg 喂食，以下为换算参考。",
        table: {
          headers: ["体重kg", "每日喂食量g/日"],
          rows: [
            ["3", "150–240"],
            ["4", "200–320"],
            ["5", "250–400"],
            ["6", "300–480"],
            ["8", "400–640"],
          ],
        },
        notes: [
          "根据猫咪年龄、体态与活动量调整，换粮请逐步过渡。",
          "常备清洁饮水，建议室温喂食。",
          "开罐后 3–6 °C 冷藏，并在 24 小时内吃完。",
        ],
      },
      sources: [
        {
          label: "The Good Stuff 官网 · Ente & Huhn mit Kürbis",
          url: "https://the-goodstuff.com/de/katzenfutter/ente-huhn-mit-kuerbis",
          note: "本页依据官网鸭肉鸡肉配南瓜 200g 同款资料及实物标签整理，不与其他口味共用配方与营养数据。",
        },
        {
          label: "EquusVitalis · The Good Stuff 鸭肉鸡肉南瓜",
          url: "https://www.equusvitalis.ch/de-CH/the-goodstuff/ente-huhn-mit-kuerbis",
          note: "参考零售页的配料、营养与喂食资料，数值与官网一致。",
        },
      ],
      sourceFinal: "配方与营养请以收到的实物标签为准。",
      endLine: "一餐好好吃，日常好好相伴。",
    },
  },
  "wangka-granatapet-wild-huhn": {
    key: "wangka-granatapet-wild-huhn",
    section: "猫主食",
    card: {
      eyebrow: "GranataPet · DeliCATessen",
      title: "野味鸡心主食罐",
      badge: "20周年限定",
      tags: ["20周年限定", "无谷", "成猫"],
      spec: "200g/罐 / Pâté 肉泥",
      image: WANGKA_BATCH1_ASSETS["wangka-granatapet-wild-huhn"].listCard,
      imageAlt: "GranataPet DeliCATessen 20周年限定野味与鸡心成猫主食罐200g黑金包装",
    },
    detail: {
      documentTitle: "GranataPet 野味与鸡心主食罐 · 旺咔精选",
      brand: "GranataPet",
      brandAccent: "DeliCATessen",
      title: "野味与鸡心主食罐",
      edition: "20 Years Anniversary · Wild & Hühnerherzen",
      tags: ["20周年限定", "无谷", "成猫"],
      specs: ["200g/罐", "成猫全价湿粮", "Pâté 肉泥"],
      netContent: "200g/罐",
      unitLabel: "罐",
      unitNetContent: "1罐 = 200g",
      heroImage: WANGKA_BATCH1_ASSETS["wangka-granatapet-wild-huhn"].card,
      heroAlt: "GranataPet 20周年限定野味与鸡心成猫主食罐200g商品场景",
      posters: [
        {
          src: WANGKA_BATCH1_ASSETS["wangka-granatapet-wild-huhn"].detail01,
          alt: "GranataPet 20周年限定野味与鸡心主食罐品牌主视觉",
        },
        {
          src: WANGKA_BATCH1_ASSETS["wangka-granatapet-wild-huhn"].detail02,
          alt: "野味与鸡心配方场景示意，非开罐实拍",
        },
        {
          src: WANGKA_BATCH1_ASSETS["wangka-granatapet-wild-huhn"].detail03,
          alt: "野味、鸡心、石榴籽与三文鱼油原料场景示意",
        },
        {
          src: WANGKA_BATCH1_ASSETS["wangka-granatapet-wild-huhn"].detail04,
          alt: "成猫用餐日常与肉泥质地场景示意，非开罐实拍",
        },
      ],
      sceneNote: "原料与肉泥图片为场景示意，不等同开罐实拍；原包装请点击主图上的“查看原装”。",
      original: {
        image: WANGKA_BATCH1_ASSETS["wangka-granatapet-wild-huhn"].official,
        alt: "GranataPet DeliCATessen 20周年限定野味与鸡心成猫主食罐200g原装包装",
        note: "官网同款包装图，与实物的 20 Years Anniversary 黑金罐对应。配方与营养请以收到的实物标签为准。",
      },
      profile: [
        { label: "食品类型", value: "成猫全价湿粮" },
        { label: "配方口味", value: "野味与鸡心" },
        { label: "制造地", value: "德国制造" },
        { label: "净含量", value: "200g/罐" },
        { label: "质地", value: "Pâté 肉泥" },
      ],
      nutrition: [
        { label: "蛋白质", value: "10.4", unit: "%" },
        { label: "脂肪", value: "5.5", unit: "%" },
        { label: "粗灰分", value: "3.0", unit: "%" },
        { label: "粗纤维", value: "0.4", unit: "%" },
        { label: "水分", value: "78", unit: "%" },
      ],
      energy: { value: "98", unit: "kcal/100g" },
      taurine: { label: "牛磺酸添加量", value: "1500 mg/kg", note: "为每千克食品的营养添加量，非每罐含量。" },
      labelNote: "配方与营养请以收到的实物标签为准。",
      ingredients: [
        {
          text: "野味与鸡心70%（野味60%，含肌肉、心、肝、肺；鸡心10%）、肉汤27.4%、石榴籽1%、矿物质1%、三文鱼油0.5%、绿唇贻贝0.1%。",
          note: "按官网配方整理。官网标注野味与鸡心合计 70%，并添加石榴籽、三文鱼油与新西兰绿唇贻贝；不同批次请以收到的包装为准。",
        },
      ],
      feeding: {
        intro: "官网喂食计算器为动态加载；以下沿用 DeliCATessen 系列建议，仅供成猫参考。",
        table: {
          headers: ["体重kg", "室内 / 绝育g/日", "活跃g/日"],
          rows: [
            ["2–3", "105–140", "170–225"],
            ["4–5", "175–200", "270–315"],
            ["6–7", "225–250", "355–390"],
            ["8–10", "275–320", "430–500"],
          ],
        },
        notes: [
          "根据猫咪年龄、体态与活动量调整，换粮请逐步过渡。",
          "常备清洁饮水，建议室温喂食。",
          "开罐后 3–6 °C 冷藏，并尽快食用。",
        ],
      },
      sources: [
        {
          label: "GranataPet 官网 · Jubiläumsedition Wild & Hühnerherzen",
          url: "https://www.granatapet.de/jubilaeumsedition-wild-huehnerherzen-mit-lachsoel-200-g-191630",
          note: "本页依据官网 20 周年限定 200g 同款资料及实物标签整理，配料、营养分析与牛磺酸均取自官网德文产品页。",
        },
        {
          label: "Zooplus · GranataPet DeliCATessen 系列",
          url: "https://www.zooplus.de/shop/katzen/katzenfutter_dose/granatapet/granatapet_delikatessen/346537",
          note: "参考 DeliCATessen 系列喂食建议；官网喂食计算器为动态加载，未返回固定表格。",
        },
      ],
      sourceFinal: "配方与营养请以收到的实物标签为准。",
      endLine: "一餐好好吃，日常好好相伴。",
    },
  },
  "wangka-mjamjam-duett-pute": {
    key: "wangka-mjamjam-duett-pute",
    section: "猫主食",
    card: {
      eyebrow: "MjAMjAM · Duett",
      title: "鸡胸肉配火鸡主食罐",
      badge: "分层工艺",
      tags: ["无谷", "分层工艺", "成猫"],
      spec: "190g/罐 / 细腻肉泥",
      image: WANGKA_BATCH1_ASSETS["wangka-mjamjam-duett-pute"].listCard,
      imageAlt: "MjAMjAM Duett 鸡胸肉配火鸡成猫主食罐190g米白标签包装",
    },
    detail: {
      documentTitle: "MjAMjAM 鸡胸肉配火鸡主食罐 · 旺咔精选",
      brand: "MjAMjAM",
      brandAccent: "Duett",
      title: "鸡胸肉配火鸡主食罐",
      edition: "Hühnchen-Filet küsst Pute",
      tags: ["无谷", "分层工艺", "成猫"],
      specs: ["190g/罐", "成猫全价湿粮", "细腻肉泥"],
      netContent: "190g/罐",
      unitLabel: "罐",
      unitNetContent: "1罐 = 190g",
      heroImage: WANGKA_BATCH1_ASSETS["wangka-mjamjam-duett-pute"].card,
      heroAlt: "MjAMjAM Duett 鸡胸肉配火鸡成猫主食罐190g商品场景",
      posters: [
        {
          src: WANGKA_BATCH1_ASSETS["wangka-mjamjam-duett-pute"].detail01,
          alt: "MjAMjAM Duett 鸡胸肉配火鸡主食罐品牌主视觉",
        },
        {
          src: WANGKA_BATCH1_ASSETS["wangka-mjamjam-duett-pute"].detail02,
          alt: "鸡胸肉与火鸡分层配方场景示意，非开罐实拍",
        },
        {
          src: WANGKA_BATCH1_ASSETS["wangka-mjamjam-duett-pute"].detail03,
          alt: "鸡胸肉、火鸡肉与矿物质原料场景示意",
        },
        {
          src: WANGKA_BATCH1_ASSETS["wangka-mjamjam-duett-pute"].detail04,
          alt: "成猫用餐日常与细腻肉泥场景示意，非开罐实拍",
        },
      ],
      sceneNote: "原料与肉泥图片为场景示意，不等同开罐实拍；原包装请点击主图上的“查看原装”。",
      original: {
        image: WANGKA_BATCH1_ASSETS["wangka-mjamjam-duett-pute"].official,
        alt: "MjAMjAM Duett 鸡胸肉配火鸡成猫主食罐190g原装透明底包装",
        note: "官网同款包装图，与实物的 Hühnchen-Filet küsst Pute 款对应。配方与营养请以收到的实物标签为准。",
      },
      profile: [
        { label: "食品类型", value: "成猫全价湿粮" },
        { label: "配方口味", value: "鸡胸肉配火鸡（分层）" },
        { label: "制造地", value: "德国研发（生产地未标注）" },
        { label: "净含量", value: "190g/罐" },
        { label: "质地", value: "细腻肉泥" },
      ],
      nutrition: [
        { label: "蛋白质", value: "11", unit: "%" },
        { label: "脂肪", value: "5", unit: "%" },
        { label: "粗灰分", value: "1.2", unit: "%" },
        { label: "粗纤维", value: "0.5", unit: "%" },
        { label: "水分", value: "82", unit: "%" },
      ],
      energy: { value: "88.08", unit: "kcal/100g" },
      taurine: { label: "牛磺酸添加量", value: "1500 mg/kg", note: "为每千克食品的营养添加量，非每罐含量。" },
      labelNote: "配方与营养请以收到的实物标签为准。",
      ingredients: [
        {
          text: "火鸡肉（含火鸡心、火鸡肝）30%、鸡胸肉20%、矿物质、乳蛋白粉、向日葵油。",
          note: "按官网配料表整理。产品采用鸡胸肉与火鸡分层工艺（EIN SCHICHT-GEDICHT）；不同批次请以收到的包装为准。",
        },
      ],
      feeding: {
        intro: "官网建议约 3–5 kg 成猫每日 200–400 g。",
        table: {
          headers: ["体重kg", "每日喂食量g/日"],
          rows: [["3–5", "200–400"]],
        },
        notes: [
          "根据猫咪年龄、体态与活动量调整，换粮请逐步过渡。",
          "常备清洁饮水，建议室温喂食。",
          "开罐后 3–6 °C 冷藏，并在 24 小时内吃完。",
        ],
      },
      sources: [
        {
          label: "MjAMjAM 官网 · Duett Hühnchen-Filet küsst Pute",
          url: "https://www.mjamjam-petfood.de/duett-huehnchen-filet-kuesst-pute-190g/18002",
          note: "本页依据官网 190g 同款资料及实物标签整理；官网该规格目前显示暂时缺货，零售渠道仍有售。",
        },
        {
          label: "Zooroyal · MjAMjAM Duett 鸡胸肉配火鸡",
          url: "https://www.zooroyal.de/p/mjamjam-duett-huehnchen-filet-kuesst-pute-190g/1000106337/",
          note: "参考零售页的配料、营养与喂食资料，数值与官网一致。",
        },
      ],
      sourceFinal: "配方与营养请以收到的实物标签为准。",
      endLine: "一餐好好吃，日常好好相伴。",
    },
  },
  "wangka-mjamjam-duett-rind": {
    key: "wangka-mjamjam-duett-rind",
    section: "猫主食",
    card: {
      eyebrow: "MjAMjAM · Duett",
      title: "鸡胸肉配牛肉主食罐",
      badge: "分层工艺",
      tags: ["无谷", "分层工艺", "成猫"],
      spec: "190g/罐 / 细腻肉泥",
      image: WANGKA_BATCH1_ASSETS["wangka-mjamjam-duett-rind"].listCard,
      imageAlt: "MjAMjAM Duett 鸡胸肉配牛肉成猫主食罐190g米白标签浅绿下带包装",
    },
    detail: {
      documentTitle: "MjAMjAM 鸡胸肉配牛肉主食罐 · 旺咔精选",
      brand: "MjAMjAM",
      brandAccent: "Duett",
      title: "鸡胸肉配牛肉主食罐",
      edition: "Hühnchen-Filet küsst Rind",
      tags: ["无谷", "分层工艺", "成猫"],
      specs: ["190g/罐", "成猫全价湿粮", "细腻肉泥"],
      netContent: "190g/罐",
      unitLabel: "罐",
      unitNetContent: "1罐 = 190g",
      heroImage: WANGKA_BATCH1_ASSETS["wangka-mjamjam-duett-rind"].card,
      heroAlt: "MjAMjAM Duett 鸡胸肉配牛肉成猫主食罐190g商品场景",
      posters: [
        {
          src: WANGKA_BATCH1_ASSETS["wangka-mjamjam-duett-rind"].detail01,
          alt: "MjAMjAM Duett 鸡胸肉配牛肉主食罐品牌主视觉",
        },
        {
          src: WANGKA_BATCH1_ASSETS["wangka-mjamjam-duett-rind"].detail02,
          alt: "鸡胸肉与牛肉分层配方场景示意，非开罐实拍",
        },
        {
          src: WANGKA_BATCH1_ASSETS["wangka-mjamjam-duett-rind"].detail03,
          alt: "鸡胸肉、牛肉与矿物质原料场景示意",
        },
        {
          src: WANGKA_BATCH1_ASSETS["wangka-mjamjam-duett-rind"].detail04,
          alt: "成猫用餐日常与细腻肉泥场景示意，非开罐实拍",
        },
      ],
      sceneNote: "原料与肉泥图片为场景示意，不等同开罐实拍；原包装请点击主图上的“查看原装”。",
      original: {
        image: WANGKA_BATCH1_ASSETS["wangka-mjamjam-duett-rind"].official,
        alt: "MjAMjAM Duett 鸡胸肉配牛肉成猫主食罐190g原装透明底包装",
        note: "官网同款包装图，与实物的 Hühnchen-Filet küsst Rind 款对应。配方与营养请以收到的实物标签为准。",
      },
      profile: [
        { label: "食品类型", value: "成猫全价湿粮" },
        { label: "配方口味", value: "鸡胸肉配牛肉（分层）" },
        { label: "制造地", value: "德国研发（生产地未标注）" },
        { label: "净含量", value: "190g/罐" },
        { label: "质地", value: "细腻肉泥" },
      ],
      nutrition: [
        { label: "蛋白质", value: "11", unit: "%" },
        { label: "脂肪", value: "4", unit: "%" },
        { label: "粗灰分", value: "1.3", unit: "%" },
        { label: "粗纤维", value: "0.5", unit: "%" },
        { label: "水分", value: "83", unit: "%" },
      ],
      energy: { value: "79.55", unit: "kcal/100g" },
      taurine: { label: "牛磺酸添加量", value: "1500 mg/kg", note: "为每千克食品的营养添加量，非每罐含量。" },
      labelNote: "配方与营养请以收到的实物标签为准。",
      ingredients: [
        {
          text: "牛肉（含牛肺、牛肝）30%、鸡胸肉20%、矿物质、乳蛋白粉、向日葵油。",
          note: "按官网配料表整理。产品采用鸡胸肉与牛肉分层工艺（EIN SCHICHT-GEDICHT）；不同批次请以收到的包装为准。",
        },
      ],
      feeding: {
        intro: "官网建议约 3–5 kg 成猫每日 200–400 g。",
        table: {
          headers: ["体重kg", "每日喂食量g/日"],
          rows: [["3–5", "200–400"]],
        },
        notes: [
          "根据猫咪年龄、体态与活动量调整，换粮请逐步过渡。",
          "常备清洁饮水，建议室温喂食。",
          "开罐后 3–6 °C 冷藏，并在 24 小时内吃完。",
        ],
      },
      sources: [
        {
          label: "MjAMjAM 官网 · Duett Hühnchen-Filet küsst Rind",
          url: "https://www.mjamjam-petfood.de/duett-huehnchen-filet-kuesst-rind-190g/18022",
          note: "本页依据官网 190g 同款资料及实物标签整理，不与其他 Duett 口味共用配方与营养数据。",
        },
        {
          label: "Zooroyal · MjAMjAM Duett 鸡胸肉配牛肉",
          url: "https://www.zooroyal.de/p/mjamjam-duett-huehnchen-filet-kuesst-rind-190g/1000106341/",
          note: "参考零售页的配料、营养与喂食资料，数值与官网一致。",
        },
      ],
      sourceFinal: "配方与营养请以收到的实物标签为准。",
      endLine: "一餐好好吃，日常好好相伴。",
    },
  },
  "wangka-goodstuff-wild-huhn": {
    key: "wangka-goodstuff-wild-huhn",
    section: "猫主食",
    card: {
      eyebrow: "The Good Stuff · For Cats",
      title: "野味鸡肉配蔓越莓主食罐",
      badge: "66%肉含量",
      tags: ["高肉含量", "无谷", "成猫"],
      spec: "200g/罐 / 肉泥",
      image: WANGKA_BATCH1_ASSETS["wangka-goodstuff-wild-huhn"].listCard,
      imageAlt: "The Good Stuff 野味鸡肉配蔓越莓成猫主食罐200g白底黑标包装",
    },
    detail: {
      documentTitle: "The Good Stuff 野味鸡肉配蔓越莓主食罐 · 旺咔精选",
      brand: "The Good Stuff",
      brandAccent: "For Cats",
      title: "野味鸡肉配蔓越莓主食罐",
      edition: "Wild & Huhn mit Preiselbeeren",
      tags: ["高肉含量", "无谷", "成猫"],
      specs: ["200g/罐", "成猫全价湿粮", "肉泥"],
      netContent: "200g/罐",
      unitLabel: "罐",
      unitNetContent: "1罐 = 200g",
      heroImage: WANGKA_BATCH1_ASSETS["wangka-goodstuff-wild-huhn"].card,
      heroAlt: "The Good Stuff 野味鸡肉配蔓越莓成猫主食罐200g商品场景",
      posters: [
        {
          src: WANGKA_BATCH1_ASSETS["wangka-goodstuff-wild-huhn"].detail01,
          alt: "The Good Stuff 野味鸡肉配蔓越莓主食罐品牌主视觉",
        },
        {
          src: WANGKA_BATCH1_ASSETS["wangka-goodstuff-wild-huhn"].detail02,
          alt: "野味与鸡肉配蔓越莓场景示意，非开罐实拍",
        },
        {
          src: WANGKA_BATCH1_ASSETS["wangka-goodstuff-wild-huhn"].detail03,
          alt: "野味、鸡肉、蔓越莓与矿物质原料场景示意",
        },
        {
          src: WANGKA_BATCH1_ASSETS["wangka-goodstuff-wild-huhn"].detail04,
          alt: "成猫用餐日常与肉泥质地场景示意，非开罐实拍",
        },
      ],
      sceneNote: "原料与肉泥图片为场景示意，不等同开罐实拍；原包装请点击主图上的“查看原装”。",
      original: {
        image: WANGKA_BATCH1_ASSETS["wangka-goodstuff-wild-huhn"].official,
        alt: "The Good Stuff 野味鸡肉配蔓越莓成猫主食罐200g原装白底黑标包装",
        note: "官网同款包装图，与实物的 Wild & Huhn mit Preiselbeeren 款对应。配方与营养请以收到的实物标签为准。",
      },
      profile: [
        { label: "食品类型", value: "成猫全价湿粮" },
        { label: "配方口味", value: "野味与鸡肉配蔓越莓" },
        { label: "制造地", value: "德国制造" },
        { label: "净含量", value: "200g/罐" },
        { label: "质地", value: "肉泥" },
      ],
      nutrition: [
        { label: "蛋白质", value: "10.5", unit: "%" },
        { label: "脂肪", value: "6.0", unit: "%" },
        { label: "粗灰分", value: "2.0", unit: "%" },
        { label: "粗纤维", value: "0.3", unit: "%" },
        { label: "水分", value: "78", unit: "%" },
      ],
      energy: { value: "94", unit: "kcal/100g" },
      taurine: {
        label: "牛磺酸添加量",
        value: "1000 mg/kg",
        note: "为每千克食品的营养添加量，非每罐含量。",
      },
      labelNote: "配方与营养请以收到的实物标签为准。",
      ingredients: [
        {
          text: "40% 鸡肉（肉、心、肝、胃）、29% 肉汤、26% 野味、4% 蔓越莓、0.9% 矿物质、0.1% 猫薄荷。",
          note: "按官网配方整理。官网标注 40% 鸡肉与 26% 野味，动物性原料合计 66%；“Wild”在英文包装上译为 venison（鹿肉）。",
        },
      ],
      feeding: {
        intro: "官网建议成猫每日按体重 50–80 g/kg 喂食，以下为换算参考。",
        table: {
          headers: ["体重kg", "每日喂食量g/日"],
          rows: [
            ["3", "150–240"],
            ["4", "200–320"],
            ["5", "250–400"],
            ["6", "300–480"],
            ["8", "400–640"],
          ],
        },
        notes: [
          "根据猫咪年龄、体态与活动量调整，换粮请逐步过渡。",
          "常备清洁饮水，建议室温喂食。",
          "开罐后 3–6 °C 冷藏，并在 24 小时内吃完。",
        ],
      },
      sources: [
        {
          label: "The Good Stuff 官网 · Wild & Huhn mit Preiselbeeren",
          url: "https://the-goodstuff.com/de/katzenfutter/nassfutter/wild-huhn-mit-preiselbeeren/TGS10243.2",
          note: "本页依据官网野味鸡肉配蔓越莓 200g 同款资料及实物标签整理，不与其他口味共用配方与营养数据。",
        },
        {
          label: "Fressnapf AT · The Good Stuff 野味鸡肉配蔓越莓",
          url: "https://www.fressnapf.at/p/the-goodstuff-wild--huhn-mit-preiselbeeren-12x200-g-4365449/",
          note: "参考零售页的渠道与成猫定位信息，配方与营养以官网为准。",
        },
      ],
      sourceFinal: "配方与营养请以收到的实物标签为准。",
      endLine: "一餐好好吃，日常好好相伴。",
    },
  },
  "wangka-katzenliebe-bio-ente": {
    key: "wangka-katzenliebe-bio-ente",
    section: "猫辅食",
    card: {
      eyebrow: "KatzenLiebe · Bio",
      title: "有机鸭肉配西葫芦补充罐",
      badge: "EU 有机",
      tags: ["EU 有机", "无麸质", "补充性湿粮"],
      spec: "200g/罐 / 肉泥",
      image: WANGKA_BATCH1_ASSETS["wangka-katzenliebe-bio-ente"].listCard,
      imageAlt: "KatzenLiebe 有机鸭肉配西葫芦猫用补充性湿粮200g米白绿包装",
    },
    detail: {
      documentTitle: "KatzenLiebe 有机鸭肉配西葫芦补充罐 · 旺咔精选",
      brand: "KatzenLiebe",
      brandAccent: "Bio",
      title: "有机鸭肉配西葫芦补充罐",
      edition: "Bio-Ente mit Bio-Zucchini",
      tags: ["EU 有机", "无麸质", "补充性湿粮"],
      specs: ["200g/罐", "猫用补充性湿粮", "肉泥"],
      netContent: "200g/罐",
      unitLabel: "罐",
      unitNetContent: "1罐 = 200g",
      heroImage: WANGKA_BATCH1_ASSETS["wangka-katzenliebe-bio-ente"].card,
      heroAlt: "KatzenLiebe 有机鸭肉配西葫芦猫用补充性湿粮200g商品场景",
      posters: [
        {
          src: WANGKA_BATCH1_ASSETS["wangka-katzenliebe-bio-ente"].detail01,
          alt: "KatzenLiebe 有机鸭肉配西葫芦补充罐品牌主视觉",
        },
        {
          src: WANGKA_BATCH1_ASSETS["wangka-katzenliebe-bio-ente"].detail02,
          alt: "有机鸭肉与西葫芦配方场景示意，非开罐实拍",
        },
        {
          src: WANGKA_BATCH1_ASSETS["wangka-katzenliebe-bio-ente"].detail03,
          alt: "有机鸭肉、西葫芦、小米与椰子片原料场景示意",
        },
        {
          src: WANGKA_BATCH1_ASSETS["wangka-katzenliebe-bio-ente"].detail04,
          alt: "成猫用餐日常与肉泥质地场景示意，非开罐实拍",
        },
      ],
      sceneNote: "原料与肉泥图片为场景示意，不等同开罐实拍；原包装请点击主图上的“查看原装”。",
      original: {
        image: WANGKA_BATCH1_ASSETS["wangka-katzenliebe-bio-ente"].official,
        alt: "KatzenLiebe 有机鸭肉配西葫芦猫用补充性湿粮200g原装包装",
        note: "品牌提供给零售商的 200g 官方包装图，与实物的 Bio-Ente mit Bio-Zucchini 款对应。配方与营养请以收到的实物标签为准。",
      },
      profile: [
        { label: "食品类型", value: "猫用补充性湿粮（非全价主食）" },
        { label: "配方口味", value: "有机鸭肉配西葫芦" },
        { label: "制造地", value: "德国制造（巴伐利亚）" },
        { label: "净含量", value: "200g/罐" },
        { label: "质地", value: "肉泥" },
        { label: "有机认证", value: "EU 有机 DE-ÖKO-006" },
      ],
      nutrition: [
        { label: "蛋白质", value: "11.2", unit: "%" },
        { label: "脂肪", value: "9.6", unit: "%" },
        { label: "粗灰分", value: "2.3", unit: "%" },
        { label: "粗纤维", value: "0.8", unit: "%" },
        { label: "水分", value: "74.5", unit: "%" },
      ],
      energy: { value: "138.48", unit: "kcal/100g" },
      taurine: {
        label: "牛磺酸添加量",
        value: "0.1%",
        note: "按罐身标注的添加比例，非每罐含量。",
      },
      labelNote: "配方与营养请以收到的实物标签为准。",
      ingredients: [
        {
          text: "93% 有机鸭肉（80% 胸肉、5% 心、5% 颈、5% 骨架、5% 肝）、3% 有机西葫芦、3% 有机小米、1% 有机椰子片；额外添加 0.1% 牛磺酸。",
          note: "官网与罐身营养值存在差异（罐身：水分 73.69%、蛋白质 11.0%、脂肪 10.6%、粗纤维 0.6%、粗灰分 2.18%），请以收到的实物标签为准。配料含 3% 有机小米，属无麸质谷物，因此本品只能标注“无麸质”，并非无谷配方。",
        },
      ],
      feeding: {
        intro: "作为补充性饲料，建议与全价主食搭配或轮换；以下按经销商通用建议（约体重的 3%）换算。",
        table: {
          headers: ["体重kg", "每日参考g/日"],
          rows: [
            ["3", "约 90"],
            ["4", "约 120"],
            ["5", "约 150"],
            ["6", "约 180"],
          ],
        },
        notes: [
          "本品为补充性湿粮，不建议作为唯一主食长期单独喂养。",
          "官网与罐身营养值略有差异，请以收到的实物标签为准。",
          "开罐后冷藏保存，并尽快食用。",
        ],
      },
      sources: [
        {
          label: "HerzensHund 官网 · Bio-Ente mit Bio-Zucchini",
          url: "https://herzens-hund.de/bio-ente-mit-bio-zucchini/KL6-200",
          note: "本页依据品牌官网 200g 同款资料整理；官网明确标注为 Ergänzungsfuttermittel（补充性饲料），并非全价主食。",
        },
        {
          label: "biotierfutter.ch · KatzenLiebe Bio-Ente",
          url: "https://biotierfutter.ch/products/katzenliebe-katze-bio-ente-bio-zuccheti",
          note: "参考零售页的 200g 官方包装图与喂食建议；营养以官网与实物标签为准。",
        },
      ],
      sourceFinal: "配方与营养请以收到的实物标签为准。",
      endLine: "一餐好好吃，日常好好相伴。",
    },
  },
  ...WANGKA_BATCH2_CONTENT,
  ...WANGKA_BATCH3_CONTENT,
};
