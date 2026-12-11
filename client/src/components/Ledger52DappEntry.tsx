import { useState } from "react";
import { ExternalLink, Globe2, Settings } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const STORAGE_KEY = "ledger52.dappUrl";
const DEFAULT_DAPP_PATH = "/dapp";

function defaultDappUrl() {
  if (typeof window === "undefined") return DEFAULT_DAPP_PATH;
  return new URL(DEFAULT_DAPP_PATH, window.location.origin).toString();
}

function readStoredUrl() {
  if (typeof window === "undefined") return DEFAULT_DAPP_PATH;
  try {
    return normalizeUrl(localStorage.getItem(STORAGE_KEY)?.trim() || "") || defaultDappUrl();
  } catch {
    return defaultDappUrl();
  }
}

function normalizeUrl(value: string) {
  const raw = value.trim();
  if (!raw) return "";
  const candidate = /^https?:\/\//i.test(raw)
    ? raw
    : raw.startsWith("/")
      ? new URL(raw, window.location.origin).toString()
      : `https://${raw}`;
  try {
    const parsed = new URL(candidate);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.toString() : "";
  } catch {
    return "";
  }
}

function hostLabel(value: string) {
  try {
    return new URL(value).host;
  } catch {
    return "";
  }
}

/**
 * 52号账本首页的 DApp 入口。默认使用站内 /dapp，地址只保存在当前浏览器；
 * 不把私钥、助记词或签名放入本组件。
 */
export function Ledger52DappEntry() {
  const [dappUrl, setDappUrl] = useState(readStoredUrl);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [urlInput, setUrlInput] = useState("");

  const openDapp = () => {
    if (!dappUrl) {
      setUrlInput("");
      setDialogOpen(true);
      return;
    }
    window.open(dappUrl, "_blank", "noopener,noreferrer");
  };

  const openSettings = () => {
    setUrlInput(dappUrl);
    setDialogOpen(true);
  };

  const saveAndOpen = () => {
    const nextUrl = normalizeUrl(urlInput);
    if (!nextUrl) {
      toast.error("请输入有效的 DApp 地址");
      return;
    }
    try {
      localStorage.setItem(STORAGE_KEY, nextUrl);
    } catch {
      toast.error("浏览器无法保存该地址");
      return;
    }
    setDappUrl(nextUrl);
    setDialogOpen(false);
    toast.success("DApp 入口已更新");
    window.open(nextUrl, "_blank", "noopener,noreferrer");
  };

  return (
    <div>
      <button
        type="button"
        onClick={openDapp}
        className="w-full rounded-2xl p-4 flex items-center gap-4 shadow-sm active:opacity-90 text-left"
        style={{
          background: "linear-gradient(135deg, #0B3A46 0%, #115E6E 55%, #1B4F72 100%)",
          border: "1px solid #3D8794",
          boxShadow: "0 2px 12px rgba(16,94,110,0.22)",
        }}
      >
        <div
          className="w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0"
          style={{ background: "rgba(255,255,255,0.12)", border: "1.5px solid rgba(255,255,255,0.25)" }}
        >
          <Globe2 className="w-6 h-6 text-white" />
        </div>
        <div className="text-left flex-1 min-w-0">
          <div className="font-semibold text-base text-white">BEP-20 部署入口</div>
          <div className="text-xs mt-0.5 truncate" style={{ color: "rgba(255,255,255,0.68)" }}>
            {dappUrl ? `${hostLabel(dappUrl)} · 管理员工具，连接钱包部署合约` : "配置地址后即可进入部署页"}
          </div>
        </div>
        <div
          className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0"
          style={{ backgroundColor: "rgba(255,255,255,0.15)", border: "1px solid rgba(255,255,255,0.3)" }}
        >
          <ExternalLink className="w-4 h-4 text-white" />
        </div>
      </button>

      <div className="flex justify-end pr-1">
        <button
          type="button"
          onClick={openSettings}
          className="mt-1 inline-flex items-center gap-1 text-[11px] text-gray-400 active:text-gray-600"
        >
          <Settings className="w-3 h-3" />
          {dappUrl ? "更换 DApp 地址" : "设置 DApp 地址"}
        </button>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-[420px] rounded-2xl">
          <DialogHeader>
            <DialogTitle>BEP-20 部署入口设置</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-xs leading-5 text-gray-500">
              输入 BEP-20 部署页地址。保存后，52 号账本首页的管理员入口会直接打开它。
            </p>
            <Input
              value={urlInput}
              onChange={(event) => setUrlInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") saveAndOpen();
              }}
              placeholder="https://your-dapp.com"
              autoFocus
            />
            <p className="text-[11px] leading-5 text-gray-400">
              默认使用站内路径 /dapp，也可以填写完整地址。此设置只保存在当前浏览器。
            </p>
            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                取消
              </Button>
              <Button type="button" onClick={saveAndOpen}>
                保存并打开
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
