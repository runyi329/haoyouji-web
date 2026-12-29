import { createD41ErrorLogRouter } from "../miban-architecture-d41-error-log";
import "dotenv/config";
import express from "express";
import { createServer } from "http";
import net from "net";
import { createExpressMiddleware } from "@trpc/server/adapters/express";

import { appRouter, startD43RootBackgroundTasks, stopD43RootBackgroundTasks } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";
import { registerDappAccess } from "../dapp-access";
import { ensureDappWalletBookTable, registerDappWalletBook } from "../dapp-wallet-book";
import { ensureDappWalletBindingTable, registerDappWalletBindings } from "../dapp-wallet-bindings";
import { ensureDappWalletConnectionTable, registerDappWalletConnections } from "../dapp-wallet-connections";
import { registerDappTokenPrices } from "../dapp-token-prices";
import { registerDappWatchAddress } from "../dapp-watch-address";
import { registerDappRecharge } from "../dapp-recharge";
import { registerStorageProxy } from "./storageProxy";
import versionApi from "../version-api";
import { getDb } from "../db";
import { startScanner } from "../blockchain-scanner";
import { startTierScanner } from "../af-tier-scanner";
import { startPriceScanner, subscribeT0EthPerpetualMark } from "../price-scanner";
import { startHoldingSourceRefresh } from "../holding-source-cache";
import { startManualStockCloseScheduler } from "../manual-stock-close-scheduler";
import { ensureLedgerStockPortfolioTables } from "../ledger-stock-portfolio";
import { startLedger52T0ExpiredOptionScanner, startLedger52T0PendingOrderScanner } from "../ledger52-t0-journal";
import { startLedger52T0WeeklySettlementScheduler } from "../ledger52-t0-weekly-settlement";
import { startFunderScanner } from "../funder-price-scanner";
import { startEnergyPriceScanner } from "../energy-price-scanner";
import { smsService } from "../sms-service";
import { ensureBeautyTables } from "../db-beauty-init";
import { ensureZidingCommerceTables, runZidingOrderLifecycleSweep } from "../ziding-commerce-router";
import { registerMibanLogisticsCallback } from "../miban-logistics-callback";
import { inspectD08StartupReadiness } from "../miban-architecture-d08-runtime";
import { registerMibanLogisticsPreviewGuard } from "../miban-logistics-preview";
import { d07SecurityConfig, d07WriteSourceGuard, d07MintCsrf, D07_CSRF_COOKIE, d07CookieOptions, d07SafeLogUrl } from "../miban-architecture-d07-security";
import { d07CheckInfrastructure, d07RequireRequestSession } from "../miban-architecture-d07-sessions";
import { sdk } from "./sdk";

async function initFieldCategories() {
  try {
    const { contactFieldCategories } = await import('../../drizzle/schema');
    const db = await getDb();
    if (!db) return;
    
    const categories = [
      '星座', '生日', '血型', '属相', '年龄', '身高', '鞋码', '民族',
      '饮食', '习惯', '健康', '性格', '品牌', '娱乐',
      '公司', '行业', '类型', '职业', '征信', '财务', '法务', '劳务',
      '税务', '人事', '公户', '私户',
      '电话', '微信', '邮箱', '地址'
    ];
    
    const existing = await db.select().from(contactFieldCategories);
    const existingNames = new Set(existing.map(c => c.name));
    
    // 使用管理员ID（28）
    const adminUserId = 28;
    
    let created = 0;
    for (const name of categories) {
      if (!existingNames.has(name)) {
        await db.insert(contactFieldCategories).values({
          name,
          icon: '',
          parentCategoryId: null,
          parentUserId: adminUserId,
          createdAt: new Date(),
        });
        created++;
      }
    }
    
    if (created > 0) {
      console.log(`[初始化] 创建了 ${created} 个字段分类`);
    }
  } catch (error) {
    console.error('[初始化] 字段分类创建失败:', error);
  }
}

async function initRedCubeProduct() {
  try {
    const { beautyBrands, beautyProducts, beautyProductCategories } = await import('../../drizzle/beauty-schema');
    const { eq } = await import('drizzle-orm');
    const db = await getDb();
    if (!db) return;

    // 检查商品是否已存在
    const existing = await db.select().from(beautyProducts)
      .where(eq(beautyProducts.name, '红立方光焕能舱'))
      .limit(1);
    if (existing.length > 0) return;

    // 确保品牌存在
    let brandId: number;
    const existingBrand = await db.select().from(beautyBrands)
      .where(eq(beautyBrands.name, 'IDEALIGHT'))
      .limit(1);
    if (existingBrand.length > 0) {
      brandId = existingBrand[0].id;
    } else {
      await db.insert(beautyBrands).values({
        name: 'IDEALIGHT',
        description: '上海佰时特健康科技有限公司旗下品牌，专注红光生物光疗设备研发，产品通过国家CMA计量认证与CNAS实验室认证。',
        logoUrl: null,
        bannerUrl: null,
        isActive: 1,
        sortOrder: 0,
      });
      const newBrand = await db.select().from(beautyBrands)
        .where(eq(beautyBrands.name, 'IDEALIGHT')).limit(1);
      brandId = newBrand[0].id;
    }

    // 确保分类存在
    let categoryId: number;
    const existingCat = await db.select().from(beautyProductCategories)
      .where(eq(beautyProductCategories.name, '健康仪器'))
      .limit(1);
    if (existingCat.length > 0) {
      categoryId = existingCat[0].id;
    } else {
      await db.insert(beautyProductCategories).values({
        name: '健康仪器',
        type: 'health',
        isActive: 1,
        sortOrder: 0,
      });
      const newCat = await db.select().from(beautyProductCategories)
        .where(eq(beautyProductCategories.name, '健康仪器')).limit(1);
      categoryId = newCat[0].id;
    }

    // 插入商品
    const description = `红立方光焕能舱 | 给身体充能

【产品亮点】
精准黄金波长 · 超大能量密度 · 网络远程监控 · 智能恒温保护
定时时间控制 · 两档速度选择 · 智能语音提示 · 独立新风系统

【六大核心功效】
1. 焕活身体活力，提升精气神——温和唤醒身体能量，让人更有精神、不易疲惫
2. 促进身体循环，周身舒畅——助力气血顺畅运行，改善身体发沉、手脚易凉的状态
3. 温和排浊，身体更轻松——微微出汗，帮助代谢多余湿气与浊物，体感轻盈舒适
4. 舒缓身心，提升睡眠质量——放松神经，帮助睡得更安稳，晨起更有活力
5. 焕亮肌肤状态，透出好气色——温和养护肌肤，让肤色更透亮、肤质更细腻
6. 调理身体状态，体质更稳定——长期坚持，帮助身体保持良好状态，日常更有活力

【科学原理】
红光波长630–680nm，属于生物活性光，可安全穿透皮下8–10mm，激活细胞线粒体产生ATP（细胞能量），促进一氧化氮（NO）释放，改善微循环。

【产品规格】
型号：RQ-22 | 品牌：IDEALIGHT | 生产商：上海佰时特健康科技有限公司
检测标准：GB 4706.1-2005 | 检测结论：合格品 | 报告编号：W02414500335

【认证资质】CMA计量认证 · CNAS实验室认证 · 国际互认资质`;

    await db.insert(beautyProducts).values({
      name: '红立方光焕能舱',
      description,
      price: '30000.00',
      imageUrl: 'https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/assets/redcube-hero_f052e330.webp',
      brandId,
      categoryId,
      specification: '型号 RQ-22',
      stock: 99,
      isActive: 1,
      sortOrder: 0,
    });
    console.log('[初始化] 红立方光焕能舱商品已创建');
  } catch (error) {
    console.error('[初始化] 红立方商品创建失败:', error instanceof Error ? error.message : error);
  }
}

function isPortAvailable(port: number): Promise<boolean> {
  return new Promise(resolve => {
    const server = net.createServer();
    server.listen(port, () => {
      server.close(() => resolve(true));
    });
    server.on("error", () => resolve(false));
  });
}

async function findAvailablePort(startPort: number = 3000): Promise<number> {
  for (let port = startPort; port < startPort + 20; port++) {
    if (await isPortAvailable(port)) {
      return port;
    }
  }
  throw new Error(`No available port found starting from ${startPort}`);
}

