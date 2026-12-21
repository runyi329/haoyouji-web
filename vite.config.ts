import { jsxLocPlugin } from "@builder.io/vite-plugin-jsx-loc";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import fs from "node:fs";
import path from "node:path";
import { defineConfig, type Plugin, type ViteDevServer } from "vite";
import { vitePluginManusRuntime } from "vite-plugin-manus-runtime";

// =============================================================================
// Manus Debug Collector - Vite Plugin
// Writes browser logs directly to files, trimmed when exceeding size limit
// =============================================================================

const PROJECT_ROOT = import.meta.dirname;
const LOG_DIR = path.join(PROJECT_ROOT, ".manus-logs");
const MAX_LOG_SIZE_BYTES = 1 * 1024 * 1024; // 1MB per log file
const TRIM_TARGET_BYTES = Math.floor(MAX_LOG_SIZE_BYTES * 0.6); // Trim to 60% to avoid constant re-trimming

type LogSource = "browserConsole" | "networkRequests" | "sessionReplay";

function ensureLogDir() {
  if (!fs.existsSync(LOG_DIR)) {
    fs.mkdirSync(LOG_DIR, { recursive: true });
  }
}

function trimLogFile(logPath: string, maxSize: number) {
  try {
    if (!fs.existsSync(logPath) || fs.statSync(logPath).size <= maxSize) {
      return;
    }

    const lines = fs.readFileSync(logPath, "utf-8").split("\n");
    const keptLines: string[] = [];
    let keptBytes = 0;

    // Keep newest lines (from end) that fit within 60% of maxSize
    const targetSize = TRIM_TARGET_BYTES;
    for (let i = lines.length - 1; i >= 0; i--) {
      const lineBytes = Buffer.byteLength(`${lines[i]}\n`, "utf-8");
      if (keptBytes + lineBytes > targetSize) break;
      keptLines.unshift(lines[i]);
      keptBytes += lineBytes;
    }

    fs.writeFileSync(logPath, keptLines.join("\n"), "utf-8");
  } catch {
    /* ignore trim errors */
  }
}

function writeToLogFile(source: LogSource, entries: unknown[]) {
  if (entries.length === 0) return;

  ensureLogDir();
  const logPath = path.join(LOG_DIR, `${source}.log`);

  // Format entries with timestamps
  const lines = entries.map((entry) => {
    const ts = new Date().toISOString();
    return `[${ts}] ${JSON.stringify(entry)}`;
  });

  // Append to log file
  fs.appendFileSync(logPath, `${lines.join("\n")}\n`, "utf-8");

  // Trim if exceeds max size
  trimLogFile(logPath, MAX_LOG_SIZE_BYTES);
}

/**
 * Vite plugin to collect browser debug logs
 * - POST /__manus__/logs: Browser sends logs, written directly to files
 * - Files: browserConsole.log, networkRequests.log, sessionReplay.log
 * - Auto-trimmed when exceeding 1MB (keeps newest entries)
 */
function vitePluginManusDebugCollector(): Plugin {
  return {
    name: "manus-debug-collector",

    transformIndexHtml(html) {
      if (process.env.NODE_ENV === "production") {
        return html;
      }
      return {
        html,
        tags: [
          {
            tag: "script",
            attrs: {
              src: "/__manus__/debug-collector.js",
              defer: true,
            },
            injectTo: "head",
          },
        ],
      };
    },

    configureServer(server: ViteDevServer) {
      // GET /api/version: Version check endpoint
      server.middlewares.use("/api/version", (req, res, next) => {
        if (req.method !== "GET") {
          return next();
        }

        try {
          const configPath = path.join(PROJECT_ROOT, "server", "version-config.json");
          const config = JSON.parse(fs.readFileSync(configPath, "utf-8"));
          
          const now = new Date();
          const forceUpdateUntil = config.forceUpdateUntil ? new Date(config.forceUpdateUntil) : null;
          
          // 判断是否在强制更新期内
          const shouldCheckVersion = forceUpdateUntil && now < forceUpdateUntil;
          
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({
            version: config.version,
            shouldCheckVersion,
            forceUpdateUntil: config.forceUpdateUntil
          }));
        } catch (error) {
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({
            version: "1.0.0",
            shouldCheckVersion: false,
            forceUpdateUntil: null
          }));
        }
      });

      // POST /__manus__/logs: Browser sends logs (written directly to files)
      server.middlewares.use("/__manus__/logs", (req, res, next) => {
        if (req.method !== "POST") {
          return next();
        }

        const handlePayload = (payload: any) => {
          // Write logs directly to files
          if (payload.consoleLogs?.length > 0) {
            writeToLogFile("browserConsole", payload.consoleLogs);
          }
          if (payload.networkRequests?.length > 0) {
            writeToLogFile("networkRequests", payload.networkRequests);
          }
          if (payload.sessionEvents?.length > 0) {
            writeToLogFile("sessionReplay", payload.sessionEvents);
          }

          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ success: true }));
        };

        const reqBody = (req as { body?: unknown }).body;
        if (reqBody && typeof reqBody === "object") {
          try {
            handlePayload(reqBody);
          } catch (e) {
            res.writeHead(400, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ success: false, error: String(e) }));
          }
          return;
        }

        let body = "";
        req.on("data", (chunk) => {
          body += chunk.toString();
        });

        req.on("end", () => {
          try {
            const payload = JSON.parse(body);
            handlePayload(payload);
          } catch (e) {
            res.writeHead(400, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ success: false, error: String(e) }));
          }
        });
      });
    },
  };
}

