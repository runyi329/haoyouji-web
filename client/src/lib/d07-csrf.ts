// D07 写请求的一次性内存令牌。tRPC 与原生 fetch 上传必须共用同一份缓存，
// 否则重新获取令牌会让另一端手里的旧令牌立即失效。
let d07Csrf: string | null = null;
let d07CsrfLoading: Promise<string> | null = null;

export async function getD07Csrf(): Promise<string> {
  if (d07Csrf) return d07Csrf;
  if (!d07CsrfLoading) {
    d07CsrfLoading = fetch(new URL("/api/auth/d07-csrf", window.location.origin), {
      credentials: "include",
      cache: "no-store",
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("会话安全验证暂不可用，请从HTTPS正式入口进入");
        const data = await response.json();
        if (typeof data.csrf !== "string") throw new Error("会话安全验证暂不可用");
        d07Csrf = data.csrf;
        setTimeout(() => {
          d07Csrf = null;
        }, 3600000);
        return data.csrf;
      })
      .finally(() => {
        d07CsrfLoading = null;
      });
  }
  return d07CsrfLoading;
}