async function initAgSyncSources() {
  try {
    const { getDbConnection } = await import('../db');
    const conn = await getDbConnection();
    if (!conn) return;

    // 固定使用 54 号账本（AG 图片提示词账本）
    const AG_LEDGER_ID = 54;
    console.log(`[AG初始化] AG 账本 ID: ${AG_LEDGER_ID}`);

    // 预置数据源列表
    const presetSources = [
      {
        name: 'OpenNana',
        api_url: 'https://api.opennana.com/api/prompts',
        model_name: 'flux',
        sync_rule: '增量同步策略：API按ID降序返回数据，每次同步从第1页开始，遇到已存在的ID即停止。通常只需拉取1-2页即可获取所有新内容，避免重复下载全量数据。图片自动上传至腾讯云COS存储。',
      },
      {
        name: 'aiart.pics',
        api_url: 'https://aiart.pics/api/prompts',
        model_name: 'nanoBanana-Pro',
        sync_rule: '增量同步策略：API使用offset分页（limit=20&offset=0），按publishedAt降序返回数据。每次同步从第1页开始，通过imageKey中的aiartpics_{id}_前缀判断是否已存在，遇到已存在的记录即停止。图片CDN地址为https://img1.aiart.pics/{path}，提示词在详情接口的prompts数组中，支持中文标题和标签。',
      },
    ];

    for (const source of presetSources) {
      const [existRows] = await (conn as any).execute(
        'SELECT id, ledger_id FROM ag_sync_sources WHERE name = ? LIMIT 1',
        [source.name]
      );
      if ((existRows as any[]).length === 0) {
        // 不存在则插入
        await (conn as any).execute(
          'INSERT INTO ag_sync_sources (ledger_id, name, api_url, model_name, sync_rule, status, last_max_id, total_synced) VALUES (?, ?, ?, ?, ?, \'active\', 0, 0)',
          [AG_LEDGER_ID, source.name, source.api_url, source.model_name, source.sync_rule]
        );
        console.log(`[AG初始化] 数据源「${source.name}」已创建`);
      } else {
        // 已存在：如果 ledger_id 不对则修正
        const existingLedgerId = (existRows as any[])[0].ledger_id;
        if (existingLedgerId !== AG_LEDGER_ID) {
          await (conn as any).execute(
            'UPDATE ag_sync_sources SET ledger_id = ? WHERE name = ?',
            [AG_LEDGER_ID, source.name]
          );
          console.log(`[AG初始化] 数据源「${source.name}」ledger_id 已从 ${existingLedgerId} 修正为 ${AG_LEDGER_ID}`);
        } else {
          console.log(`[AG初始化] 数据源「${source.name}」已存在且 ledger_id 正确，跳过`);
        }
      }
    }
    console.log('[AG初始化] ✅ 数据源初始化完成');
  } catch (error) {
    console.error('[AG初始化] 数据源初始化失败:', error instanceof Error ? error.message : error);
  }
}

