import { useEffect } from "react";
import { Link, useLocation } from "wouter";
import {
  Apple,
  ArrowLeft,
  Bean,
  Beef,
  ChevronRight,
  Droplets,
  Dumbbell,
  Egg,
  Fish,
  Leaf,
  Milk,
  ShieldCheck,
  Sparkles,
  Wheat,
} from "lucide-react";
import { getMibanLimitedProduct } from "@shared/miban-limited-products";
import {
  MIBAN_NUTRITION_PATH,
  getMibanNutrient,
  mibanNutrientCollections,
  type MibanNutrientCollection,
  type MibanNutrientIcon,
  type MibanProteinFoodGroup,
} from "@shared/miban-nutrition-collections";
import { cnyToU, useMibanUsdtCnyRate } from "./useMibanUsdtCnyRate";
import { LimitedCartButton } from "./LimitedProductCart";
import { MibanImage } from "./MibanImage";
import "./NutritionSelection.css";

const LIMITED_PATH = "/p/proj_hzxm2t/limited";

const NUTRIENT_ICONS = {
  protein: Beef,
  fat: Fish,
  carbs: Wheat,
  vitamins: Apple,
  minerals: Leaf,
  water: Droplets,
  fiber: Bean,
} satisfies Record<MibanNutrientIcon, typeof Beef>;

const PROTEIN_GROUP_LABELS: Array<{ key: MibanProteinFoodGroup; label: string }> = [
  { key: "redMeat", label: "红肉" },
  { key: "poultry", label: "禽肉" },
  { key: "seafood", label: "鱼虾" },
  { key: "egg", label: "蛋类" },
  { key: "dairy", label: "奶类" },
  { key: "soy", label: "大豆" },
  { key: "legume", label: "杂豆" },
  { key: "grainNut", label: "谷物坚果" },
];

function useNutritionTitle(title: string) {
  useEffect(() => {
    const previous = document.title;
    document.title = title;
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    return () => {
      document.title = previous;
    };
  }, [title]);
}

function NutritionHeader({
  title,
  backHref,
  backLabel,
}: {
  title: string;
  backHref: string;
  backLabel: string;
}) {
  return (
    <header className="nutrition-topbar">
      <Link href={backHref} className="nutrition-back" aria-label={backLabel}>
        <ArrowLeft size={17} aria-hidden="true" />
        <span>{backLabel}</span>
      </Link>
      <span className="nutrition-topbar-title">{title}</span>
      <LimitedCartButton compact accent="#9c5b3f" />
    </header>
  );
}

function NutrientIcon({ icon, size = 20 }: { icon: MibanNutrientIcon; size?: number }) {
  const Icon = NUTRIENT_ICONS[icon];
  return <Icon size={size} strokeWidth={1.7} aria-hidden="true" />;
}

function NutritionGalleryCard({ nutrient }: { nutrient: MibanNutrientCollection }) {
  if (!nutrient.cardImage) return null;
  const label = nutrient.title.replace("精选", "");
  const content = (
    <>
      <img src={nutrient.cardImage} alt={`${nutrient.title}食材静物`} loading="lazy" />
      <span className="nutrition-gallery-wash" aria-hidden="true" />
      <span className="nutrition-gallery-content">
        <span className="nutrition-gallery-top">
          <span
            className="nutrition-gallery-icon"
            style={{ color: nutrient.accent, borderColor: `${nutrient.accent}2e` }}
          >
            <NutrientIcon icon={nutrient.icon} size={19} />
          </span>
          <span className="nutrition-gallery-index">{nutrient.index} / 07</span>
        </span>
        <span className="nutrition-gallery-copy">
          <small>{nutrient.english}</small>
          <strong>{label}</strong>
          <span className="nutrition-gallery-short">{nutrient.short}</span>
        </span>
        <span
          className="nutrition-gallery-cta"
          style={{ backgroundColor: nutrient.accent }}
        >
          查看{label}
          <ChevronRight size={13} strokeWidth={2.4} aria-hidden="true" />
        </span>
      </span>
    </>
  );

  return nutrient.status === "ready" ? (
    <Link
      href={`${MIBAN_NUTRITION_PATH}/${nutrient.key}`}
      className="nutrition-gallery-card"
      aria-label={`查看${label}分类`}
    >
      {content}
    </Link>
  ) : (
    <div className="nutrition-gallery-card" aria-disabled="true">
      {content}
      <span className="nutrition-gallery-soon">整理中</span>
    </div>
  );
}

