export { d41CookieOptions as getD41CartCookieOptions } from "../miban-architecture-d41-security";
import type { CookieOptions, Request } from "express";
import { d07CookieOptions } from "../miban-architecture-d07-security";

export function getSessionCookieOptions(_req: Request): Pick<CookieOptions, "domain" | "httpOnly" | "path" | "sameSite" | "secure"> {
  return d07CookieOptions();
}