// 稳定热预览只关闭 Manus 容器的远程“刷新”指令监听：
// 代码仍可按需由开发者重启预览，用户填写表单时不会被容器的周期刷新清空。
const stablePreview = process.env.MANUS_STABLE_PREVIEW === "true";

// 热链接预览兜底：iPhone Safari 上 HMR 长连接断开时，前端轮询此端点自动整页刷新。
// 仅开发服务器生效，不进入生产构建。
function devAutoReloadStamp(): Plugin {
  return {
    name: "dev-auto-reload-stamp",
    apply: "serve",
    configureServer(server: ViteDevServer) {
      const root = path.resolve(import.meta.dirname);
      const dirs = [path.resolve(root, "client", "src"), path.resolve(root, "shared"), path.resolve(root, "client", "index.html")];
      const walk = (p: string, acc: { max: number; count: number }) => {
        let st: fs.Stats;
        try { st = fs.statSync(p); } catch { return; }
        if (st.isDirectory()) {
          let entries: string[] = [];
          try { entries = fs.readdirSync(p); } catch { return; }
          for (const name of entries) walk(path.join(p, name), acc);
          return;
        }
        acc.max = Math.max(acc.max, st.mtimeMs);
        acc.count += 1;
      };
      let cache = { at: 0, value: "" };
      server.middlewares.use("/__dev_stamp", (_req, res) => {
        const now = Date.now();
        if (now - cache.at > 800) {
          const acc = { max: 0, count: 0 };
          for (const d of dirs) walk(d, acc);
          cache = { at: now, value: `${Math.round(acc.max)}-${acc.count}` };
        }
        res.setHeader("Cache-Control", "no-store");
        res.setHeader("Content-Type", "text/plain; charset=utf-8");
        res.end(cache.value);
      });
    },
  };
}

export default defineConfig(({ command }) => {
  // 预览运行时会向 HTML 注入大型同步脚本；它只用于本地调试，不能进入真实用户的首屏。
  const useManusRuntime = command === "serve" && !stablePreview;

  return {
  plugins: [
    react(),
    tailwindcss(),
    jsxLocPlugin(),
    ...(command === "serve" ? [devAutoReloadStamp()] : []),
    ...(useManusRuntime ? [vitePluginManusRuntime(), vitePluginManusDebugCollector()] : []),
  ],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "client", "src"),
      "@shared": path.resolve(import.meta.dirname, "shared"),
      "@assets": path.resolve(import.meta.dirname, "attached_assets"),
      // Ensure single React instance
      "react": path.resolve(import.meta.dirname, "node_modules", "react"),
      "react-dom": path.resolve(import.meta.dirname, "node_modules", "react-dom"),
    },
  },
  envDir: path.resolve(import.meta.dirname),
  root: path.resolve(import.meta.dirname, "client"),
  publicDir: path.resolve(import.meta.dirname, "client", "public"),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
  },
  server: {
    host: true,
    port: 5173,
    // 稳定预览不建立 HMR 通道，也不监听文件改动，防止表单输入过程中被整页重载。
    hmr: stablePreview ? false : true,
    proxy: {
      "/api": {
        // 生产HTTP已强制跳HTTPS；预览直接代理HTTPS，避免301跳出预览域导致跨域失败。
        target: "https://124.223.54.69:443",
        changeOrigin: true,
        secure: false,
      },
    },
    watch: stablePreview ? { ignored: ["**/*"] } : {
      usePolling: true,
      interval: 1000,
    },
    allowedHosts: [
      ".manuspre.computer",
      ".sg1.manus.computer",
      ".manus.computer",
      ".manus-asia.computer",
      ".manuscomputer.ai",
      ".manusvm.computer",
      ".us2.manus.computer",
      "localhost",
      "127.0.0.1",
    ],
    fs: {
      strict: true,
      deny: ["**/.*"],
    },
  },
  };
});
