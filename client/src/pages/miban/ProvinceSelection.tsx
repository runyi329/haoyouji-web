import { ArrowLeft, ChevronRight } from "lucide-react";
import { Link } from "wouter";
import { MibanImage } from "./MibanImage";
import { getMibanProvinceCollection } from "../../../../shared/miban-province-collections";
import { mibanProvinceFirstBatch } from "../../../../shared/miban-province-first-batch";

const BASE = "/p/proj_hzxm2t";
const XINJIANG_OVERVIEW =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/provinces/xinjiang/v1/list-banner.webp";
const CARD_FRAME = "relative w-full min-w-0 min-h-[224px] overflow-hidden rounded-[22px] md:aspect-[16/9]";
const CARD_CONTENT = "relative z-10 flex h-full min-h-[224px] max-w-[61%] flex-col justify-between px-4 py-4 min-[400px]:px-5";
const CARD_CTA =
  "inline-flex min-h-[32px] w-fit items-center gap-1.5 whitespace-nowrap rounded-full bg-[#8A5835] px-3 py-2 text-[11px] font-bold text-[#FFF9F0] active:scale-[0.985]";

export default function ProvinceSelection() {
  const completedProvinces = mibanProvinceFirstBatch.filter(feature => feature.slug === "xinjiang");

  return (
    <div className="min-h-screen bg-[#F8F6F3] pb-8">
      <header className="sticky top-[52px] z-30 grid h-12 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-b border-[#E7E0D7] bg-white/95 px-4 backdrop-blur">
        <Link href={`${BASE}/limited`} className="inline-flex h-8 items-center gap-1 text-[12px] font-medium text-[#7B6A56] active:opacity-65">
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2.2} />
          返回
        </Link>
        <h1 className="truncate text-center text-[17px] font-extrabold tracking-tight text-[#3D3024]">
          全国省份精选
        </h1>
        <span className="w-8" aria-hidden="true" />
      </header>

      <section className="mx-auto grid w-full max-w-[1040px] grid-cols-1 gap-4 px-4 pt-4 md:grid-cols-2" aria-label="已完成的省份精选地区卡片">
        {completedProvinces.map((feature, index) => {
          const province = getMibanProvinceCollection(feature.slug);
          if (!province) return null;
          const isXinjiang = feature.slug === "xinjiang";
          const provinceHref = `${BASE}/limited/${feature.slug}`;
          return (
            <article
              key={feature.slug}
              className={`${CARD_FRAME} isolate`}
              data-testid={`province-card-${feature.slug}`}
              style={{
                background: "#F6ECDB",
                clipPath: "inset(0 round 22px)",
                boxShadow: "0 14px 32px rgba(132,77,39,0.14)",
              }}
              aria-label={isXinjiang ? "新疆精选，商品筹备中" : `${province.name}，本批主打${feature.productName}`}
            >
              <MibanImage
                variant="card"
                src={isXinjiang ? XINJIANG_OVERVIEW : feature.image}
                alt={feature.imageAlt}
                className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
                loading={index < 2 ? "eager" : "lazy"}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    "linear-gradient(90deg,rgba(246,236,219,0.99) 0%,rgba(246,236,219,0.97) 30%,rgba(246,236,219,0.88) 45%,rgba(246,236,219,0.42) 62%,rgba(246,236,219,0.06) 80%,rgba(246,236,219,0) 92%)",
                }}
              />
              <div className={CARD_CONTENT}>
                <div>
                  <p className="text-[9px] font-medium tracking-[0.16em] text-[#A1834F]">
                    {isXinjiang ? "新疆精选 · 商品筹备中" : `本批主打 · ${feature.productName}`}
                  </p>
                  <h2 className="mt-1.5 whitespace-nowrap text-[clamp(20px,5.8vw,23px)] font-extrabold leading-tight text-[#5A331B]">
                    {province.name}
                  </h2>
                  <p className="mt-1.5 line-clamp-2 text-[11px] leading-[18px] text-[#8C6B50]">
                    {isXinjiang ? "草原牛羊肉 · 火洲瓜果 · 坚果干果 · 烤馕与切糕" : feature.productSubtitle}
                  </p>
                  <p className="mt-1.5 line-clamp-1 text-[9px] leading-4 text-[#8C6B50]/85">
                    {isXinjiang ? "阿勒泰 · 吐鲁番 · 库尔勒 · 喀什" : `同看 ${feature.secondary.map(item => item.name).join(" · ")}`}
                  </p>
                </div>
                <Link
                  href={provinceHref}
                  className={`mt-3 ${CARD_CTA}`}
                  aria-label={isXinjiang ? "查看新疆精选" : `查看${province.name}主打商品${feature.productName}`}
                >
                  查看{province.shortName}精选
                  <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.5} />
                </Link>
              </div>
            </article>
          );
        })}
      </section>
      <section className="relative mx-auto mt-6 w-full max-w-[1040px] px-4">
        <div className="relative overflow-hidden rounded-[22px] border border-[#E7E0D7] bg-[#FBF7F1] px-5 py-6">
          <span aria-hidden="true" className="pointer-events-none absolute -right-2 -top-7 text-[104px] font-black leading-none text-[#7A4B2A]/[0.05]">
            33
          </span>
          <p className="text-[9px] tracking-[0.22em] text-[#A1834F]">NEXT PROVINCES</p>
          <h2 className="mt-2 font-serif text-[22px] tracking-[0.06em] text-[#4D2E1B]">其他 33 个省级地区</h2>
          <p className="mt-2 max-w-[280px] text-[11px] leading-5 text-[#8C6B50]">
            按“一省多味”的方式逐省整理。新疆精选已建好，商品将陆续补充，再接着做下一省。
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {["云南", "四川", "浙江", "黑龙江", "广西"].map(name => (
              <span key={name} className="rounded-full border border-[#E2D5C4] px-2.5 py-1 text-[10px] text-[#8C6B50]">
                {name}
              </span>
            ))}
          </div>
        </div>
      </section>
      <p className="mx-auto w-full max-w-[1040px] px-5 pb-2 pt-5 text-center text-[10px] leading-5 text-[#A38F76]">
        新疆精选已上线，商品筹备中，其他省份将按批次陆续开放
      </p>
    </div>
  );
}
