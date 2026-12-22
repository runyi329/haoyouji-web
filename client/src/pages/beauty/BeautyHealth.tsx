/**
 * 奢贝美容院 - 健康资讯页
 * 路径: /beauty/health
 * 暖白底、直角细线列表，玫瑰粉仅作行首点缀。
 */
import { useLocation } from "wouter";
import { ExternalLink, Loader2, RefreshCw } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { BEAUTY_UI, BeautyShopTopBar } from "./beauty-shop-ui";

// 根据标题关键词自动匹配分类标签
function getCategory(title: string): string {
  const t = title;
  if (/美容|护肤|皮肤|面膜|抗衰|保湿|美白|祛斑|祛痘|胶原/.test(t))
    return "美容护肤";
  if (/减肥|瘦身|体重|卡路里|热量|塑形|燃脂/.test(t)) return "减肥塑形";
  if (/饮食|食物|营养|蛋白质|维生素|膳食|吃|食谱|控糖|血糖/.test(t))
    return "饮食营养";
  if (/运动|锻炼|健身|瑜伽|跑步|步数|肌肉/.test(t)) return "运动健身";
  if (/疫苗|接种|HPV|流感|病毒|感染|传染|中疾控|疾控/.test(t))
    return "疾病预防";
  if (/药|用药|治疗|医生|医院|手术|诊断|病/.test(t)) return "医疗健康";
  if (/睡眠|失眠|熬夜|休息/.test(t)) return "睡眠健康";
  if (/心理|情绪|压力|焦虑|抑郁|心情/.test(t)) return "心理健康";
  if (/老年|老人|养老|长寿|中老年/.test(t)) return "老年健康";
  if (/儿童|宝宝|婴儿|孩子|手足口/.test(t)) return "儿童健康";
  return "健康资讯";
}

export default function BeautyHealth() {
  const [, navigate] = useLocation();
  const { data, isLoading, refetch } = trpc.beauty.health.news.useQuery({
    num: 10,
    page: 1,
  });
  const articles = (data ?? []) as Array<{
    id: string;
    title: string;
    description: string;
    picUrl: string;
    ctime: string;
    url: string;
    source?: string;
  }>;

  return (
    <div
      className="min-h-screen pb-10"
      style={{ background: BEAUTY_UI.bg, color: BEAUTY_UI.ink }}
    >
      <BeautyShopTopBar
        title="健康资讯"
        subtitle="HEALTH"
        onBack={() => navigate("/beauty")}
        right={
          <button
            type="button"
            aria-label="刷新资讯"
            onClick={() => refetch()}
            className="flex h-9 w-9 items-center justify-center rounded-full active:bg-black/5"
            style={{ color: BEAUTY_UI.ink }}
          >
            <RefreshCw className="h-4 w-4" strokeWidth={1.4} />
          </button>
        }
      />

      <div className="mx-auto max-w-lg px-3 pt-3">
        {isLoading ? (
          <div
            className="flex flex-col items-center justify-center gap-3 border py-20"
            style={{
              background: BEAUTY_UI.surface,
              borderColor: BEAUTY_UI.line,
            }}
          >
            <Loader2
              className="h-6 w-6 animate-spin"
              strokeWidth={1.4}
              style={{ color: BEAUTY_UI.faint }}
            />
            <p className="text-[12px]" style={{ color: BEAUTY_UI.faint }}>
              正在加载资讯...
            </p>
          </div>
        ) : articles.length === 0 ? (
          <div
            className="border py-20 text-center text-[13px]"
            style={{
              background: BEAUTY_UI.surface,
              borderColor: BEAUTY_UI.line,
              color: BEAUTY_UI.faint,
            }}
          >
            暂无资讯内容
          </div>
        ) : (
          <div
            className="border"
            style={{
              background: BEAUTY_UI.surface,
              borderColor: BEAUTY_UI.line,
            }}
          >
            {articles.map((item, idx) => (
              <a
                key={item.id}
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="block"
                style={
                  idx < articles.length - 1
                    ? { borderBottom: `1px solid ${BEAUTY_UI.line}` }
                    : undefined
                }
              >
                <div className="flex items-start gap-3 px-4 py-3.5 active:bg-black/5">
                  <span
                    className="mt-0.5 h-3.5 w-[2px] shrink-0"
                    style={{ background: BEAUTY_UI.rose }}
                  />
                  <div className="min-w-0 flex-1">
                    <span
                      className="mb-1 inline-block text-[10px]"
                      style={{ color: BEAUTY_UI.sub }}
                    >
                      {getCategory(item.title)}
                    </span>
                    <h3
                      className="line-clamp-2 text-[13px] font-medium leading-snug"
                      style={{ color: BEAUTY_UI.ink }}
                    >
                      {item.title}
                    </h3>
                    <div
                      className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px]"
                      style={{ color: BEAUTY_UI.faint }}
                    >
                      {item.source && <span>{item.source}</span>}
                      {item.source && item.ctime && <span>·</span>}
                      {item.ctime && <span>{item.ctime.slice(0, 10)}</span>}
                    </div>
                  </div>
                  <ExternalLink
                    className="mt-0.5 h-3.5 w-3.5 shrink-0"
                    strokeWidth={1.4}
                    style={{ color: BEAUTY_UI.faint }}
                  />
                </div>
              </a>
            ))}
            <div
              className="border-t py-4 text-center"
              style={{ borderColor: BEAUTY_UI.line }}
            >
              <p className="text-[11px]" style={{ color: BEAUTY_UI.faint }}>
                已加载全部内容
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
