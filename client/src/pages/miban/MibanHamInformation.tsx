import type { LimitedProduct } from "../../../../shared/miban-limited-products";

type HamTheme = { primary: string; navy: string; muted: string; border: string; surfaceMuted: string };

/** 火腿食品资料只按目录展示，不补写等级、重量或批次承诺，不介入购买与付款。 */
export function MibanHamInformation({ detail, theme }: { detail: LimitedProduct["detail"]; theme: HamTheme }) {
  if (!detail.factSheet && !detail.servingGuide) return null;
  return (
    <div className="border-y px-5 py-6" style={{ background: theme.surfaceMuted, borderColor: theme.border }}>
      {detail.factSheet && (
        <section data-testid="ham-fact-sheet" aria-label={detail.factSheet.title}>
          <p className="text-[10px] font-bold tracking-[0.16em]" style={{ color: theme.muted }}>食品档案</p>
          <h3 className="mt-1 text-[19px] font-extrabold" style={{ color: theme.navy }}>{detail.factSheet.title}</h3>
          <dl className="mt-4 border-y" style={{ borderColor: theme.border }}>
            {detail.factSheet.items.map((item, index) => (
              <div key={`${item.label}:${index}`} className="grid grid-cols-[95px_minmax(0,1fr)] gap-3 py-2.5 text-[12px] leading-5" style={{ borderBottom: index < detail.factSheet!.items.length - 1 ? `1px solid ${theme.border}` : undefined }}>
                <dt className="min-w-0 break-words" style={{ color: theme.muted }}>{item.label}</dt>
                <dd className="min-w-0 break-words font-medium" style={{ color: theme.navy }}>{item.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {detail.servingGuide && (
        <section className={detail.factSheet ? "mt-7" : ""} data-testid="ham-serving-guide" aria-label={detail.servingGuide.title}>
          <p className="text-[10px] font-bold tracking-[0.16em]" style={{ color: theme.muted }}>食用指南</p>
          <h3 className="mt-1 text-[19px] font-extrabold" style={{ color: theme.navy }}>{detail.servingGuide.title}</h3>
          <div className="mt-4 grid grid-cols-2 gap-3">
            {detail.servingGuide.items.map((item, index) => (
              <article key={`${item.title}:${index}`} className="min-w-0 border bg-white p-3" style={{ borderColor: theme.border }}>
                <div className="mb-2 h-0.5 w-5" style={{ background: theme.primary }} />
                <h4 className="break-words text-[13px] font-bold" style={{ color: theme.navy }}>{item.title}</h4>
                <p className="mt-1.5 break-words text-[11px] leading-[19px]" style={{ color: theme.muted }}>{item.description}</p>
              </article>
            ))}
          </div>
          {detail.servingGuide.note && <p className="mt-3 text-[10px] leading-[18px]" style={{ color: theme.muted }}>{detail.servingGuide.note}</p>}
        </section>
      )}
    </div>
  );
}