export function NutritionHub() {
  useNutritionTitle("营养分类 · 米伴的限时");

  return (
    <div className="nutrition-page nutrition-hub">
      <NutritionHeader title="营养分类" backHref={LIMITED_PATH} backLabel="米伴的限时" />
      <main>
        <section className="nutrition-hub-hero">
          <p className="nutrition-eyebrow">NUTRITION CATEGORIES</p>
          <h1>按营养成分</h1>
          <p>
            选择一种营养成分，查看米伴里归入这一类的产品。同一款产品可以同时出现在多个分类中。
          </p>
        </section>

        <section className="nutrition-hub-list" aria-labelledby="nutrition-list-title">
          <div className="nutrition-section-heading">
            <span className="nutrition-section-index">01</span>
            <div>
              <h2 id="nutrition-list-title">七大营养素</h2>
              <p>SEVEN NUTRIENT GROUPS</p>
            </div>
          </div>
          <p className="nutrition-gallery-note">
            点开任意一类，查看这一类里的产品。产品可以同时带有多个营养标签。
          </p>
          <div className="nutrition-gallery-grid">
            {mibanNutrientCollections.map(item => (
              <NutritionGalleryCard key={item.key} nutrient={item} />
            ))}
          </div>
        </section>

        <p className="nutrition-disclaimer">
          分类用于选购筛选，不替代医疗建议。孕期、哺乳期、儿童、老年人及慢性病人群，请按医生或营养师建议调整。
        </p>
      </main>
    </div>
  );
}

function ProteinReferenceTable({
  table,
}: {
  table: NonNullable<MibanNutrientCollection["proteinTable"]>;
}) {
  const maxAmount = Math.max(...table.items.map(item => item.amount));

  return (
    <section className="nutrition-section" aria-labelledby="nutrition-protein-table-title">
      <div className="nutrition-section-heading">
        <span className="nutrition-section-index">04</span>
        <div>
          <h2 id="nutrition-protein-table-title">含量速查</h2>
          <p>PROTEIN PER 100 G</p>
        </div>
      </div>
      <p className="nutrition-protein-table-note">{table.note}</p>
      <div className="nutrition-protein-legend" aria-label="食物类别">
        {PROTEIN_GROUP_LABELS.map(group => (
          <span key={group.key} className="nutrition-protein-legend-item">
            <i data-group={group.key} aria-hidden="true" />
            {group.label}
          </span>
        ))}
      </div>
      <div className="nutrition-protein-table">
        {table.items.map(item => (
          <div key={item.name} className="nutrition-protein-row">
            <span className="nutrition-protein-name">
              {item.name}
              <small>{item.basis}</small>
            </span>
            <span className="nutrition-protein-track" aria-hidden="true">
              <span
                className="nutrition-protein-bar"
                data-group={item.group}
                style={{ width: `${Math.max(3, (item.amount / maxAmount) * 100)}%` }}
              />
            </span>
            <strong className="nutrition-protein-amount">
              {item.amount.toFixed(1)}
              <small>g</small>
            </strong>
          </div>
        ))}
      </div>
      <p className="nutrition-protein-table-foot">
        条形长度按每 100 克蛋白质含量比例绘制。数值用于帮助比较，不必精确到每一克；一餐里同时有动物蛋白和植物蛋白，通常更容易搭配。
      </p>
    </section>
  );
}

