// Deployment supplies secrets explicitly; no hard-coded fallback or credential logging.
export const ENV = {
  cookieSecret: process.env.JWT_SECRET ?? "",
  // 主数据库仅使用部署显式配置
  mainDatabaseUrl: process.env.NETWORK_FAIL_CLOSED === "1" ? "" : (process.env.ORIGINAL_DATABASE_URL ?? ""),
  // 开发数据库（临时库）- 仅开发环境的账本使用
  devDatabaseUrl: process.env.NETWORK_FAIL_CLOSED === "1" ? "" : (process.env.DATABASE_URL ?? ""),
  // 兼容旧代码
  databaseUrl: process.env.NETWORK_FAIL_CLOSED === "1" ? "" : (process.env.DATABASE_URL ?? ""),
  ownerOpenId: process.env.OWNER_OPEN_ID ?? "",
  isProduction: process.env.NODE_ENV === "production",
  forgeApiUrl: process.env.BUILT_IN_FORGE_API_URL ?? "",
  forgeApiKey: process.env.BUILT_IN_FORGE_API_KEY ?? "",
  deepseekApiKey: process.env.DEEPSEEK_API_KEY ?? "",
  qichachaAppKey: process.env.QICHACHA_APP_KEY ?? "",
  qichachaSecretKey: process.env.QICHACHA_SECRET_KEY ?? "",
  smsSecretId: process.env.SMS_SECRET_ID ?? "",
  smsSecretKey: process.env.SMS_SECRET_KEY ?? "",
  smsAppId: process.env.SMS_APP_ID ?? "1401098628",
  // 向量服务凭据必须由部署显式提供
  hunyuanApiKey: process.env.HUNYUAN_API_KEY ?? "",
  hunyuanApiBase: process.env.HUNYUAN_API_BASE ?? "https://api.hunyuan.cloud.tencent.com/v1",
};

