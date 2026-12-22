import "../pages/amway/amway-wallet-subpage.css";
import "../pages/beauty/beauty-wallet.css";

export type WalletPageTheme = {
  bg: string;
  bgGradient: string;
  headerBg: string;
  card: string;
  cardGradient: string;
  border: string;
  divider: string;
  accent: string;
  accentLight: string;
  accentSoft: string;
  accentFaint: string;
  text: string;
  textMuted: string;
  subtle: string;
  inputBg: string;
  buttonText: string;
  primaryGradient: string;
  shadow: string;
  income: string;
  expense: string;
  overlay: string;
  topLine: string;
};

/** 全局钱包原有黑金主题，保持所有未指定版本的页面不变。 */
export const DEFAULT_WALLET_PAGE_THEME: WalletPageTheme = {
  bg: "#0d0d0d",
  bgGradient: "linear-gradient(160deg,#111111 0%,#1a1a1a 100%)",
  headerBg: "rgba(13,13,13,0.97)",
  card: "#171717",
  cardGradient: "linear-gradient(135deg,#1e1e1e,#252525)",
  border: "rgba(201,168,76,0.22)",
  divider: "rgba(255,255,255,.07)",
  accent: "#C9A84C",
  accentLight: "#F5D78E",
  accentSoft: "rgba(201,168,76,.12)",
  accentFaint: "rgba(201,168,76,.06)",
  text: "rgba(255,255,255,.9)",
  textMuted: "rgba(255,255,255,.48)",
  subtle: "rgba(255,255,255,.06)",
  inputBg: "rgba(0,0,0,.3)",
  buttonText: "#15110A",
  primaryGradient: "linear-gradient(135deg,#F5D78E 0%,#C9A84C 100%)",
  shadow: "0 4px 20px rgba(0,0,0,.4)",
  income: "#34d399",
  expense: "#f87171",
  overlay: "rgba(0,0,0,.75)",
  topLine: "linear-gradient(90deg,transparent,#C9A84C,#F5D78E,#C9A84C,transparent)",
};

/** 旺咔钱包子页面：与 Wallet.tsx 的 WANGKA_WALLET_THEME 保持同一套粉、米白、可可棕。 */
export const WANGKA_WALLET_PAGE_THEME: WalletPageTheme = {
  bg: "#FFF9F3",
  bgGradient: "linear-gradient(160deg,#FFF9F3 0%,#FBF1F5 100%)",
  headerBg: "rgba(255,249,243,0.96)",
  card: "#FFFFFF",
  cardGradient: "linear-gradient(135deg,#FFFFFF 0%,#FFFCF8 100%)",
  border: "#F0DFE6",
  divider: "#F1E3E8",
  accent: "#B83367",
  accentLight: "#8E2B57",
  accentSoft: "#FBEAF1",
  accentFaint: "rgba(184,51,103,.06)",
  text: "#653A49",
  textMuted: "#8A6472",
  subtle: "#FBF1F5",
  inputBg: "#FFF9F3",
  buttonText: "#FFFFFF",
  primaryGradient: "linear-gradient(135deg,#C94A7A 0%,#B83367 55%,#8E2B57 100%)",
  shadow: "0 4px 24px rgba(142,43,87,.08)",
  income: "#2E9E6B",
  expense: "#D64545",
  overlay: "rgba(101,58,73,.38)",
  topLine: "linear-gradient(90deg,transparent,#C94A7A,#B83367,#8E2B57,transparent)",
};

export function isWangkaWalletSearch(search: string): boolean {
  return new URLSearchParams(search).get("from") === "wangka";
}