export function NutritionDetail({ params }: { params?: { nutrientKey?: string } }) {
  const nutrient = getMibanNutrient(params?.nutrientKey);
  useNutritionTitle(nutrient ? `${nutrient.title} · 米伴的限时` : "营养精选 · 米伴的限时");

  if (!nutrient || nutrient.status !== "ready") {
    return (
      <div className="nutrition-page">
        <NutritionHeader title="营养精选" backHref={MIBAN_NUTRITION_PATH} backLabel="营养精选" />
        <main className="nutrition-missing">
          <Leaf size={28} aria-hidden="true" />
          <h1>这一篇还在整理</h1>
          <p>先看看已经上线的七大营养，其他内容会陆续补齐。</p>
          <Link href={MIBAN_NUTRITION_PATH}>返回营养精选</Link>
        </main>
      </div>
    );
  }

  return (
    <div className="nutrition-page" data-testid={`nutrition-detail-${nutrient.key}`}>
      <NutritionHeader title={nutrient.title} backHref={MIBAN_NUTRITION_PATH} backLabel="营养精选" />
      <main>
        <section className="nutrition-detail-intro">
          <p className="nutrition-eyebrow">
            NUTRIENT {nutrient.index} · {nutrient.english}
          </p>
          <h1>{nutrient.title}</h1>
          <p className="nutrition-detail-lede">{nutrient.short}</p>
        </section>

        {nutrient.heroImage && (
          <figure className="nutrition-hero">
            <img src={nutrient.heroImage} alt={nutrient.heroCaption ?? `${nutrient.title}食材静物`} />
            {nutrient.heroCaption && <figcaption>{nutrient.heroCaption}</figcaption>}
          </figure>
        )}

        {nutrient.intro && (
          <section className="nutrition-quote">
            {nutrient.quote && <p>“{nutrient.quote}”</p>}
            {nutrient.intro.map(paragraph => (
              <span key={paragraph}>{paragraph}</span>
            ))}
          </section>
        )}

        {nutrient.daily && (
          <section className="nutrition-section" aria-labelledby="nutrition-daily-title">
            <div className="nutrition-section-heading">
              <span className="nutrition-section-index">01</span>
              <div>
                <h2 id="nutrition-daily-title">一天需要多少</h2>
                <p>DAILY REFERENCE</p>
              </div>
            </div>
            <div className="nutrition-daily-card">
              <strong>{nutrient.daily.headline}</strong>
              <p>{nutrient.daily.detail}</p>
              <small>{nutrient.daily.note}</small>
            </div>
          </section>
        )}

        {nutrient.functions && (
          <section className="nutrition-section" aria-labelledby="nutrition-function-title">
            <div className="nutrition-section-heading">
              <span className="nutrition-section-index">02</span>
              <div>
                <h2 id="nutrition-function-title">它在你身体里做什么</h2>
                <p>WHAT IT DOES</p>
              </div>
            </div>
            <div className="nutrition-function-list">
              {nutrient.functions.map((item, index) => {
                const Icon = [Dumbbell, Sparkles, ShieldCheck][index] ?? Sparkles;
                return (
                  <article key={item.title} className="nutrition-function-card">
                    <span>
                      <Icon size={18} aria-hidden="true" />
                    </span>
                    <div>
                      <h3>{item.title}</h3>
                      <p>{item.text}</p>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {nutrient.sources && (
          <section className="nutrition-section" aria-labelledby="nutrition-source-title">
            <div className="nutrition-section-heading">
              <span className="nutrition-section-index">03</span>
              <div>
                <h2 id="nutrition-source-title">主要来源</h2>
                <p>WHERE TO FIND IT</p>
              </div>
            </div>
            <div className="nutrition-source-grid">
              {nutrient.sources.map(source => (
                <article key={source.name} className="nutrition-source-card">
                  {source.image && <img src={source.image} alt={`${source.name}营养来源`} loading="lazy" />}
                  <div>
                    <h3>{source.name}</h3>
                    <p>{source.examples}</p>
                    <small>{source.note}</small>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {nutrient.proteinTable && <ProteinReferenceTable table={nutrient.proteinTable} />}

        {nutrient.tips && (
          <section className="nutrition-section" aria-labelledby="nutrition-tips-title">
            <div className="nutrition-section-heading">
              <span className="nutrition-section-index">05</span>
              <div>
                <h2 id="nutrition-tips-title">怎么选，怎么吃</h2>
                <p>EAT WELL</p>
              </div>
            </div>
            <ol className="nutrition-tip-list">
              {nutrient.tips.map((tip, index) => (
                <li key={tip.title}>
                  <span>{String(index + 1).padStart(2, "0")}</span>
                  <div>
                    <h3>{tip.title}</h3>
                    <p>{tip.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        )}

        {nutrient.products && <NutritionProducts productKeys={nutrient.products} english={nutrient.english} />}

        <section className="nutrition-section" aria-labelledby="nutrition-seven-title">
          <div className="nutrition-section-heading">
            <span className="nutrition-section-index">06</span>
            <div>
              <h2 id="nutrition-seven-title">七大营养</h2>
              <p>THE SEVEN</p>
            </div>
          </div>
          <div className="nutrition-chip-grid">
            {mibanNutrientCollections.map(item => (
              <span
                key={item.key}
                className={`nutrition-chip${item.key === nutrient.key ? " nutrition-chip-active" : ""}`}
              >
                <NutrientIcon icon={item.icon} size={14} />
                {item.title.replace("精选", "")}
                {item.status !== "ready" && <small>整理中</small>}
              </span>
            ))}
          </div>
        </section>

        {nutrient.sourceLinks && (
          <details className="nutrition-sources">
            <summary>资料来源与说明</summary>
            <ul>
              {nutrient.sourceLinks.map(link => (
                <li key={link.url}>
                  <a href={link.url} target="_blank" rel="noreferrer">
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
            <p>页面内容为营养科普整理，不构成医疗建议；商品信息以实际商品页为准。</p>
          </details>
        )}

        <p className="nutrition-disclaimer">
          特殊人群（孕期、哺乳期、儿童、老年人、慢性病患者）请先咨询医生或营养师，再调整饮食与补充方案。
        </p>
      </main>
    </div>
  );
}

function NutritionProducts({ productKeys, english }: { productKeys: string[]; english: string }) {
  const rate = useMibanUsdtCnyRate();
  const products = productKeys
    .map(key => getMibanLimitedProduct(key))
    .filter((product): product is NonNullable<typeof product> => Boolean(product?.skus[0]));

  if (products.length === 0) return null;

  return (
    <section className="nutrition-section" aria-labelledby="nutrition-products-title">
      <div className="nutrition-section-heading">
        <span className="nutrition-section-index">M</span>
        <div>
          <h2 id="nutrition-products-title">米伴精选</h2>
          <p>{english} PICKS</p>
        </div>
      </div>
      <p className="nutrition-products-note">日常饮食优先；需要补充时，再按自己的饮食习惯选择。</p>
      <div className="nutrition-product-scroll">
        {products.map(product => {
          const sku = product.skus[0];
          return (
            <Link
              key={product.key}
              href={`${LIMITED_PATH}/${product.key}`}
              className="nutrition-product-card"
            >
              <div className="nutrition-product-image">
                <MibanImage
                  variant="thumbnail"
                  src={product.card.image}
                  alt={product.card.title}
                  priority
                  loading="lazy"
                />
              </div>
              <div className="nutrition-product-copy">
                <p>{product.card.badge}</p>
                <h3>{product.card.title}</h3>
                <span>{product.card.subtitle}</span>
                <strong>
                  ¥{sku.priceCny.toFixed(2)}
                  <small> ≈{cnyToU(sku.priceCny, rate).toFixed(2)} U</small>
                </strong>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

export function NutritionRoute() {
  const [location] = useLocation();
  const key = location.split("/").filter(Boolean).pop();
  return key && key !== "nutrition" ? <NutritionDetail params={{ nutrientKey: key }} /> : <NutritionHub />;
}
