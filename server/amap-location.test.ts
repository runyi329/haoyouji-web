import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { reverseAmapLocation, searchAmapPlaces } from "./amap-location";

const originalFetch = globalThis.fetch;

function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

describe("amap-location", () => {
  beforeEach(() => {
    vi.stubEnv("AMAP_WEB_SERVICE_KEY", "test-amap-key");
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("搜索时带城市限定，并返回可用的坐标", async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({
        status: "1",
        info: "OK",
        pois: [
          {
            id: "poi-1",
            name: "琨御府",
            address: "蓝靛厂南路与玲珑路交汇处西北角",
            adname: "海淀区",
            location: "116.290127,39.933720",
          },
        ],
      })
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const places = await searchAmapPlaces({ keyword: "坤玉府", city: "北京市" });

    expect(places).toHaveLength(1);
    expect(places[0]).toMatchObject({
      name: "琨御府",
      lat: 39.93372,
      lon: 116.290127,
    });
    expect(places[0].detail).toContain("海淀区");

    const requested = new URL(String(fetchMock.mock.calls[0][0]));
    expect(requested.searchParams.get("keywords")).toBe("坤玉府");
    expect(requested.searchParams.get("city")).toBe("北京市");
    expect(requested.searchParams.get("citylimit")).toBe("false");
  });

  it("逆地理编码返回八里庄街道，并带出附近地点", async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({
        status: "1",
        info: "OK",
        regeocode: {
          addressComponent: {
            province: "北京市",
            city: [],
            district: "海淀区",
            township: "八里庄街道",
          },
          pois: [
            {
              id: "poi-current",
              name: "琨御府东区",
              address: "玲珑路9号院",
              location: "116.292273,39.933772",
            },
            {
              id: "poi-nearby",
              name: "琨御府",
              address: "蓝靛厂南路与玲珑路交汇处西北角",
              location: "116.290127,39.933720",
            },
          ],
        },
      })
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const result = await reverseAmapLocation({ lat: 39.93372, lon: 116.290127 });

    expect(result.current?.value).toContain("八里庄街道");
    expect(result.current?.value).toContain("北京市");
    expect(result.nearby).toHaveLength(1);
    expect(result.nearby[0].name).toBe("琨御府");
  });

  it("少于两个字时不请求高德，直接返回空", async () => {
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await expect(searchAmapPlaces({ keyword: "坤" })).resolves.toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