/** 链上安利钱包子页面：深蓝、米白与暖金，和 Wallet.tsx 的 AMWAY_WALLET_THEME 保持一致。 */
export const AMWAY_WALLET_PAGE_THEME: WalletPageTheme = {
  bg: "#F8F5EF",
  bgGradient: "linear-gradient(160deg,#F8F5EF 0%,#EDF5FB 100%)",
  headerBg: "rgba(248,245,239,0.96)",
  card: "#FFFDFA",
  cardGradient: "linear-gradient(135deg,#FFFDFA 0%,#FBFCFE 100%)",
  border: "#DBE5EE",
  divider: "#E1E7ED",
  accent: "#14355C",
  accentLight: "#14355C",
  accentSoft: "#EDF5FB",
  accentFaint: "rgba(20,53,92,.06)",
  text: "#1B2A3B",
  textMuted: "#69798B",
  subtle: "#F3F7FB",
  inputBg: "#FBFCFE",
  buttonText: "#FFFFFF",
  primaryGradient: "linear-gradient(135deg,#35699F 0%,#14355C 60%,#0E2948 100%)",
  shadow: "0 4px 24px rgba(20,53,92,.08)",
  income: "#2E9E6B",
  expense: "#C94A4A",
  overlay: "rgba(14,41,72,.42)",
  topLine: "linear-gradient(90deg,transparent,#35699F,#B28B53,#14355C,transparent)",
};

export function isAmwayWalletSearch(search: string): boolean {
  return new URLSearchParams(search).get("from") === "amway";
}

/** 奢贝美容院钱包子页面：暖白底、近黑文字、酒红主色，与设备版商城 BEAUTY_UI 一致。 */
export const BEAUTY_WALLET_PAGE_THEME: WalletPageTheme = {
  bg: "#F7F5F2",
  bgGradient: "linear-gradient(160deg,#F7F5F2 0%,#F3EFEA 100%)",
  headerBg: "rgba(247,245,242,0.96)",
  card: "#FFFFFF",
  cardGradient: "linear-gradient(135deg,#FFFFFF 0%,#FBF9F7 100%)",
  border: "#E8E3DC",
  divider: "#E8E3DC",
  accent: "#8A1C3B",
  accentLight: "#5E1129",
  accentSoft: "#F6E9ED",
  accentFaint: "rgba(138,28,59,.05)",
  text: "#17130F",
  textMuted: "#6F675F",
  subtle: "#F1EEE9",
  inputBg: "#FBF9F7",
  buttonText: "#FFFFFF",
  primaryGradient: "linear-gradient(135deg,#A2264A 0%,#8A1C3B 55%,#5E1129 100%)",
  shadow: "0 4px 24px rgba(23,19,15,.06)",
  income: "#2E8A5F",
  expense: "#B4373A",
  overlay: "rgba(23,19,15,.4)",
  topLine: "linear-gradient(90deg,transparent,#A2264A,#A2804C,#8A1C3B,transparent)",
};

export function isBeautyWalletSearch(search: string): boolean {
  return new URLSearchParams(search).get("from") === "beauty";
}

/** 子页面统一使用的主题选择；米伴保持现有黑金明细页，接入旺咔、安利与奢贝。 */
export function walletPageThemeForSearch(search: string): WalletPageTheme {
  if (isAmwayWalletSearch(search)) return AMWAY_WALLET_PAGE_THEME;
  if (isBeautyWalletSearch(search)) return BEAUTY_WALLET_PAGE_THEME;
  return isWangkaWalletSearch(search) ? WANGKA_WALLET_PAGE_THEME : DEFAULT_WALLET_PAGE_THEME;
}

export function walletQueryString(params: {
  from?: "wangka" | "miban" | "amway" | "beauty" | null;
  account?: string | null;
  fromLedger?: string | null;
  viewAs?: string | null;
}): string {
  const search = new URLSearchParams();
  if (params.from) search.set("from", params.from);
  if (params.account) search.set("account", params.account);
  if (params.fromLedger) search.set("fromLedger", params.fromLedger);
  if (params.viewAs) search.set("viewAs", params.viewAs);
  const value = search.toString();
  return value ? `?${value}` : "";
}