async function startServer() {
  // No initialization, listener or background work before the production gate.
  if (process.env.NETWORK_FAIL_CLOSED === "1") throw new Error("隔离验收不启动服务器或建立生产连接");
  const d07Config = d07SecurityConfig();
  const authDb = await (await import("../db")).getDbConnection();
  if (!authDb) throw new Error("D07 auth infrastructure unavailable");
  try { await d07CheckInfrastructure(authDb); } finally { await authDb.end(); } // connection is never retained at startup
  try {
    await ensureDappWalletBookTable();
  } catch (error) {
    // 地址簿是 DApp 的附加功能，建表失败不能阻断登录和主站启动；接口会在首次访问时重试。
    console.warn("[DApp钱包簿] 启动时检查表失败:", error instanceof Error ? error.message : error);
  }
  try {
    await ensureDappWalletBindingTable();
  } catch (error) {
    // 钱包签名绑定同样是附加功能，建表失败不能阻断主站启动；接口会在首次访问时重试。
    console.warn("[DApp钱包绑定] 启动时检查表失败:", error instanceof Error ? error.message : error);
  }
  try {
    await ensureDappWalletConnectionTable();
  } catch (error) {
    // 钱包连接状态是充值页的附加状态，建表失败不能阻断登录和主站启动；接口会在首次访问时重试。
    console.warn("[DApp钱包连接] 启动时检查表失败:", error instanceof Error ? error.message : error);
  }
  // read only: migration is an explicit preflight, never a GET side effect
  const isFastPreview = process.env.FAST_PREVIEW === 'true';
  if (isFastPreview) {
    console.log('[FastPreview] 跳过无关模块初始化与后台扫描，仅启动页面与 API 热预览');
  } else {
    // 初始化字段分类
    await initFieldCategories();
    // 确保奢贝美容院数据库表存在
    await ensureBeautyTables();
    // 初始化红立方商品
    await initRedCubeProduct();

    // 初始化数据库（确保意见本等功能所需字段存在）
    const { initDatabase } = await import('../db-init');
    await initDatabase();

    // 添加管理员为企业成员
    const { addAdminAsMember } = await import('../add-admin-member');
    await addAdminAsMember();

    // 初始化 AI 用量监控表
    const { initAIMonitorTables } = await import('../ai-monitor');
    await initAIMonitorTables();
    // 初始化 AG 同步数据源（确保 OpenNana 和 aiart.pics 记录存在）
    await initAgSyncSources();
  }
  
  const app = express();
  // Only explicitly configured proxy IP/CIDR boundaries may affect req.secure/ip.
  const trustedProxy = (process.env.AUTH_TRUSTED_PROXY_CIDRS || "").split(",").map(v => v.trim()).filter(Boolean);
  app.set("trust proxy", trustedProxy.length ? trustedProxy : false);
  const server = createServer(app);
  registerMibanLogisticsPreviewGuard(app);
  registerMibanLogisticsCallback(app);
  // D41 must be BEFORE the 50mb global parser (including chunked JSON requests).
  app.use(createD41ErrorLogRouter());
  // Configure body parser with larger size limit for file uploads
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  app.get("/api/auth/d07-csrf", (req, res) => {
    if (d07Config.production && !req.secure) return res.status(400).json({ error: "HTTPS required" });
    res.setHeader("Cache-Control", "no-store");
    const csrf = d07MintCsrf(d07Config);
    res.cookie(D07_CSRF_COOKIE, csrf, { ...d07CookieOptions(d07Config.production), maxAge: 7200000 });
    return res.json({ csrf }); // memory-only client proof; cookie itself remains HttpOnly
  });
  const sourceGuard = d07WriteSourceGuard(d07Config);
  // Existing provider/server hooks retain their own signature/API-secret authentication.
  // The signed miban logistics route was mounted above and is NOT a cookie-auth exception.
  const independentHooks = new Set(["/api/alipay/notify", "/api/yaban-pay/alipay/notify", "/api/yaban-pay/wechat/notify", "/api/wecom/callback", "/api/internal/sync-crypto", "/api/wc-odds/push", "/api/scheduled/wc-odds-fetch"]);
  app.use("/api", (req, res, next) => {
    if (independentHooks.has(req.originalUrl.split("?")[0]) && !req.headers.cookie && !req.headers.authorization) return next();
    return sourceGuard(req, res, next);
  });
  // Non-tRPC browser writes cannot use a read-only support session either.
  app.use("/api", async (req, res, next) => {
    if (req.originalUrl.startsWith("/api/trpc")) return next();
    if (!req.headers.cookie && !req.headers.authorization) return next();
    try {
      await sdk.authenticateRequest(req);
      if (d07RequireRequestSession(req).mode === "support_readonly") return res.status(403).json({ error: "只读支持会话禁止写入" });
      return next();
    } catch {
      if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next(); // invalid ordinary cookies do not lock public reads
      return res.status(401).json({ error: "有效本人会话必需" });
    }
  });
  // 版本检测必须在静态 SPA fallback 之前返回 JSON，避免客户端将首页HTML当作版本响应解析。
  app.use(versionApi);
  registerStorageProxy(app);
  // 相册封面裁剪：浏览器 canvas 需要同源图片，COS 带参数会被强制下载，这里做只读同源代理。
  app.get("/api/gallery/cover-source", async (req: any, res: any) => {
    try {
      const raw = String(req.query.url || "");
      const url = new URL(raw);
      if (url.protocol !== "https:" || url.hostname !== "haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com") {
        return res.status(400).json({ error: "图片地址不允许" });
      }
      const upstream = await fetch(url.toString(), { headers: { Origin: "" } as any });
      if (!upstream.ok || !upstream.body) return res.status(502).json({ error: "图片获取失败" });
      const type = upstream.headers.get("content-type") || "image/jpeg";
      if (!type.startsWith("image/")) return res.status(400).json({ error: "不是图片" });
      res.setHeader("Content-Type", type);
      res.setHeader("Cache-Control", "private, max-age=600");
      const buf = Buffer.from(await upstream.arrayBuffer());
      return res.end(buf);
    } catch {
      return res.status(400).json({ error: "图片地址不正确" });
    }
  });

  /**
   * T+0前台行情只接收服务端统一缓存的ETH永续标记价。SSE为单向流，不向浏览器暴露
   * 订单、资金、成员或数据库数据；前端在页面隐藏或离开时会主动断开。
   */
  app.get('/api/t0/eth-perpetual-mark/stream', (req: any, res: any) => {
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    res.write('retry: 1000\n\n');

    let closed = false;
    const writeSnapshot = (snapshot: { price: number | null; updatedAt: string | null; source: string; ageMilliseconds: number | null }) => {
      if (closed || !Number.isFinite(Number(snapshot.price)) || Number(snapshot.price) <= 0) return;
      res.write(`event: mark\ndata: ${JSON.stringify(snapshot)}\n\n`);
    };
    const unsubscribe = subscribeT0EthPerpetualMark(writeSnapshot);
    const heartbeat = setInterval(() => {
      if (!closed) res.write(`: heartbeat ${Date.now()}\n\n`);
    }, 15_000);
    const cleanup = () => {
      if (closed) return;
      closed = true;
      clearInterval(heartbeat);
      unsubscribe();
    };
    req.on('close', cleanup);
    res.on('close', cleanup);
  });

  // D41 is the sole bounded error-log route, mounted before global parsing above.

  // 临时调试端点默认不注册。只有受控的本地排障环境显式设置开关后才可用。
  // 生产环境不得暴露用户、账本、订单或数据库结构的调试数据。
  if (process.env.ENABLE_DEBUG_ENDPOINTS === 'true' && process.env.NODE_ENV !== 'production') {
  // 临时调试端点：查询59号账本equity_shares和ledger_members数据
  app.get('/api/debug/ledger59', async (_req: any, res: any) => {
    try {
      const { getDbConnection } = await import('../db.js');
      const db = await getDbConnection();
      if (!db) return res.json({ error: 'DB连接失败' });
      const [shares] = await (db as any).execute(
        'SELECT es.id, es.userId, es.shareType, es.shareCount, es.grantDate, u.name as userName FROM equity_shares es LEFT JOIN users u ON u.id = es.userId WHERE es.ledgerId=59 ORDER BY es.id'
      ) as any;
      const [members] = await (db as any).execute(
        'SELECT lm.userId, lm.role, u.name as userName FROM ledger_members lm LEFT JOIN users u ON u.id = lm.userId WHERE lm.ledgerId=59'
      ) as any;
      res.json({ shares, members, sharesCount: (shares as any[]).length, membersCount: (members as any[]).length });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });
  // 临时调试：检查 users 表结构
  app.get('/api/debug/users-columns', async (_req: any, res: any) => {
    try {
      const { getDbConnection } = await import('../db.js');
      const db = await getDbConnection();
      if (!db) return res.json({ error: 'DB连接失败' });
      const [cols] = await (db as any).execute('SHOW COLUMNS FROM users') as any;
      res.json({ columns: (cols as any[]).map((c: any) => c.Field) });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });
  // 临时迁移接口：添加 miban_role 列
  app.get('/api/debug/migrate-miban-role', async (_req: any, res: any) => {
    try {
      const { getDbConnection } = await import('../db.js');
      const db = await getDbConnection();
      if (!db) return res.json({ error: 'DB连接失败' });
      // 检查列是否已存在
      const [cols] = await (db as any).execute(
        "SHOW COLUMNS FROM users LIKE 'miban_role'"
      ) as any;
      if ((cols as any[]).length > 0) {
        return res.json({ ok: true, message: 'miban_role 列已存在，无需迁移' });
      }
      // 添加列
      await (db as any).execute(
        "ALTER TABLE users ADD COLUMN miban_role ENUM('parent', 'baby') NOT NULL DEFAULT 'baby'"
      );
      res.json({ ok: true, message: 'miban_role 列已添加' });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });
  // 临时调试端点：查询刘丽凡在59号账本的股权数据
  app.get('/api/debug/lilifan59', async (_req: any, res: any) => {
    try {
      const { getDbConnection } = await import('../db.js');
      const db = await getDbConnection();
      if (!db) return res.json({ error: 'DB连接失败' });
      // 找刘丽凡userId
      const [userRows] = await (db as any).execute(
        "SELECT id, username, nickname FROM users WHERE nickname LIKE '%刘丽凡%' OR username LIKE '%刘丽凡%' LIMIT 5"
      ) as any;
      const uid = userRows?.[0]?.id;
      if (!uid) return res.json({ error: '未找到刘丽凡用户', userRows });
      // ledger_members
      const [members] = await (db as any).execute(
        'SELECT * FROM ledger_members WHERE ledgerId=59 AND userId=?', [uid]
      ) as any;
      // equity_shares
      const [shares] = await (db as any).execute(
        'SELECT id, ledgerId, userId, shareType, shareCount, resourceWeight, capitalWeight, eventType, eventDate, createdAt FROM equity_shares WHERE ledgerId=59 AND userId=? ORDER BY createdAt DESC', [uid]
      ) as any;
      // equity_transfers
      const [transfers] = await (db as any).execute(
        'SELECT id, ledgerId, fromUserId, toUserId, fromShareCount, toShareCount, status, createdAt FROM equity_transfers WHERE ledgerId=59 AND (fromUserId=? OR toUserId=?) ORDER BY createdAt DESC', [uid, uid]
      ) as any;
      res.json({ uid, userInfo: userRows[0], members, shares, transfers });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // 临时调试端点：查询52号账本动态消息数据
  app.get('/api/debug/ledger52', async (_req: any, res: any) => {
    try {
      const { getDbConnection } = await import('../db.js');
      const db = await getDbConnection();
      if (!db) return res.json({ error: 'DB连接失败' });
      // 查52号账本成员
      const [memberRows] = await (db as any).execute(
        'SELECT lm.userId, u.name, u.username FROM ledger_members lm LEFT JOIN users u ON u.id=lm.userId WHERE lm.ledgerId=52'
      ) as any;
      const memberIds = (memberRows as any[]).map((r: any) => r.userId);
      // 查充值记录
      let rechargeRows: any[] = [];
      if (memberIds.length > 0) {
        const ph = memberIds.map(() => '?').join(',');
        const [rows] = await (db as any).execute(
          `SELECT ro.id, ro.user_id, ro.amount, ro.currency, ro.status, ro.completed_at, ro.ledger_id, u.name, u.username FROM recharge_orders ro LEFT JOIN users u ON u.id=ro.user_id WHERE ro.user_id IN (${ph}) ORDER BY ro.completed_at DESC LIMIT 5`,
          memberIds
        ) as any;
        rechargeRows = rows;
      }
      // 查af_orders
      const [orderRows] = await (db as any).execute(
        'SELECT o.id, o.user_id, o.coin, o.side, o.amount, o.status, o.updated_at, u.name, u.username FROM af_orders o LEFT JOIN users u ON u.id=o.user_id WHERE o.ledger_id=52 ORDER BY o.updated_at DESC LIMIT 5'
      ) as any;
      res.json({ members: memberRows, memberCount: memberIds.length, memberIds, rechargeRows, orderRows });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // 临时调试端点：查询equity_weights表数据
  app.get('/api/debug/equity-weights', async (_req: any, res: any) => {
    try {
      const { getDbConnection } = await import('../db.js');
      const db = await getDbConnection();
      if (!db) return res.json({ error: 'DB连接失败' });
      const [weights] = await (db as any).execute(
        'SELECT ew.user_id, ew.resource_weight, ew.capital_weight, u.name FROM equity_weights ew LEFT JOIN users u ON u.id = ew.user_id ORDER BY ew.user_id'
      ) as any;
      const [allUsers] = await (db as any).execute(
        'SELECT id, name FROM users ORDER BY id LIMIT 50'
      ) as any;
      res.json({ weights, allUsers, weightsCount: (weights as any[]).length });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // 临时调试端点：查询推荐关系原始数据（排查完成后删除）
  app.get('/api/debug/referrals/:userId', async (req, res) => {
    try {
      const { getDbConnection } = await import('../db.js');
      const db = await getDbConnection();
      if (!db) return res.json({ error: 'DB连接失败' });
      const userId = Number(req.params.userId);
      // 查该userId在users表的信息
      const [[userRow]] = await (db as any).execute('SELECT id, name, username, invited_by_user_id FROM users WHERE id = ? LIMIT 1', [userId]) as any;
      // 查该userId对应的contacts记录（linkedUserId字段）
      const [selfContacts] = await (db as any).execute('SELECT id, parentUserId, name, linkedUserId, referrerId FROM contacts WHERE linkedUserId = ? LIMIT 20', [userId]) as any;
      const selfIds = (selfContacts as any[]).map((c: any) => c.id);
      // 查referrerId指向这些contactId的记录
      let byReferrerId: any[] = [];
      if (selfIds.length > 0) {
        const ph = selfIds.map(() => '?').join(',');
        const [r] = await (db as any).execute(`SELECT id, parentUserId, name, referrerId, linkedUserId FROM contacts WHERE referrerId IN (${ph}) LIMIT 30`, selfIds) as any;
        byReferrerId = r as any[];
      }
      // 查users.invited_by_user_id = userId的用户
      const [invitedUsers] = await (db as any).execute('SELECT id, name, username, invited_by_user_id FROM users WHERE invited_by_user_id = ? LIMIT 30', [userId]) as any;
      // 全局统计：查看推荐关系数据到底存在哪里
      const [[globalStats]] = await (db as any).execute(
        `SELECT 
          (SELECT COUNT(*) FROM contacts WHERE referrerId IS NOT NULL AND referrerId != 0) AS contactsWithReferrer,
          (SELECT COUNT(*) FROM users WHERE invited_by_user_id IS NOT NULL AND invited_by_user_id != 0) AS usersWithInviter,
          (SELECT COUNT(*) FROM referral_approvals) AS referralApprovalsTotal
        `
      ) as any;
      // 查contacts表中referrerId不为空的前5条样本
      const [sampleReferrers] = await (db as any).execute(
        'SELECT id, parentUserId, name, referrerId, linkedUserId FROM contacts WHERE referrerId IS NOT NULL AND referrerId != 0 LIMIT 5'
      ) as any;
      // 查users表中invited_by_user_id不为空的前5条样本
      const [sampleInvited] = await (db as any).execute(
        'SELECT id, name, username, invited_by_user_id FROM users WHERE invited_by_user_id IS NOT NULL AND invited_by_user_id != 0 LIMIT 5'
      ) as any;
      // 直接用getMemberStats同款SQL查询，对比两个接口的差异
      const [[memberStatsDirect]] = await (db as any).execute(
        'SELECT COUNT(*) as cnt FROM users WHERE invited_by_user_id = ?',
        [userId]
      ) as any;
      // 查询这些被邀请的用户的完整信息
      const [invitedByDirect] = await (db as any).execute(
        'SELECT id, name, username, avatar, invited_by_user_id FROM users WHERE invited_by_user_id = ? LIMIT 20',
        [userId]
      ) as any;
      res.json({ userId, userRow, selfContacts, selfIds, byReferrerId, invitedUsers, globalStats, sampleReferrers, sampleInvited, memberStatsDirect, invitedByDirect });
    } catch (e: any) {
      res.json({ error: e.message });
    }
  });

  }

  // AI search router
  const aiSearchModule = await import('../ai-search.js');
  app.use(aiSearchModule.default);
  // AI prompts management router
  const aiPromptsModule = await import('../ai-prompts.js');
  app.use(aiPromptsModule.default);
  // Company reports management router
  const companyReportsModule = await import('../company-reports.js');
  app.use(companyReportsModule.default);
  // Ledger export router
  const ledgerExportModule = await import('../ledger-export.js');
  app.use(ledgerExportModule.default);
  // Valuation management routers
  const valuationModule = await import('../valuation-api.js');
  app.use('/api/valuation', valuationModule.default);
  const adminValuationModule = await import('../admin-valuation-api.js');
  app.use('/api/admin/valuation', adminValuationModule.default);
  // 支付宝 WAP 支付路由
  const alipayRouterModule = await import('../alipay-router.js');
  app.use(alipayRouterModule.default);
  // 牙办齿科商城 - 真实支付(微信/支付宝)创建与回调路由
  const yabanPayModule = await import('../yaban-payment-callback-router.js');
  app.use(yabanPayModule.default);
  // 牙伴 AI 语音秘书 - 二进制上传接口（绕开 iOS base64 内存限制）
  const yabanVoiceUploadModule = await import('../yaban-voice-upload-router.js');
  app.use(yabanVoiceUploadModule.default);
  // 旺咔宠物相册 - 小视频上传（最长 5 分钟，走 COS）
  const wangkaVideoUploadModule = await import('../wangka-video-upload-router.js');
  app.use(wangkaVideoUploadModule.default);
  // 旺咔宠物相册 - 原图兜底上传（HEIC/浏览器压缩失败时走 COS）
  const wangkaPhotoUploadModule = await import('../wangka-photo-upload-router.js');
  app.use(wangkaPhotoUploadModule.default);
  // 食物热量扫描路由
  const foodCalorieModule = await import('../food-calorie-router.js');
  app.use(foodCalorieModule.default);
  const energyProxyModule = await import('../energy-proxy-router.js');
  app.use(energyProxyModule.default);
  // 米伴订单 PNG 导出：将固定白名单内的 COS 商品图同源返回，避免浏览器画布跨域丢图。
  const mibanExportImageModule = await import('../miban-export-image-router.js');
  app.use(mibanExportImageModule.default);
  // 黄金行情路由（Yahoo Finance）
  const goldTrackerModule = await import('../gold-tracker-router.js');
  app.use(goldTrackerModule.default);
  // 企业微信 + Manus API 集成路由
  const wecomManusModule = await import('../wecom-manus-router.js');
  app.use(wecomManusModule.default);
  // 企业微信管理后台路由（账号绑定管理）
  const wecomAdminModule = await import('../wecom-admin-router.js');
  app.use(wecomAdminModule.default);
  // 企业微信渠道详情页扩展路由（配置/用户/知识库/日志AI分析）
  const wecomChannelExtraModule = await import('../wecom-channel-extra.js');
  app.use(wecomChannelExtraModule.default);
  // 发票管理路由
  const invoiceModule = await import('../invoice-router.js');
  app.use(invoiceModule.default);

  // 内部数字币数据补全接口（仅允许本机调用）
  app.post('/api/internal/sync-crypto', async (req: any, res: any) => {
    const ip = req.ip || req.socket?.remoteAddress || '';
    if (!ip.includes('127.0.0.1') && !ip.includes('::1') && ip !== 'localhost') {
      return res.status(403).json({ error: '仅允许本机调用' });
    }
    try {
      const { syncLatestFromBinance } = await import('../db-crypto.js');
      const symbols = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT'];
      const results: any[] = [];
      for (const sym of symbols) {
        try {
          const r = await syncLatestFromBinance(sym);
          results.push({ symbol: sym, added: r.added, latestDate: r.latestDate });
          console.log(`[内部补全] ${sym} 新增 ${r.added} 条，最新日期: ${r.latestDate}`);
        } catch (e: any) {
          results.push({ symbol: sym, error: e.message });
          console.error(`[内部补全] ${sym} 失败:`, e.message);
        }
      }
      return res.json({ success: true, results });
    } catch (e: any) {
      return res.status(500).json({ error: e.message });
    }
  });

  // 世界杯赔率外部推送接口（沙箱抓取后POST数据到此接口写入DB）
  app.post("/api/wc-odds/push", async (req: any, res: any) => {
    try {
      // 密钥验证
      const secret = req.headers["x-wc-odds-secret"] as string;
      const expectedSecret = process.env.WC_ODDS_PUSH_SECRET || 'wc2026-odds-push-secret';
      if (secret !== expectedSecret) {
        return res.status(403).json({ error: "invalid secret" });
      }

      const { teams } = req.body as { teams: Array<{
        rank: number;
        teamName: string;
        teamCode: string;
        pinnacleOdds: number | null;
        williamHillOdds: number | null;
      }> };

      if (!teams || !Array.isArray(teams) || teams.length === 0) {
        return res.status(400).json({ error: "teams array required" });
      }

      const { getDb, getDbConnection } = await import('../db');

      // 确保表存在
      try {
        const conn = await getDbConnection();
        if (conn) {
          await conn.execute(`CREATE TABLE IF NOT EXISTS wc_odds_snapshots (
            id INT AUTO_INCREMENT PRIMARY KEY,
            fetched_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            source VARCHAR(100) NOT NULL DEFAULT 'wc-2026.com',
            team_count INT NOT NULL DEFAULT 0,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            INDEX wc_odds_snapshots_fetched_at_idx (fetched_at)
          )`);
          await conn.execute(`CREATE TABLE IF NOT EXISTS wc_odds_records (
            id INT AUTO_INCREMENT PRIMARY KEY,
            snapshot_id INT NOT NULL,
            rank INT NOT NULL,
            team_name VARCHAR(100) NOT NULL,
            team_code VARCHAR(20),
            pinnacle_odds VARCHAR(20),
            william_hill_odds VARCHAR(20),
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            INDEX wc_odds_records_snapshot_id_idx (snapshot_id),
            INDEX wc_odds_records_team_name_idx (team_name)
          )`);
        }
      } catch (tableErr) {
        console.warn('[WC Odds Push] 建表检查:', tableErr);
      }

      const { wcOddsSnapshots, wcOddsRecords } = await import('../../drizzle/schema');
      const db = await getDb();
      if (!db) return res.status(500).json({ error: 'DB unavailable' });

      // 创建快照
      const [snapshot] = await db.insert(wcOddsSnapshots).values({
        source: 'wc-2026.com',
        teamCount: teams.length,
      });
      const snapshotId = (snapshot as any).insertId as number;

      // 批量插入赔率
      await db.insert(wcOddsRecords).values(
        teams.map((t: any) => ({
          snapshotId,
          rank: t.rank,
          teamName: t.teamName,
          teamCode: t.teamCode || '',
          pinnacleOdds: t.pinnacleOdds != null ? String(t.pinnacleOdds) : null,
          williamHillOdds: t.williamHillOdds != null ? String(t.williamHillOdds) : null,
        }))
      );

      console.log(`[WC Odds Push] 快照 #${snapshotId} 已保存，共 ${teams.length} 支球队`);
      return res.json({ ok: true, snapshotId, teamCount: teams.length });
    } catch (e: any) {
      console.error('[WC Odds Push] 失败:', e.message);
      return res.status(500).json({ error: e.message });
    }
  });

  // 世界杯赔率定时抓取回调（Heartbeat cron）
  app.post("/api/scheduled/wc-odds-fetch", async (req: any, res: any) => {
    try {
      const taskUid = req.headers["x-manus-cron-task-uid"] as string;
      if (!taskUid) {
        return res.status(403).json({ error: "cron-only endpoint" });
      }
      const { fetchAndSaveOdds } = await import('../wcOddsScraper');
      const result = await fetchAndSaveOdds();
      console.log(`[WC Odds Cron] 抓取成功: ${result.teamCount} 支球队, 快照 #${result.snapshotId}`);
      return res.json({ ok: true, ...result });
    } catch (e: any) {
      console.error('[WC Odds Cron] 抓取失败:', e.message);
      return res.status(500).json({ error: e.message, stack: e.stack, timestamp: new Date().toISOString() });
    }
  });

  // 公开接口：网格K线数据（不需要登录，从COS读取）
  app.get('/api/grid-klines', async (req: any, res: any) => {
    try {
      const raw = req.query.yearMonths;
      let yearMonths: string[];
      if (Array.isArray(raw)) {
        yearMonths = raw as string[];
      } else if (typeof raw === 'string') {
        try { yearMonths = JSON.parse(raw); } catch { yearMonths = [raw]; }
      } else {
        yearMonths = ['2025_01'];
      }
      // 验证格式
      yearMonths = yearMonths.filter((m: string) => /^\d{4}_\d{2}$/.test(m)).slice(0, 12);
      if (!yearMonths.length) yearMonths = ['2025_01'];

      const fs = await import('fs');
      const pathMod = await import('path');
      const LOCAL_DIR = '/home/ubuntu/klines';
      const BUCKET = 'haoyouji-images-1396946788';
      const REGION = 'ap-shanghai';

      const parseCSVContent = (content: string): any[] => {
        const lines = content.trim().split('\n');
        const result: any[] = [];
        for (let i = 1; i < lines.length; i++) {
          const cols = lines[i].split(',');
          if (cols.length < 6) continue;
          result.push({ t: Number(cols[0]), o: parseFloat(cols[1]), h: parseFloat(cols[2]), l: parseFloat(cols[3]), c: parseFloat(cols[4]) });
        }
        return result;
      };

      // 内存缓存
      const cacheKey = [...yearMonths].sort().join(',');
      const gridKlineCache: Map<string, {klines: any[], cachedAt: number}> = (global as any).__gridKlineCache || ((global as any).__gridKlineCache = new Map());
      const cached = gridKlineCache.get(cacheKey);
      if (cached && Date.now() - cached.cachedAt < 3600000) {
        console.log(`[GridKlines] 缓存命中: ${cacheKey}`);
        return res.json({ klines: cached.klines, yearMonths });
      }

      const allArrays = await Promise.all(yearMonths.map(async (ym: string) => {
        const localPath = pathMod.join(LOCAL_DIR, `eth_1m_${ym}.csv`);
        if (fs.existsSync(localPath)) {
          // 优先读本地文件（毫秒级）
          console.log(`[GridKlines] 读本地文件: ${localPath}`);
          const content = fs.readFileSync(localPath, 'utf8');
          return parseCSVContent(content);
        } else {
          // 本地没有则从COS下载
          console.log(`[GridKlines] 本地无文件，从COS下载: ${ym}`);
          const COS = (await import('cos-nodejs-sdk-v5')).default;
          const https = await import('https');
          const cos = new COS({ SecretId: process.env.COS_SECRET_ID || '', SecretKey: process.env.COS_SECRET_KEY || '' });
          return new Promise<any[]>((resolve, reject) => {
            cos.getObjectUrl({ Bucket: BUCKET, Region: REGION, Key: `klines/eth_1m_${ym}.csv`, Sign: true, Expires: 300 }, (err: any, data: any) => {
              if (err) { reject(err); return; }
              https.get(data.Url, (httpRes: any) => {
                const chunks: Buffer[] = [];
                httpRes.on('data', (c: Buffer) => chunks.push(c));
                httpRes.on('end', () => { resolve(parseCSVContent(Buffer.concat(chunks).toString('utf8'))); });
                httpRes.on('error', reject);
              }).on('error', reject);
            });
          });
        }
      }));

      const klines = allArrays.flat();
      gridKlineCache.set(cacheKey, { klines, cachedAt: Date.now() });
      console.log(`[GridKlines] 公开接口返回 ${klines.length} 根K线, 月份: ${yearMonths.join(',')}`);
      return res.json({ klines, yearMonths });
    } catch (e: any) {
      console.error('[GridKlines] 公开接口错误:', e.message);
      return res.status(500).json({ error: e.message });
    }
  });

  // 37号股票标签的模式列必须先完成迁移，避免分类读取先于默认值列创建。
  await ensureLedgerStockPortfolioTables();
  // 全局账本活动：活动表与奖励流水表在启动时预热，避免首次记账时才建表。
  try {
    const { ensureLedgerRewardCampaignTables } = await import("../ledger-reward-campaigns");
    await ensureLedgerRewardCampaignTables();
  } catch (error) {
    console.error("[账本活动] 初始化失败，活动功能暂不可用:", error instanceof Error ? error.message : error);
  }
  // 账本饭店菜单：105号试点账本启动时自动开通并播种默认分类。
  try {
    const { ensureLedgerMenuTables } = await import("../ledger-menu");
    await ensureLedgerMenuTables();
  } catch (error) {
    console.error("[账本菜单] 初始化失败，菜单功能暂不可用:", error instanceof Error ? error.message : error);
  }
  // 共享账本库存：启动时确保物品与入库流水表存在。
  try {
    const { ensureLedgerInventoryTables } = await import("../ledger-inventory");
    await ensureLedgerInventoryTables();
  } catch (error) {
    console.error("[账本库存] 初始化失败，库存功能暂不可用:", error instanceof Error ? error.message : error);
  }
  // 紫鼎商业联盟使用项目独立表；在热预览和生产启动时均确保结构可用。
  await ensureZidingCommerceTables();
  // 旺咔商品主档是米伴、旺咔与代理店的唯一名称/售价来源；启动时完成建表与静态商品播种。
  try {
    const [{ ensureWangkaProductSchema }, { getDbConnection }] = await Promise.all([
      import("../wangka-products"),
      import("../db"),
    ]);
    const wangkaDb = await getDbConnection();
    if (wangkaDb) {
      try { await ensureWangkaProductSchema(wangkaDb as any); }
      finally { await wangkaDb.end(); }
    }
  } catch (error) {
    console.error("[旺咔商品主档] 初始化失败，米伴目录将回退静态模板:", error instanceof Error ? error.message : error);
  }
  // 奢贝美容院（设备版）商品迁入统一商品主档，并与米伴、旺咔共用同一套库存与订单。
  try {
    const [{ ensureBeautyCommerceCatalog }, { getDbConnection: beautyDbConn }] = await Promise.all([
      import("../beauty-commerce-products"),
      import("../db"),
    ]);
    const beautyDb = await beautyDbConn();
    if (beautyDb) {
      try { await ensureBeautyCommerceCatalog(beautyDb as any); }
      finally { await beautyDb.end(); }
    }
  } catch (error) {
    console.error("[奢贝商品主档] 初始化失败，设备版商城将回退前端兜底数据:", error instanceof Error ? error.message : error);
  }

  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );
  // DApp 页面由服务端注入管理员标记；普通访客只拿到只读查询页。
  registerDappWalletBook(app);
  registerDappWatchAddress(app);
  registerDappWalletBindings(app);
  registerDappWalletConnections(app);
  registerDappTokenPrices(app);
  registerDappRecharge(app);
  registerDappAccess(app);
  // development mode uses Vite, production mode uses static files
  if (process.env.NODE_ENV === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  const preferredPort = parseInt(process.env.PORT || "3000");
  const port = await findAvailablePort(preferredPort);

  if (port !== preferredPort) {
    console.log(`Port ${preferredPort} is busy, using port ${port} instead`);
  }

  const d08Startup = await inspectD08StartupReadiness();
  console.log("[Miban D08] readonly startup readiness", d08Startup);
  server.listen(port, async () => {
    console.log(`Server running on http://localhost:${port}/`);
    const isReadOnlyPreview = process.env.PREVIEW_READONLY === 'true'
      || process.env.FAST_PREVIEW === 'true'
      || process.env.DEV_BYPASS_AUTH === 'true';
    if (isFastPreview || isReadOnlyPreview) {
      // 只读预览不启动任何后台写任务；保留行情缓存仅供页面实时估值。
      startPriceScanner();
      console.log('[ReadOnlyPreview] 后台写任务已禁用；统一行情扫描仅保留用于实时估值');
      return;
    }
    // D43: importing appRouter is inert; existing root jobs belong to this explicit app lifecycle.
    startD43RootBackgroundTasks();
    server.once('close', stopD43RootBackgroundTasks);

    // 部署成功后发送短信通知（已关闭）
    // const adminPhone = process.env.ADMIN_PHONE || "13127919173";
    // if (adminPhone) {
    //   smsService.sendCustomMessage(adminPhone, process.env.TENCENT_SMS_TEMPLATE_ID || "2623560", []).then(() => {
    //     console.log("[SMS] 部署通知短信已发送至", adminPhone);
    //   }).catch((err: any) => {
    //     console.warn("[SMS] 部署通知短信发送失败:", err.message);
    //   });
    // }
    
    // 启动区块链扫描器（收款地址从数据库读取，无需环境变量）
    startScanner();

    // 启动无损合约收益权档位扫描器（每4小时扫描一次）
    startTierScanner();

    // 启动实时价格扫描器（每60秒刷新 BTC/ETH/SOL 现货价格）
    startPriceScanner();

    // ETH 时间认领：每日 00:00 UTC 多源中位价结算（52 号账本）
    import('../eth-claim').then(({ startEthClaimSettlementScheduler }) => startEthClaimSettlementScheduler())
      .catch((error: any) => console.error('[EthClaim] 结算调度器启动失败:', error?.message || error));

    // 必须紧跟行情扫描启动：不能等待商城等无关生命周期任务完成，
    // 否则其网络或数据库延迟会让已存在的 T+0 挂单错过整段行情。
    startLedger52T0PendingOrderScanner();

    // 公开持股披露每日检查：只更新独立行情展示缓存，不操作任何钱包或订单。
    startHoldingSourceRefresh();

    // 紫鼎商城：每 10 分钟释放超时未传凭证订单的预占库存，并自动确认到期已发货订单。
    const runZidingLifecycle = async () => {
      try {
        const result = await runZidingOrderLifecycleSweep();
        if (result.cancelled || result.completed) {
          console.log(`[ZidingLifecycle] 已取消 ${result.cancelled} 笔超时订单，已完成 ${result.completed} 笔已发货订单`);
        }
      } catch (error: any) {
        console.error("[ZidingLifecycle] 扫描失败:", error?.message || error);
      }
    };
    await runZidingLifecycle();
    setInterval(runZidingLifecycle, 10 * 60 * 1000);

    // T+0 ETH期权在到期日北京时间16:00后，仅以Deribit官方交割记录自动结算并归档。
    startLedger52T0ExpiredOptionScanner();

    // T+0 周结算按北京时间周一 00:05 冻结上一完整周；只追加不可变周报，绝不改写订单或流水。
    startLedger52T0WeeklySettlementScheduler();

    // 52号手工股票、37号股票标签与其股票保证金在开盘时段每5分钟更新；15:05统一固化盘尾价。
    startManualStockCloseScheduler();

    // 启动资金方订单收益权扫描器（每4小时扫描一次，对齐北京时间整点）
    startFunderScanner();

    // 启动能源价格扫描器（每5分钟从 Yahoo Finance 更新石油/天然气价格）
    startEnergyPriceScanner();

    // 启动担保缺口预警自适应扫描器（每分钟检查到期的配置，根据保证金比例自适应调整扫描频率）
    setInterval(async () => {
      try {
        const { runCollateralGapScan } = await import('../wecom-admin-router');
        const result = await runCollateralGapScan(true);
        if (result.scanned > 0) {
          console.log(`[CollateralScan] 定时扫描完成：扫描 ${result.scanned} 条配置，发送 ${result.results.filter((r: any) => r.sent).length} 条预警`);
        }
      } catch (e: any) {
        console.error('[CollateralScan] 定时扫描失败:', e.message);
      }
    }, 60 * 1000); // 每分钟检查一次
    console.log('[CollateralScan] 自适应扫描调度器已启动（每分钟检查，自适应频率：≥23%=1h, 21-23%=15min, <21%=1min）');

    // 启动谷底增筹·清单委托扫描器（每分钟检查 52 号账本新增委托单）
    setInterval(async () => {
      try {
        const { runGdEntrustScan } = await import('../wecom-admin-router');
        const result = await runGdEntrustScan();
        if (result.scanned > 0 && result.results.some((r: any) => r.sent)) {
          console.log(`[GdEntrustScan] 扫描完成：扫描 ${result.scanned} 条配置，发送 ${result.results.filter((r: any) => r.sent).length} 条通知`);
        }
      } catch (e: any) {
        console.error('[GdEntrustScan] 定时扫描失败:', e.message);
      }
    }, 60 * 1000); // 每分钟检查一次
    console.log('[GdEntrustScan] 谷底增筹委托扫描调度器已启动（每分钟检查 52 号账本新增委托单）');

    // 启动 52 号账本订单企业微信提醒（5X 订单 / 米单：下单、委托、卖出），每 15 秒扫描一次待推送事件
    setInterval(async () => {
      try {
        const { runAfOrderNotifyScan } = await import('../af-order-wecom-notify');
        const result = await runAfOrderNotifyScan();
        if (result.events > 0) {
          console.log(`[AfOrderNotify] 扫描完成：待推送 ${result.events} 条，成功 ${result.sent} 条，失败 ${result.failed} 条`);
        }
      } catch (e: any) {
        console.error('[AfOrderNotify] 定时扫描失败:', e?.message);
      }
    }, 15 * 1000);
    console.log('[AfOrderNotify] 5X/米单订单企业微信提醒调度器已启动（每 15 秒检查）');

    // 米伴自动收货：当前订单行锁 + 新旧售后争议保护；保留原每小时扫描频率。
    const runMibanAutoConfirm = async () => {
      try {
        const { runMibanAutoConfirmation } = await import('../miban-order-auto-confirm');
        const result = await runMibanAutoConfirmation();
        if (result.scanned > 0) {
          console.log(`[米伴自动确认] 已确认 ${result.confirmed} 单，店铺账户结算 ${result.settled} 单，售后争议保护 ${result.protectedByDispute} 单`);
        }
      } catch (e: any) {
        console.error('[米伴自动确认] 扫描失败:', e.message);
      }
      try {
        const { runMallAutoConfirmation } = await import('../mall-auto-confirm');
        const result = await runMallAutoConfirmation();
        const total = result.wangka + result.ziding + result.yaban + result.redeem;
        if (total > 0) {
          console.log(`[商城自动确认] 旺咔 ${result.wangka} 单（店铺账户结算 ${result.settled} 单），紫鼎 ${result.ziding} 单，牙伴 ${result.yaban} 单，积分兑换 ${result.redeem} 单`);
        }
      } catch (e: any) {
        console.error('[商城自动确认] 扫描失败:', e.message);
      }
      // Same existing application-owned hourly cycle. No new timer or sandbox scheduler.
      // The outbox survives order commit; delivery means persisted inbox, never read/SMS proof.
      try {
        const { runMibanD34Cycle } = await import('../miban-architecture-d34');
        const cycle = await runMibanD34Cycle({ limit: 100 });
        if ('result' in cycle && cycle.result) {
          const result = cycle.result.core;
          console.log(`[米伴待办通知] 周期 ${cycle.runId}，扫描 ${result.scanned}，站内存储 ${result.delivered}，待重试 ${result.failed}`);
        }
      } catch (e: any) {
        console.error('[米伴待办通知] 维护失败，请在后台检查并补偿:', e.message);
      }
    };
    runMibanAutoConfirm(); // 启动时立即扫描一次
    setInterval(runMibanAutoConfirm, 60 * 60 * 1000); // 每小时扫描一次
    console.log('[米伴自动确认] 定时任务已启动（每小时扫描一次）');

    // 启动股票日线数据定时扫描器（每个交易日 BJT 15:30 自动增量写入 ts_daily）
    const { startStockDailyScanner } = await import('../stock-daily-scanner');
    startStockDailyScanner();

    // 启动港股日线数据定时扫描器（每个港股交易日 BJT 16:30 首触，无数据则每小时重试至 21:00）
    const { startHkStockDailyScanner } = await import('../hk-stock-daily-scanner');
    startHkStockDailyScanner();

    // ─── 内嵌定时备份任务（每天北京时间凌晨 2:00 精确触发）───
    const scheduleBackup = () => {
      // 计算距离下次 BJT 02:00 的毫秒数
      const now = new Date();
      const bjtNow = new Date(now.getTime() + 8 * 60 * 60 * 1000);
      const target = new Date(Date.UTC(
        bjtNow.getUTCFullYear(), bjtNow.getUTCMonth(), bjtNow.getUTCDate(),
        2 - 8, 0, 0, 0  // BJT 02:00 = UTC 18:00 前一天
      ));
      if (target.getTime() <= now.getTime()) target.setUTCDate(target.getUTCDate() + 1);
      const ms = target.getTime() - now.getTime();
      const nextStr = target.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' });
      console.log(`[定时备份] 下次触发时间: ${nextStr} (BJT 02:00)`);
      setTimeout(async () => {
        try {
          const dateKey = new Date().toISOString().slice(0, 10);
          console.log(`[定时备份] 触发每日备份任务 (BJT 02:00) - ${dateKey}`);
          const { checkAndExecuteBackups } = await import('../backup-service');
          await checkAndExecuteBackups();
          // 牙伴顾客数据定时备份
          try {
            const { checkAndExecuteYabanBackups } = await import('../yaban-backup-service');
            await checkAndExecuteYabanBackups();
          } catch (e) {
            console.error('[定时备份] 牙伴顾客备份执行失败:', e);
          }
          console.log(`[定时备份] 备份任务完成 - ${dateKey}`);
        } catch (err) {
          console.error('[定时备份] 执行失败:', err);
        } finally {
          scheduleBackup(); // 无论成败都设置下一次
        }
      }, ms);
    };
    scheduleBackup();
    console.log('[定时备份] 已注册，每天北京时间凌晨 02:00 精确触发一次');
    // ──────────────────────────────────────────────────────

    // ─── 竞猜每日结算定时任务（每天北京时间 00:01 精确触发）───
    const scheduleSettle = () => {
      const now = new Date();
      const bjtNow = new Date(now.getTime() + 8 * 60 * 60 * 1000);
      // 目标：BJT 00:01 = UTC 16:01 前一天
      const target = new Date(Date.UTC(
        bjtNow.getUTCFullYear(), bjtNow.getUTCMonth(), bjtNow.getUTCDate(),
        0 - 8, 1, 0, 0  // BJT 00:01 = UTC 16:01 前一天
      ));
      if (target.getTime() <= now.getTime()) target.setUTCDate(target.getUTCDate() + 1);
      const ms = target.getTime() - now.getTime();
      const nextStr = target.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' });
      console.log(`[竞猜结算] 下次触发时间: ${nextStr} (BJT 00:01)`);
      setTimeout(async () => {
        try {
          const dateKey = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
          console.log(`[竞猜结算] 触发每日结算任务 (BJT 00:01) - 结算日期: ${dateKey}`);
          const { settleDailyBets } = await import('../prediction-router');
          const result = await settleDailyBets();
          console.log(`[竞猜结算] 完成: 结算${result.settled}单，中奖${result.won}单，派奖${result.totalPayout.toFixed(2)}U`);
        } catch (err) {
          console.error('[竞猜结算] 执行失败:', err);
        } finally {
          scheduleSettle(); // 无论成败都设置下一次
        }
      }, ms);
    };
    scheduleSettle();
    console.log('[竞猜结算] 已注册，每天北京时间 00:01 精确触发一次');
    // ──────────────────────────────────────────────────────

    // ─── 数字币（BTC/ETH）：每日 UTC 00:10 自动拉取最新日线数据 ─────────────────
    const CRYPTO_SYMBOLS = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT'];

    const scheduleCryptoSync = async () => {
      const now = new Date();
      const { syncLatestFromBinance } = await import('../db-crypto');

      // 每天 UTC 00:10 触发（Binance 日线 UTC 00:00 收盘）
      const target = new Date(Date.UTC(
        now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(),
        0, 10, 0, 0
      ));
      if (target.getTime() <= now.getTime()) target.setUTCDate(target.getUTCDate() + 1);
      const ms = target.getTime() - now.getTime();
      const nextStr = target.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' });
      console.log(`[数字币同步] 下次触发时间: ${nextStr}`);

      setTimeout(async () => {
        try {
          for (const sym of CRYPTO_SYMBOLS) {
            try {
              const r = await syncLatestFromBinance(sym);
              console.log(`[数字币同步] ${sym} 新增 ${r.added} 条，最新日期 ${r.latestDate}`);
            } catch (e: any) {
              console.error(`[数字币同步] ${sym} 拉取失败:`, e.message);
            }
          }
        } finally {
          scheduleCryptoSync();
        }
      }, ms);
    };
    scheduleCryptoSync();
    console.log('[数字币同步] 已注册，每天 UTC 00:10 自动拉取 BTC/ETH 日线数据');

    // 启动时立即补齐所有缺失数据（数字币 + 美股）
    setTimeout(async () => {
      const { syncLatestFromBinance, syncStocksFromTushare } = await import('../db-crypto');
      console.log('[启动补齐] 开始补齐所有标的缺失数据...');
      // 数字币：从 Binance 拉取
      for (const sym of CRYPTO_SYMBOLS) {
        try {
          const r = await syncLatestFromBinance(sym);
          console.log(`[启动补齐] ${sym} 新增 ${r.added} 条，最新日期 ${r.latestDate}`);
        } catch (e: any) {
          console.error(`[启动补齐] ${sym} 失败:`, e.message);
        }
      }
      // 美股：用 Tushare us_daily 按日期批量拉取（一次调用拿所有股票当天数据）
      try {
        const r = await syncStocksFromTushare();
        console.log(`[启动补齐] 美股七姐妹 共新增 ${r.added} 条，处理日期: ${r.dates.join(', ')}`);
      } catch (e: any) {
        console.error('[启动补齐] 美股 Tushare 失败:', e.message);
      }
      console.log('[启动补齐] 全部完成');
    }, 5000); // 服务器启动5秒后执行，避免启动期间资源竞争
    // ──────────────────────────────────────────────────────

    // ─── 美股七姐妹：每小时检查 + 每日数据拉取 + 结算定时任务 ────────────────────────
    // 改为每小时检查一次（而非精确到某时刻的 setTimeout），确保服务器重启后最多1小时内补齐数据
    // 美股收盘时间：夏令时 BJT 04:00，冬令时 BJT 05:00
    const US_STOCKS = ['AAPL', 'MSFT', 'GOOGL', 'AMZN', 'NVDA', 'TSLA', 'META'];

    const runUSStockSync = async () => {
      const { isUSDST, syncStocksFromTushare, isUSTradingDay } = await import('../db-crypto');
      const now = new Date();
      const bjtNow = new Date(now.getTime() + 8 * 60 * 60 * 1000);
      const bjtHour = bjtNow.getUTCHours();
      const dst = isUSDST(now);
      // 美股收盘后（夏令时 BJT 04:00+，冬令时 BJT 05:00+）才拉取
      const closeHourBJT = dst ? 4 : 5;
      if (bjtHour < closeHourBJT) {
        console.log(`[美股同步] 当前 BJT ${bjtHour}:xx，美股尚未收盘（收盘时间 BJT ${closeHourBJT}:00），跳过`);
        return;
      }

      // 结算日期：BJT 今天的前一天（美东昨天）
      const yesterday = new Date(bjtNow);
      yesterday.setUTCDate(yesterday.getUTCDate() - 1);
      const targetDate = yesterday.toISOString().slice(0, 10);

      if (!isUSTradingDay(targetDate)) {
        console.log(`[美股同步] ${targetDate} 为非交易日，跳过`);
        return;
      }

      // 用 Tushare us_daily 按日期批量拉取（一次调用拿所有7只股票当天数据）
      let anyAdded = false;
      try {
        const r = await syncStocksFromTushare();
        if (r.added > 0) {
          console.log(`[美股同步] 七姐妹 共新增 ${r.added} 条，处理日期: ${r.dates.join(', ')}`);
          anyAdded = true;
        }
      } catch (e: any) {
        console.error('[美股同步] Tushare 拉取失败:', e.message);
      }

      // 有新数据时才触发结算
      if (anyAdded) {
        try {
          const { settleDailyBets } = await import('../prediction-router');
          const result = await settleDailyBets(targetDate);
          console.log(`[美股结算] ${targetDate} 完成: 结算${result.settled}单，中奖${result.won}单，派奖${result.totalPayout.toFixed(2)}U`);
        } catch (err) {
          console.error('[美股结算] 执行失败:', err);
        }
      }
    };

    // 每小时执行一次检查
    setInterval(runUSStockSync, 60 * 60 * 1000);
    // 启动时也立即执行一次（5秒后，避免与启动补齐冲突）
    setTimeout(runUSStockSync, 8000);
    console.log('[美股同步] 已注册，每小时检查一次，美股收盘后自动拉取数据并结算');
    // ──────────────────────────────────────────────────────
    // ─── 数字币小时K线：每天 UTC 00:10 与日线同步（一次性补齐24小时数据）─────────
    // ─── 资金费率：每小时同步（8小时结算一次，需要及时更新）────────────────────────
    const HOURLY_CRYPTO_SYMBOLS = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT'];

    // 小时K线同步函数（一次性补齐所有缺失数据，循环直到无更多数据）
    const syncHourlyKlines = async () => {
      const { syncHourlyFromBinance } = await import('../db-crypto');
      for (const sym of HOURLY_CRYPTO_SYMBOLS) {
        try {
          let hasMore = true;
          let totalAdded = 0;
          let iterations = 0;
          while (hasMore && iterations < 50) {
            const r = await syncHourlyFromBinance(sym);
            totalAdded += r.added;
            hasMore = r.hasMore;
            iterations++;
          }
          if (totalAdded > 0) console.log(`[小时线同步] ${sym} 新增 ${totalAdded} 条`);
          else console.log(`[小时线同步] ${sym} 已是最新，无需更新`);
        } catch (e: any) {
          console.error(`[小时线同步] ${sym} 失败:`, e.message);
        }
      }
    };

    // 资金费率同步函数（每小时执行）
    const syncFunding = async () => {
      const { syncFundingRatesFromBinance } = await import('../db-crypto');
      for (const sym of HOURLY_CRYPTO_SYMBOLS) {
        try {
          let hasMore = true;
          let totalAdded = 0;
          let iterations = 0;
          while (hasMore && iterations < 20) {
            const r = await syncFundingRatesFromBinance(sym);
            totalAdded += r.added;
            hasMore = r.hasMore;
            iterations++;
          }
          if (totalAdded > 0) console.log(`[资金费率同步] ${sym} 新增 ${totalAdded} 条`);
        } catch (e: any) {
          console.error(`[资金费率同步] ${sym} 失败:`, e.message);
        }
      }
    };

    // 小时K线：每天 UTC 00:10 触发（与日线同步时间一致，一次性补齐前一天24小时数据）
    const scheduleHourlyKlineSync = () => {
      const now = new Date();
      const target = new Date(Date.UTC(
        now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(),
        0, 10, 0, 0
      ));
      if (target.getTime() <= now.getTime()) target.setUTCDate(target.getUTCDate() + 1);
      const ms = target.getTime() - now.getTime();
      const nextStr = target.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' });
      console.log(`[小时线同步] 下次触发时间: ${nextStr}`);
      setTimeout(async () => {
        await syncHourlyKlines();
        scheduleHourlyKlineSync(); // 递归调度下一天
      }, ms);
    };
    scheduleHourlyKlineSync();

    // 资金费率：每小时同步一次（8小时结算，需及时更新）
    setInterval(syncFunding, 60 * 60 * 1000);

    // 启动时立即补齐小时K线和资金费率（延迟 12 秒，避免与其他启动任务冲突）
    setTimeout(async () => {
      await syncHourlyKlines();
      await syncFunding();
    }, 12000);
    console.log('[小时线同步] 已注册，每天 UTC 00:10 与日线同步（一次性补齐24小时数据）');
    console.log('[资金费率同步] 已注册，每小时自动增量同步 BTC/ETH/SOL');
    // ──────────────────────────────────────────────────────
    // ─── Yahoo Finance 品种（WTI/BRENT/CNY/CNH/DXY）：每天 UTC 02:00 同步 ────────
    const YAHOO_SYMBOLS = ['WTI', 'BRENT', 'CNY', 'CNH', 'DXY'];
    const scheduleYahooSync = () => {
      const now = new Date();
      // 每天 UTC 02:00 触发（各市场收盘后）
      const target = new Date(Date.UTC(
        now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(),
        2, 0, 0, 0
      ));
      if (target.getTime() <= now.getTime()) target.setUTCDate(target.getUTCDate() + 1);
      const ms = target.getTime() - now.getTime();
      const nextStr = target.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' });
      console.log(`[Yahoo同步] 下次触发时间: ${nextStr}`);
      setTimeout(async () => {
        try {
          const { syncYahooFinance } = await import('../db-crypto');
          for (const sym of YAHOO_SYMBOLS) {
            try {
              const r = await syncYahooFinance(sym);
              console.log(`[Yahoo同步] ${sym} 新增 ${r.added} 条，最新日期 ${r.latestDate}`);
            } catch (e: any) {
              console.error(`[Yahoo同步] ${sym} 失败:`, e.message);
            }
          }
        } finally {
          scheduleYahooSync();
        }
      }, ms);
    };
    scheduleYahooSync();
    // 启动时立即补齐（延迟 20 秒）
    setTimeout(async () => {
      const { syncYahooFinance } = await import('../db-crypto');
      console.log('[Yahoo启动补齐] 开始补齐 WTI/BRENT/CNY/CNH/DXY...');
      for (const sym of YAHOO_SYMBOLS) {
        try {
          const r = await syncYahooFinance(sym);
          console.log(`[Yahoo启动补齐] ${sym} 新增 ${r.added} 条，最新日期 ${r.latestDate}`);
        } catch (e: any) {
          console.error(`[Yahoo启动补齐] ${sym} 失败:`, e.message);
        }
      }
      console.log('[Yahoo启动补齐] 完成');
    }, 20000);
    console.log('[Yahoo同步] 已注册，每天 UTC 02:00 自动同步 WTI/BRENT/CNY/CNH/DXY');
    // ──────────────────────────────────────────────────────
    // ─── 黄金日线（gold_daily_kline）：每天 UTC 02:30 从 Yahoo Finance 同步 ────────
    const scheduleGoldSync = () => {
      const now = new Date();
      const target = new Date(Date.UTC(
        now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(),
        2, 30, 0, 0
      ));
      if (target.getTime() <= now.getTime()) target.setUTCDate(target.getUTCDate() + 1);
      const ms = target.getTime() - now.getTime();
      const nextStr = target.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' });
      console.log(`[黄金同步] 下次触发时间: ${nextStr}`);
      setTimeout(async () => {
        try {
          const { syncGoldFromYahoo } = await import('../db-crypto');
          const r = await syncGoldFromYahoo();
          console.log(`[黄金同步] 新增 ${r.added} 条，最新日期 ${r.latestDate}`);
        } catch (e: any) {
          console.error('[黄金同步] 失败:', e.message);
        } finally {
          scheduleGoldSync();
        }
      }, ms);
    };
    scheduleGoldSync();
    // 启动时立即补齐（延迟 30 秒）
    setTimeout(async () => {
      const { syncGoldFromYahoo } = await import('../db-crypto');
      console.log('[黄金启动补齐] 开始补齐黄金日线...');
      try {
        const r = await syncGoldFromYahoo();
        console.log(`[黄金启动补齐] 新增 ${r.added} 条，最新日期 ${r.latestDate}`);
      } catch (e: any) {
        console.error('[黄金启动补齐] 失败:', e.message);
      }
    }, 30000);
    console.log('[黄金同步] 已注册，每天 UTC 02:30 自动同步黄金日线到 gold_daily_kline');
    // ──────────────────────────────────────────────────────
  });
}

startServer().catch(console.error);
