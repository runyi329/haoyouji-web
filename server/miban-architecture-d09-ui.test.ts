import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MibanChannelNoticeD09 } from "../client/src/pages/miban/MibanChannelNotice-d09";
import { MIBAN_D09_CHANNEL_NOTICE } from "../shared/miban-architecture-d09-channels";

describe("D09 mobile-first channel disclosure and true server contract", () => {
  it("real component renders accurate shared storefront notice without images or fake independent mall claims", () => {
    const html = renderToStaticMarkup(React.createElement(MibanChannelNoticeD09));
    expect(html).toContain('role="note"');
    expect(html).toContain('aria-label="展示频道经营边界"');
    expect(html).toContain("max-w-[480px]");
    expect(html).toContain(MIBAN_D09_CHANNEL_NOTICE);
    expect(html).not.toContain("<img");
  });
  it("channel selection hook calls the real root namespace with no registry fallback or mock data", () => {
    const source = readFileSync(new URL("../client/src/pages/miban/useMibanChannel-d09.ts", import.meta.url), "utf8");
    expect(source).toContain("trpc.mibanChannelsD09.channel.useQuery({ channelId }");
    expect(source).toContain("retry: false");
    expect(source).toContain("!query.isError");
    expect(source).toContain("!query.isFetching");
    expect(source).toContain("未登记或校验失败");
    expect(source).not.toMatch(/mock|setInterval|\.auth\.|fetch\(/i);
  });
});
