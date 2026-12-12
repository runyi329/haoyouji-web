import fs from "node:fs";
import path from "node:path";
import type { Express, NextFunction, Request, Response } from "express";
import { sdk } from "./_core/sdk";

const DAPP_HTML_PATHS = ["/dapp", "/dapp/", "/dapp/index.html"];

function dappHtmlPath() {
  return process.env.NODE_ENV === "development"
    ? path.resolve(import.meta.dirname, "..", "client/public/dapp/index.html")
    : path.resolve(import.meta.dirname, "public/dapp/index.html");
}

type DappPageUser = {
  name: string;
  avatar: string;
};

function injectDappContext(html: string, canDeploy: boolean, authenticated: boolean, user: DappPageUser) {
  const payload = JSON.stringify(user)
    .replace(/</g, "\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
  const flag = `<script>window.__DAPP_CAN_DEPLOY__=${canDeploy ? "true" : "false"};window.__DAPP_AUTHENTICATED__=${authenticated ? "true" : "false"};window.__DAPP_USER__=${payload};</script>`;
  return html.includes("</head>") ? html.replace("</head>", `${flag}</head>`) : `${flag}${html}`;
}

async function currentDappUser(req: Request): Promise<{ canDeploy: boolean; authenticated: boolean; user: DappPageUser }> {
  // 身份代入/只读支持会话不应获得发币权限；也不展示被代入用户的资料。
  if (req.headers["x-view-as-user-id"]) {
    return { canDeploy: false, authenticated: false, user: { name: "", avatar: "" } };
  }

  try {
    const user = await sdk.authenticateRequest(req);
    return {
      canDeploy: user?.role === "admin" || user?.role === "super_admin",
      authenticated: true,
      user: {
        name: String(user?.name || "").trim(),
        avatar: String(user?.avatar || "").trim(),
      },
    };
  } catch {
    // 未登录或会话失效时按普通访客处理，仍然返回只读查询页。
    return { canDeploy: false, authenticated: false, user: { name: "", avatar: "" } };
  }
}

/**
 * 静态 DApp 的页面级门禁。
 *
 * 普通用户拿到的是不带管理入口的同一张页面；只有脉动网管理员会话
 * 才会注入 __DAPP_CAN_DEPLOY__=true。DApp 的 vendor 资源不受影响。
 * 这不是链上权限：无 Owner 合约仍然无法阻止任何人在站外部署自己的币。
 */
export function registerDappAccess(app: Express) {
  app.get(DAPP_HTML_PATHS, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const html = await fs.promises.readFile(dappHtmlPath(), "utf8");
      const context = await currentDappUser(req);
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
      res.setHeader("Pragma", "no-cache");
      res.setHeader("Expires", "0");
      res.type("html").send(injectDappContext(html, context.canDeploy, context.authenticated, context.user));
    } catch (error) {
      next(error);
    }
  });
}
