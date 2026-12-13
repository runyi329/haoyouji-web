import { useState, useEffect, useCallback } from "react";
import { useLocation, useSearch } from "wouter";
import { ArrowLeft, Copy, Check, Clock, AlertCircle, CheckCircle2, History, ChevronDown, ChevronUp, FileImage, Link2, Wallet, X } from "lucide-react";
import { trpc } from "../lib/trpc";
import { autoCompressImage } from "../utils/imageUtils";
import QRCode from "qrcode";
import { isWalletFlowCurrency } from "@shared/wallet-flow-currency";
import { WANGKA_WALLET_PAGE_THEME, walletPageThemeForSearch } from "../lib/walletPageTheme";

const RECHARGE_NETWORKS = [
  { code: "TRC20", label: "TRC20", enabled: true },
  { code: "APTOS", label: "Aptos", enabled: true },
  { code: "SOLANA", label: "Solana", enabled: true },
  { code: "BEP20", label: "BEP20", enabled: true },
  { code: "ERC20", label: "ERC20", enabled: true },
] as const;

type RechargeNetwork = (typeof RECHARGE_NETWORKS)[number]["code"];
const MIN_RECHARGE_AMOUNT = 500;

interface DappWalletConnection {
  connected?: boolean;
  address?: string;
  chainId?: number;
  connectedAt?: string | null;
}

function formatRechargeAmount(value: unknown): string {
  const raw = String(value ?? "").trim();
  if (!/^[+-]?\d+(?:\.\d+)?$/.test(raw)) return raw || "0";
  const [integer, fraction = ""] = raw.split(".");
  const trimmedFraction = fraction.replace(/0+$/, "");
  return trimmedFraction ? `${integer}.${trimmedFraction}` : integer;
}

interface RechargeProps {
  hideHeader?: boolean;
  hideBalance?: boolean;
  theme?: "yaban" | "wangka";
  onClose?: () => void;
  onOperationSubmitted?: (operation: { amount: number; currency: "USDT"; referenceNo: string }) => void;
  ledgerId?: number;
}

export default function Recharge({ hideHeader = false, hideBalance = false, theme, onClose, onOperationSubmitted, ledgerId }: RechargeProps = {}) {
  const isYaban = theme === "yaban";
  const [, setLocation] = useLocation();
  const search = useSearch();
  const searchParams = new URLSearchParams(search);
  const isWangka = theme === "wangka" || (!theme && walletPageThemeForSearch(search) === WANGKA_WALLET_PAGE_THEME);
  const wc = isWangka ? {
    pageBg: WANGKA_WALLET_PAGE_THEME.bgGradient,
    headerBg: WANGKA_WALLET_PAGE_THEME.bg,
    headerLine: `linear-gradient(90deg,transparent,${WANGKA_WALLET_PAGE_THEME.accent},${WANGKA_WALLET_PAGE_THEME.accentLight},${WANGKA_WALLET_PAGE_THEME.accent},transparent)`,
    accent: WANGKA_WALLET_PAGE_THEME.accent,
    cardBg: WANGKA_WALLET_PAGE_THEME.card,
    border: WANGKA_WALLET_PAGE_THEME.border,
    softBg: WANGKA_WALLET_PAGE_THEME.accentSoft,
    softBorder: WANGKA_WALLET_PAGE_THEME.border,
    inputBg: WANGKA_WALLET_PAGE_THEME.subtle,
    text: WANGKA_WALLET_PAGE_THEME.text,
    muted: WANGKA_WALLET_PAGE_THEME.textMuted,
    subtle: WANGKA_WALLET_PAGE_THEME.subtle,
    primaryGradient: WANGKA_WALLET_PAGE_THEME.primaryGradient,
    buttonText: "#FFFFFF",
    divider: WANGKA_WALLET_PAGE_THEME.divider,
    cardShadow: "0 4px 20px rgba(184,51,103,0.08)",
  } : {
    pageBg: "linear-gradient(160deg,#111111 0%,#1a1a1a 100%)",
    headerBg: "#111111",
    headerLine: "linear-gradient(90deg,transparent,#CBA471,#e8c98a,#CBA471,transparent)",
    accent: "#CBA471",
    cardBg: "linear-gradient(135deg,#1e1e1e,#252525)",
    border: "#2a2a2a",
    softBg: "rgba(203,164,113,0.06)",
    softBorder: "rgba(203,164,113,0.22)",
    inputBg: "rgba(0,0,0,0.3)",
    text: "#ffffff",
    muted: "#888888",
    subtle: "rgba(255,255,255,0.05)",
    primaryGradient: "linear-gradient(135deg,#CBA471,#e8c98a,#CBA471)",
    buttonText: "#000000",
    divider: "#2a2a2a",
    cardShadow: "0 4px 20px rgba(0,0,0,0.4)",
  };
  const fromLedger = searchParams.get('from') === 'ledger';
  const fromLedgerId = searchParams.get('ledgerId');
  const effectiveLedgerId = ledgerId ?? (fromLedgerId ? Number(fromLedgerId) : undefined);
  const viewAsUserId = searchParams.get('viewAs');
  const returnTo = searchParams.get('returnTo');
  const rechargeHistoryPath = fromLedgerId
    ? `/recharge/history?ledgerId=${fromLedgerId}${viewAsUserId ? `&viewAs=${viewAsUserId}` : ''}`
    : '/recharge/history';
  // 仅普通用户充值记录允许恢复待支付订单；订单详情仍在服务端按本人归属校验。
  const resumeOrderNo = !isYaban && !fromLedgerId ? searchParams.get('orderNo') : null;
  const handleBack = () => {
    if (onClose) { onClose(); return; }
    if (returnTo) {
      setLocation(decodeURIComponent(returnTo));
    } else if (resumeOrderNo) {
      setLocation(rechargeHistoryPath);
    } else if (fromLedger && fromLedgerId) {
      setLocation(`/ledger/${fromLedgerId}${viewAsUserId ? `?viewAs=${viewAsUserId}` : ''}`);
    } else if (isWangka) {
      setLocation("/p/proj_cg22u3/wallet?from=wangka");
    } else {
      window.history.back();
    }
  };
  // 充值记录入口：牙伴下走 onClose 回钱包再让用户从明细查看；否则原逻辑
  const goHistory = () => {
    if (isYaban && onClose) { onClose(); return; }
    if (isWangka) {
      if (onClose) { onClose(); return; }
      setLocation("/p/proj_cg22u3/wallet?from=wangka");
      return;
    }
    setLocation(rechargeHistoryPath);
  };
  const [amount, setAmount] = useState<string>("");
  const [network, setNetwork] = useState<RechargeNetwork>("TRC20");
  const [rechargeMethod, setRechargeMethod] = useState<"manual" | "dapp">("manual");
  const [order, setOrder] = useState<any>(null);
  const [qrCode, setQrCode] = useState<string>("");
  const [copied, setCopied] = useState(false);
  const [timeLeft, setTimeLeft] = useState<number>(0);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showPaymentProof, setShowPaymentProof] = useState(false);
  const [userTxnHash, setUserTxnHash] = useState("");
  const [paymentProofImage, setPaymentProofImage] = useState("");
  const [paymentProofPreview, setPaymentProofPreview] = useState("");
  const [compressingProofImage, setCompressingProofImage] = useState(false);
  const [showLedgerHistory, setShowLedgerHistory] = useState(false);
  const [walletConnection, setWalletConnection] = useState<DappWalletConnection | null>(null);
  const [walletConnectionLoading, setWalletConnectionLoading] = useState(true);

  const directRechargeNetworkSupported = network === "BEP20" || network === "ERC20";
  const directRechargeLedgerSupported = !effectiveLedgerId || effectiveLedgerId === 52;
  const directRechargeSupported = directRechargeNetworkSupported && directRechargeLedgerSupported;
  const directRechargeParams = new URLSearchParams({ tab: "recharge" });
  if (Number(amount) > 0) directRechargeParams.set("amount", amount);
  if (directRechargeNetworkSupported) directRechargeParams.set("network", network);
  if (effectiveLedgerId === 52) directRechargeParams.set("ledgerId", "52");
  const directRechargeReturnTo = fromLedgerId
    ? `/recharge?from=ledger&ledgerId=${fromLedgerId}${viewAsUserId ? `&viewAs=${viewAsUserId}` : ""}`
    : `${window.location.pathname}${window.location.search}`;
  directRechargeParams.set("returnTo", directRechargeReturnTo);
  const directRechargeUrl = `/dapp?${directRechargeParams.toString()}`;
  const directRechargeBindUrl = `/dapp?tab=addresses&ledgerId=52&bind=1&returnTo=${encodeURIComponent(directRechargeReturnTo)}`;
  const walletConnected = Boolean(walletConnection?.connected && walletConnection.address);
  const shortWalletAddress = walletConnection?.address
    ? `${walletConnection.address.slice(0, 6)}...${walletConnection.address.slice(-4)}`
    : "";

  const refreshWalletConnection = useCallback(async (): Promise<DappWalletConnection | null> => {
    let nextConnection: DappWalletConnection | null = null;
    try {
      const response = await fetch("/api/dapp/wallet-connections/status", {
        credentials: "same-origin",
        headers: { Accept: "application/json" },
      });
      if (!response.ok) {
        setWalletConnection(null);
        return null;
      }
      const data = await response.json();
      nextConnection = data?.connected && data?.address ? data : null;
      setWalletConnection(nextConnection);
      return nextConnection;
    } catch {
      setWalletConnection(null);
      return null;
    } finally {
      setWalletConnectionLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshWalletConnection();
    const handleWindowFocus = () => { void refreshWalletConnection(); };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") void refreshWalletConnection();
    };
    window.addEventListener("focus", handleWindowFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.removeEventListener("focus", handleWindowFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [refreshWalletConnection]);

  const handleSelectDappRecharge = async () => {
    if (!directRechargeLedgerSupported) {
      setRechargeMethod("dapp");
      return;
    }
    const connection = walletConnectionLoading ? await refreshWalletConnection() : walletConnection;
    if (connection?.connected && connection.address) {
      setRechargeMethod("dapp");
      return;
    }
    const shouldBind = window.confirm("尚未绑定钱包。是否前往 DApp 连接并绑定钱包？绑定一次后，以后进入充值页会自动亮起。");
    if (shouldBind) window.location.href = directRechargeBindUrl;
  };

  const { data: ledgerHistoryData, isLoading: ledgerHistoryLoading } = trpc.ledger.afGetMyRechargeHistory.useQuery(
    { ledgerId: Number(fromLedgerId), ...(viewAsUserId ? { viewAsUserId: Number(viewAsUserId) } : {}) },
    { enabled: !!fromLedgerId && showLedgerHistory, staleTime: 30000 }
  );
  const ledgerHistoryList: any[] = ((ledgerHistoryData as any[]) || [])
    .filter((item: any) => isWalletFlowCurrency(item, "USDT"));

  const createOrderMutation = trpc.recharge.createOrder.useMutation();
  const submitTransferMutation = trpc.recharge.submitTransfer.useMutation();
  const cancelPendingOrderMutation = trpc.recharge.cancelPendingOrder.useMutation();
  const resumeOrderQuery = trpc.recharge.getOrder.useQuery(
    { orderNo: resumeOrderNo ?? '' },
    { enabled: !!resumeOrderNo }
  );
  const currentOrderQuery = trpc.recharge.getOrder.useQuery(
    { orderNo: order?.orderNo ?? '' },
    {
      enabled: submitted && !!order?.orderNo,
      refetchInterval: submitted && order?.status !== 'completed' ? 10_000 : false,
      refetchOnWindowFocus: true,
    },
  );
  const activeOrdersQuery = trpc.recharge.getMyOrders.useQuery(
    { limit: 10 },
    { enabled: !fromLedgerId && !resumeOrderNo, refetchInterval: 10_000, refetchOnWindowFocus: true }
  );
  const balanceQuery = trpc.recharge.getBalance.useQuery(
    fromLedgerId
      ? { ledgerId: Number(fromLedgerId), ...(viewAsUserId ? { viewAsUserId: Number(viewAsUserId) } : {}) }
      : (viewAsUserId ? { viewAsUserId: Number(viewAsUserId) } : undefined)
  );
  const displayBalance = balanceQuery.data;
  const activeRechargeOrder = ((activeOrdersQuery.data as any[]) || []).find((item: any) => {
    return (item.status === 'pending' || item.status === 'submitted')
      && (item.status === 'submitted' || new Date(item.expiresAt).getTime() > Date.now());
  });
  const activeOrderHint = activeRechargeOrder?.status === 'submitted'
    ? '当前有一笔确认中的订单，请等待到账结果后再充值'
    : '当前有一笔待支付订单，请先完成或取消后再充值';

  const leaveConfirmation = () => {
    if (resumeOrderNo) {
      setLocation(rechargeHistoryPath);
      return;
    }
    setOrder(null);
    setShowPaymentProof(false);
    setUserTxnHash("");
    setPaymentProofImage("");
    setPaymentProofPreview("");
  };

  const handleCreateOrder = async () => {
    const numAmount = parseFloat(amount);
    if (isNaN(numAmount) || numAmount < MIN_RECHARGE_AMOUNT) {
      alert(`最低充值金额为 ${MIN_RECHARGE_AMOUNT} USDT`);
      return;
    }
    try {
      const result = await createOrderMutation.mutateAsync({
        amount: numAmount,
        network,
        ...(effectiveLedgerId ? { ledgerId: effectiveLedgerId } : {}),
        ...(viewAsUserId ? { viewAsUserId: Number(viewAsUserId) } : {}),
      });
      // 先写入倒计时再显示订单。否则二维码生成期间会以初始值 0 渲染“订单已过期”。
      // 新建订单优先使用服务端基于数据库 UTC 时钟计算的剩余秒数，避免客户端时区解析差异。
      const serverRemainingSeconds = Number((result as any).remainingSeconds);
      const parsedExpiresAt = new Date(result.expiresAt).getTime();
      const initialTimeLeft = Number.isFinite(serverRemainingSeconds) && serverRemainingSeconds > 0
        ? Math.floor(serverRemainingSeconds)
        : Math.max(0, Math.floor((parsedExpiresAt - Date.now()) / 1000));
      setTimeLeft(initialTimeLeft);
      setOrder(result);
      setShowPaymentProof(true);
      setUserTxnHash("");
      setPaymentProofImage("");
      setPaymentProofPreview("");
      if (result.walletAddress) {
        // 二维码仅为辅助展示；生成失败不能影响有效订单及其倒计时。
        try {
          const qr = await QRCode.toDataURL(result.walletAddress);
          setQrCode(qr);
        } catch (qrError) {
          console.warn("充值二维码生成失败", qrError);
          setQrCode("");
        }
      }
    } catch (error: any) {
      alert(error.message || "创建订单失败");
    }
  };

  const handleSubmitTransfer = async () => {
    if (!order?.orderNo) return;
    if (!userTxnHash.trim()) {
      setShowPaymentProof(true);
      alert('请粘贴本笔转账的链上 TxID 后再提交。共享收款地址不能只凭金额或截图确认到账。');
      return;
    }
    setSubmitting(true);
    try {
      const result = await submitTransferMutation.mutateAsync({
        orderNo: order.orderNo,
        userTxnHash: userTxnHash.trim(),
        ...(paymentProofImage ? { paymentProofImage } : {}),
      });
      setOrder((current: any) => current ? {
        ...current,
        userTxnHash: (result as any).userTxnHash ?? null,
        paymentProofUrl: (result as any).paymentProofUrl ?? null,
      } : current);
      onOperationSubmitted?.({
        amount: Number(order.amount),
        currency: "USDT",
        referenceNo: String(order.orderNo),
      });
      setSubmitted(true);
      activeOrdersQuery.refetch();
    } catch (error: any) {
      alert(error.message || "提交失败，请重试");
    } finally {
      setSubmitting(false);
    }
  };

  const handlePaymentProofImage = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      alert("请上传付款记录截图，仅支持图片文件");
      return;
    }
    setCompressingProofImage(true);
    try {
      const compressed = await autoCompressImage(file, "receipt");
      if (compressed.size > 1024 * 1024) {
        alert("截图压缩后仍超过 1MB，请截取付款信息区域后重试");
        return;
      }
      setPaymentProofImage(compressed.base64);
      setPaymentProofPreview(compressed.base64);
    } catch (error: any) {
      alert(error?.message || "截图处理失败，请重试");
    } finally {
      setCompressingProofImage(false);
    }
  };

  const handleCancelOrder = async () => {
    if (!order?.orderNo) return;
    const confirmed = window.confirm('确定取消此充值订单吗？若已发起链上转账，请勿取消；取消后该笔到账将无法自动识别。');
    if (!confirmed) return;

    try {
      await cancelPendingOrderMutation.mutateAsync({ orderNo: order.orderNo });
      setOrder(null);
      setQrCode('');
      setTimeLeft(0);
      setLocation(rechargeHistoryPath);
    } catch (error: any) {
      alert(error.message || '取消订单失败，请稍后重试');
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  useEffect(() => {
    if (timeLeft <= 0) return;
    const timer = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) { clearInterval(timer); return 0; }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [timeLeft]);

  useEffect(() => {
    const savedOrder = resumeOrderQuery.data as any;
    if (!resumeOrderNo || !savedOrder || savedOrder.status !== 'pending') return;
    let cancelled = false;

    const restorePendingOrder = async () => {
      const expiresAt = new Date(savedOrder.expiresAt).getTime();
      const remainingSeconds = Math.max(0, Math.floor((expiresAt - Date.now()) / 1000));
      const restoredQrCode = savedOrder.walletAddress ? await QRCode.toDataURL(savedOrder.walletAddress) : '';
      if (cancelled) return;
      setOrder(savedOrder);
      setQrCode(restoredQrCode);
      setTimeLeft(remainingSeconds);
      setSubmitted(false);
    };

    restorePendingOrder().catch(() => {
      if (!cancelled) alert('订单恢复失败，请返回充值记录后重试');
    });
    return () => { cancelled = true; };
  }, [resumeOrderNo, resumeOrderQuery.data]);

  useEffect(() => {
    const latestOrder = currentOrderQuery.data as any;
    if (!latestOrder || !order?.orderNo || latestOrder.orderNo !== order.orderNo) return;
    setOrder((current: any) => current ? { ...current, ...latestOrder } : latestOrder);
    if (latestOrder.status === 'completed') {
      activeOrdersQuery.refetch();
      balanceQuery.refetch();
    }
  }, [currentOrderQuery.data, order?.orderNo]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const renderPaymentProofEntry = (mode: "light" | "dark" | "wangka") => {
    const dark = mode === "dark";
    const wangka = mode === "wangka";
    const accent = wangka ? wc.accent : dark ? "#CBA471" : "#1E88D6";
    const border = wangka ? wc.border : dark ? "#333" : "#E1ECF5";
    const panel = wangka ? wc.softBg : dark ? "rgba(0,0,0,0.22)" : "#F8FCFF";
    const muted = dark ? "text-gray-500" : "text-[#7190A5]";

    return (
      <div className="border-t p-3" style={{ borderColor: wangka ? wc.divider : dark ? "#2a2a2a" : "#edf2f7" }}>
        <button
          type="button"
          onClick={() => setShowPaymentProof((value) => !value)}
          className="flex w-full items-center justify-between gap-3 text-left"
        >
          <span className="flex min-w-0 items-center gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg" style={{ background: wangka ? wc.softBg : dark ? "rgba(203,164,113,0.12)" : "#EAF4FE" }}>
              <Link2 className="h-4 w-4" style={{ color: accent }} />
            </span>
            <span className="min-w-0">
              <span className={`block text-sm font-medium ${wangka ? "" : dark ? "text-gray-200" : "text-gray-600"}`} style={wangka ? {color:wc.text} : undefined}>提交链上 TxID <span className="font-normal text-xs text-red-500">（必填）</span></span>
              <span className={`block text-[11px] ${wangka ? "" : muted}`} style={wangka ? {color:wc.muted} : undefined}>地址可能同时服务其他订单；截图仅作异常协助材料</span>
            </span>
          </span>
          {showPaymentProof ? <ChevronUp className="h-4 w-4 shrink-0" style={{ color: accent }} /> : <ChevronDown className="h-4 w-4 shrink-0" style={{ color: accent }} />}
        </button>

        {showPaymentProof && (
          <div className="mt-3 space-y-2.5">
            <div>
              <label className={`mb-1 block text-xs font-medium ${wangka ? "" : dark ? "text-gray-300" : "text-gray-600"}`} style={wangka ? {color:wc.text} : undefined}>交易哈希（TxID）或 Aptos 交易版本号 <span className="text-red-500">*</span></label>
              <input
                value={userTxnHash}
                onChange={(event) => setUserTxnHash(event.target.value)}
                placeholder="从提币记录复制后粘贴"
                maxLength={100}
                className={`w-full rounded-xl border px-3 py-2.5 font-mono text-xs outline-none placeholder:font-sans ${wangka ? "bg-transparent placeholder:text-[#B79AA5]" : dark ? "bg-black/30 text-gray-100 placeholder:text-gray-600" : "bg-white text-gray-700 placeholder:text-gray-400"}`}
                style={{ borderColor: border, ...(wangka ? {background:wc.inputBg,color:wc.text} : {}) }}
              />
            </div>
            <div className="flex items-center gap-2">
              <label className={`flex min-w-0 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed px-3 py-2.5 text-xs font-medium ${wangka ? "" : dark ? "text-gray-300" : "text-gray-600"}`} style={{ borderColor: accent, background: panel, ...(wangka ? {color:wc.text} : {}) }}>
                <FileImage className="h-4 w-4" style={{ color: accent }} />
                <span>{compressingProofImage ? "图片处理中…" : paymentProofPreview ? "更换付款截图" : "上传付款截图"}</span>
                <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" disabled={compressingProofImage} onChange={(event) => handlePaymentProofImage(event.target.files?.[0])} />
              </label>
              {paymentProofPreview && (
                <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg border" style={{ borderColor: border }}>
                  <img src={paymentProofPreview} alt="付款截图预览" className="h-full w-full object-cover" />
                  <button type="button" aria-label="移除付款截图" onClick={() => { setPaymentProofImage(""); setPaymentProofPreview(""); }} className="absolute right-0 top-0 flex h-4 w-4 items-center justify-center bg-black/70 text-white">
                    <X className="h-3 w-3" />
                  </button>
                </div>
              )}
            </div>
            <p className={`text-[10px] leading-4 ${wangka ? "" : muted}`} style={wangka ? {color:wc.muted} : undefined}>付款倒计时为30分钟；提交TxID后，系统还会保留72小时受限链上核对期。截图仅用于异常协助，最终以链上交易为准。</p>
          </div>
        )}
      </div>
    );
  };

  // ============================================================
  // ============ 牙伴蓝白主题（theme === "yaban"） ============
  // ============================================================
  if (isYaban) {
    const blueBtn = "w-full py-4 rounded-xl font-semibold text-white tracking-wide";
    const blueBtnStyle = { background: "linear-gradient(135deg,#2196C8,#1E88D6)", boxShadow: "0 6px 18px rgba(30,136,214,0.35)" } as const;
    const ybNav = (title: string, onBack: () => void) => (
      <div className="sticky top-0 z-10" style={{ background: "linear-gradient(135deg,#2196C8,#3BA9E0)" }}>
        <div className="flex items-center px-4 py-3">
          <button onClick={onBack} className="mr-3 flex items-center justify-center w-9 h-9 rounded-full" style={{ background: "rgba(255,255,255,0.18)" }}>
            <ArrowLeft className="w-5 h-5 text-white" />
          </button>
          <h1 className="text-lg font-semibold text-white">{title}</h1>
        </div>
      </div>
    );

    // 提交成功页
    if (submitted && order) {
      return (
        <div className="min-h-screen pb-20" style={{ background: "#F4F8FB" }}>
          {ybNav("提交成功", () => { setOrder(null); setSubmitted(false); })}
          <div className="p-4 space-y-4">
            <div className="rounded-2xl p-6 text-center bg-white" style={{ boxShadow: "0 4px 16px rgba(33,150,200,0.12)" }}>
              <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4" style={{ background: "rgba(34,197,94,0.12)" }}>
                <CheckCircle2 className="w-9 h-9 text-green-500" />
              </div>
              <h2 className="text-lg font-bold text-gray-800 mb-2">{order.status === 'completed' ? '充值已到账' : '链上凭证已提交'}</h2>
              <p className="text-sm text-gray-500">{order.status === 'completed' ? '余额已自动更新，您可以继续创建下一笔充值。' : '正在按TxID、网络和收款地址核对；付款窗口30分钟，提交凭证后可受限补偿核对72小时。'}</p>
            </div>
            <div className="rounded-2xl p-4 space-y-3 bg-white" style={{ boxShadow: "0 4px 16px rgba(33,150,200,0.1)" }}>
              <div className="flex justify-between items-center py-2 border-b border-gray-100">
                <span className="text-gray-400 text-sm">订单号</span>
                <span className="font-mono text-sm text-gray-700">{order.orderNo}</span>
              </div>
              <div className="flex justify-between items-center py-2 border-b border-gray-100">
                <span className="text-gray-400 text-sm">充值金额</span>
                <span className="font-bold tabular-nums text-[#1E88D6]">{formatRechargeAmount(order.amount)} USDT</span>
              </div>
              <div className="flex justify-between items-center py-2 border-b border-gray-100">
                <span className="text-gray-400 text-sm">网络</span>
                <span className="text-gray-700">{order.network}</span>
              </div>
              {(order.userTxnHash || order.paymentProofUrl) && (
                <div className="flex justify-between items-center py-2 border-b border-gray-100">
                  <span className="text-gray-400 text-sm">付款凭证</span>
                  <span className="text-xs font-medium text-green-600">{order.userTxnHash ? 'TxID 已提交' : '截图已提交'}</span>
                </div>
              )}
              <div className="flex justify-between items-center py-2">
                <span className="text-gray-400 text-sm">状态</span>
                <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-medium ${order.status === 'completed' ? 'bg-green-50 text-green-600' : 'bg-blue-50 text-[#1E88D6]'}`}>
                  {order.status === 'completed' ? <CheckCircle2 className="w-3 h-3 mr-1" /> : <Clock className="w-3 h-3 mr-1" />}{order.status === 'completed' ? '已到账' : '确认中'}
                </span>
              </div>
            </div>
            <div className="space-y-3">
              <button onClick={() => { if (onClose) onClose(); }} className={blueBtn} style={blueBtnStyle}>
                完成
              </button>
              <button onClick={() => { setOrder(null); setSubmitted(false); }} className="w-full py-4 rounded-xl font-semibold text-[#1E88D6] bg-white border border-[#1E88D6]">
                继续充值
              </button>
            </div>
          </div>
        </div>
      );
    }

    // 确认支付页
    if (order) {
      return (
        <div className="min-h-screen pb-20" style={{ background: "#F4F8FB" }}>
          {ybNav("确认支付", leaveConfirmation)}
          <div className="p-3 space-y-3">
            <div className="overflow-hidden rounded-2xl p-[1px]" style={{ background: timeLeft > 0 ? "linear-gradient(135deg,#2196C8,#8DD4EF,#2196C8)" : "#F7C5C5", boxShadow: "0 4px 16px rgba(33,150,200,0.12)" }}>
              <div className="overflow-hidden rounded-[15px] bg-white">
              {timeLeft > 0 ? (
                <div className="flex items-center justify-between px-4 py-3" style={{ background: "#F8FCFF" }}>
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ background: "#EAF4FE" }}>
                      <Clock className="h-5 w-5 text-[#1E88D6]" />
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-[#176A9A]">订单待支付</div>
                      <div className="mt-0.5 text-xs text-[#7190A5]">请在有效期内完成链上转账</div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-[#7190A5]">剩余时间</div>
                    <div className="mt-0.5 text-xl font-bold tabular-nums tracking-wide text-[#1E88D6]">{formatTime(timeLeft)}</div>
                  </div>
                </div>
              ) : (
                <div className="flex items-start px-4 py-3.5" style={{ background: "#FDECEC" }}>
                  <AlertCircle className="mr-3 mt-0.5 h-5 w-5 shrink-0 text-red-400" />
                  <div>
                    <div className="font-medium text-red-500">订单已过期</div>
                    <div className="mt-1 text-xs text-red-400/80">请重新创建充值订单</div>
                  </div>
                </div>
              )}
              <div className="p-3 text-center">
                <div className="mb-1 text-sm text-gray-400">应付金额</div>
                <div className="mb-1 whitespace-nowrap text-[clamp(1.5rem,7vw,2.25rem)] font-bold leading-none tabular-nums text-[#1E88D6]">{formatRechargeAmount(order.amount)}</div>
                <div className="text-sm text-gray-400">USDT</div>
              </div>
              <div className="border-t border-gray-100 p-3">
                <div className="mb-2 text-base font-medium text-gray-500">付款信息</div>
                <div className="mb-2 flex items-center justify-between rounded-xl px-3 py-2.5" style={{ background: "#F4F8FB", border: "1px solid #E1ECF5" }}>
                  <span className="text-sm text-gray-500">支付网络</span>
                  <span className="font-bold tabular-nums text-[#1E88D6]">{order.network}</span>
                </div>
                <div className="mb-1.5 text-sm font-medium text-gray-500">付款地址</div>
                <div className="flex items-center rounded-xl p-3" style={{ background: "#F4F8FB", border: "1px solid #E1ECF5" }}>
                  <div className="mr-3 flex-1 break-all font-mono text-base leading-relaxed text-gray-700">{order.walletAddress}</div>
                  <button onClick={() => copyToClipboard(order.walletAddress)} className="flex-shrink-0 rounded-lg p-2.5" style={{ background: copied ? "rgba(34,197,94,0.12)" : "#EAF4FE" }}>
                    {copied ? <Check className="h-5 w-5 text-green-500" /> : <Copy className="h-5 w-5 text-[#1E88D6]" />}
                  </button>
                </div>
              </div>
              <div className="border-t border-gray-100 p-3 text-center">
                <div className="mb-2 text-sm text-gray-400">扫码支付</div>
                {qrCode && (
                  <div className="inline-block rounded-xl border border-gray-100 bg-white p-1.5">
                    <img src={qrCode} alt="QR Code" className="h-32 w-32" />
                  </div>
                )}
              </div>
              {renderPaymentProofEntry("light")}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button onClick={handleCancelOrder} disabled={cancelPendingOrderMutation.isPending || timeLeft === 0} className="rounded-xl border border-gray-200 bg-white py-3.5 font-semibold text-gray-500 disabled:opacity-50">
                {cancelPendingOrderMutation.isPending ? '取消中...' : '取消订单'}
              </button>
              <button onClick={handleSubmitTransfer} disabled={submitting || timeLeft === 0} className={blueBtn + " py-3.5 disabled:opacity-50"} style={blueBtnStyle}>
                {submitting ? '提交中...' : '提交 TxID 并核验'}
              </button>
            </div>
            <div className="rounded-xl p-3" style={{ background: "#FDECEC", border: "1px solid #F7C5C5" }}>
              <div className="mb-1 text-sm font-medium text-red-500">重要提示</div>
              <ul className="space-y-1 text-xs text-red-400">
                <li>· 如您使用OKX（欧易）提币，请务必选择「链上提币」方式</li>
                <li>· 若付款地址同为OKX用户，可能触发「内部转账」，此方式不走链上，系统将无法自动识别到账</li>
                <li>· 提币时如出现"内部转账"提示，请取消并改用链上转账</li>
              </ul>
            </div>
          </div>
        </div>
      );
    }

    // 主页面
    const quickAmountsY = [500, 1000, 5000, 10000];
    return (
      <div className="min-h-screen pb-20" style={{ background: "#F4F8FB" }}>
        {!hideHeader && (
          <div className="sticky top-0 z-10" style={{ background: "linear-gradient(135deg,#2196C8,#3BA9E0)" }}>
            <div className="flex items-center justify-between px-4 py-3">
              <div className="flex items-center">
                <button onClick={handleBack} className="mr-3 flex items-center justify-center w-9 h-9 rounded-full" style={{ background: "rgba(255,255,255,0.18)" }}>
                  <ArrowLeft className="w-5 h-5 text-white" />
                </button>
                <h1 className="text-lg font-semibold text-white">充值</h1>
              </div>
              <button onClick={goHistory} className="flex items-center text-sm text-white opacity-90">
                <History className="w-4 h-4 mr-1" />记录
              </button>
            </div>
          </div>
        )}
        <div className="p-4 space-y-4">
          {!hideBalance && (
            <div className="rounded-2xl p-5 bg-white" style={{ boxShadow: "0 4px 16px rgba(33,150,200,0.12)" }}>
              <div className="text-gray-400 text-sm mb-1">当前余额</div>
              <div className="text-3xl font-bold text-[#0E5A9E]">
                {displayBalance != null ? parseFloat(String(displayBalance)).toFixed(2) : '0.00'}
                <span className="text-base font-normal text-gray-400 ml-2">USDT</span>
              </div>
            </div>
          )}
          {renderRechargeMethod("light")}
          <div className="rounded-2xl p-4 bg-white" style={{ boxShadow: "0 4px 16px rgba(33,150,200,0.1)" }}>
            <div className="text-sm text-gray-400 mb-3">选择网络</div>
            <div className="flex flex-wrap gap-2">
              {RECHARGE_NETWORKS.filter((item) => item.enabled).map((item) => (
                <button key={item.code} onClick={() => setNetwork(item.code)} className="px-4 py-2 rounded-xl text-sm font-medium transition-all"
                  style={network === item.code ? { background: "linear-gradient(135deg,#2196C8,#1E88D6)", color: "#fff" } : { background: "#EAF4FE", color: "#5A7A92" }}>
                  {item.label}
                </button>
              ))}
            </div>
            <div className="mt-3 border-t border-gray-100 pt-3">
              <div className="mb-2 text-[11px] text-gray-400">暂未开放</div>
              <div className="flex flex-wrap gap-2">
                {RECHARGE_NETWORKS.filter((item) => !item.enabled).map((item) => (
                  <button key={item.code} type="button" disabled className="cursor-not-allowed rounded-xl border border-gray-200 bg-gray-100 px-4 py-2 text-sm font-medium text-gray-400">
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="rounded-2xl p-4 bg-white" style={{ boxShadow: "0 4px 16px rgba(33,150,200,0.1)" }}>
            <div className="text-sm text-gray-400 mb-3">充值金额</div>
            <div className="flex items-center rounded-xl px-4 py-3 mb-3" style={{ background: "#F4F8FB", border: "1px solid #E1ECF5" }}>
              <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={`请输入金额（≥ ${MIN_RECHARGE_AMOUNT} USDT）`}
                className="flex-1 min-w-0 text-xl font-bold outline-none bg-transparent text-gray-800 placeholder:text-sm placeholder:font-normal placeholder-gray-300" step="0.01" min={MIN_RECHARGE_AMOUNT} />
              <span className="text-[#1E88D6] text-sm font-medium ml-2">USDT</span>
            </div>
            <div className="flex gap-2">
              {quickAmountsY.map(q => (
                <button key={q} onClick={() => setAmount(String(q))} className="flex-1 py-2 rounded-lg text-xs font-medium transition-all"
                  style={amount === String(q) ? { background: "#EAF4FE", color: "#1E88D6", border: "1px solid #1E88D6" } : { background: "#F4F8FB", color: "#8AA0B2", border: "1px solid #E1ECF5" }}>
                  {q}
                </button>
              ))}
            </div>
          </div>
          {activeRechargeOrder && (
            <button onClick={goHistory} className="w-full rounded-xl border border-[#B9DEF2] bg-[#F5FBFF] px-4 py-3 text-left text-xs text-[#417D9F]">
              <span>{activeOrderHint}</span>
              <span className="ml-2 font-semibold text-[#1E88D6]">前往处理</span>
            </button>
          )}
          {rechargeMethod === "dapp" ? (
            <div className="rounded-2xl p-4 bg-white" style={{ boxShadow: "0 4px 16px rgba(33,150,200,0.1)" }}>
              <div className="text-sm font-semibold text-[#0E5A9E]">DApp 钱包直接充值</div>
              <p className="mt-1 text-xs leading-relaxed text-gray-500">
                将跳转到 DApp 充值页，金额和网络会自动带入。连接钱包后，在钱包里确认 USDT 转账即可。
              </p>
              {!directRechargeLedgerSupported ? (
                <div className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">
                  DApp 直接充值目前仅支持 52 号账本，当前账本请使用复制地址 / 扫码。
                </div>
              ) : !directRechargeNetworkSupported ? (
                <div className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">
                  DApp 直接支付目前仅支持 BSC / Ethereum USDT，请先在上方切换到 BEP20 或 ERC20。
                </div>
              ) : null}
              <button
                onClick={() => { window.location.href = walletConnected ? directRechargeUrl : directRechargeBindUrl; }}
                disabled={!directRechargeSupported || !!activeRechargeOrder}
                className={blueBtn + " mt-3 disabled:opacity-50"}
                style={blueBtnStyle}
              >
                {activeRechargeOrder ? '先处理当前订单' : !directRechargeLedgerSupported ? '当前账本暂不支持' : !directRechargeNetworkSupported ? '请先切换网络' : walletConnected ? '打开 DApp 钱包充值' : '前往 DApp 连接钱包'}
              </button>
              <p className="mt-2 text-center text-[11px] text-gray-400">首次连接后，同一钱包浏览器下次会自动恢复；每笔转账仍需在钱包确认。</p>
            </div>
          ) : (
            <button onClick={handleCreateOrder} disabled={createOrderMutation.isPending || Number(amount) < MIN_RECHARGE_AMOUNT || !!activeRechargeOrder} className={blueBtn + " disabled:opacity-50"} style={blueBtnStyle}>
              {createOrderMutation.isPending ? '创建中...' : activeRechargeOrder ? '已有处理中订单' : '立即充值'}
            </button>
          )}
          <div className="rounded-2xl p-4" style={{ background: "#EAF4FE" }}>
            <div className="text-sm font-medium text-[#1E88D6] mb-2">充值说明</div>
            <ul className="text-xs text-gray-500 space-y-1.5">
              <li>· 请确认选择正确的网络，转错网络资产无法找回</li>
              <li>· 最低充值金额为 {MIN_RECHARGE_AMOUNT} USDT</li>
              <li>· 充值到账时间通常为1-3分钟</li>
              <li>· 请勿向上述地址转入非 USDT 资产</li>
            </ul>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================
  // ============ 原黑金主题（其它入口，保持不变） ============
  // ============================================================
  const darkBg = "min-h-screen pb-20" ;
  const darkNavBar = "sticky top-0 z-10 border-b border-[#2a2a2a]";

  if (submitted && order) {
    return (
      <div className={darkBg} style={{background:wc.pageBg}}>
        <div className={darkNavBar} style={{background:wc.headerBg,borderColor:wc.divider}}>
          <div className="flex items-center px-4 py-3">
            <button onClick={goHistory} className="mr-3">
              <ArrowLeft className="w-6 h-6" style={{color:wc.accent}} />
            </button>
            <h1 className="text-lg font-semibold tracking-widest" style={{color:wc.accent}}>提交成功</h1>
          </div>
        </div>
        <div className="p-4 space-y-4">
          <div className="rounded-2xl p-6 text-center" style={{background:wc.cardBg,border:`1px solid ${wc.border}`,boxShadow:wc.cardShadow}}>
            <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4" style={{background:isWangka?wc.softBg:'linear-gradient(135deg,#1a3a1a,#2d5a2d)'}}>
              <CheckCircle2 className="w-9 h-9" style={{color:isWangka?wc.accent:'#4ade80'}} />
            </div>
            <h2 className="text-lg font-bold mb-2" style={{color:wc.text}}>{order.status === 'completed' ? '充值已到账' : '链上凭证已提交'}</h2>
            <p className="text-sm" style={{color:wc.muted}}>{order.status === 'completed' ? '余额已自动更新，您可以继续创建下一笔充值。' : '正在按TxID、网络和收款地址核对；提交凭证后可受限补偿核对72小时。'}</p>
          </div>
          <div className="rounded-2xl p-4 space-y-3" style={{background:wc.cardBg,border:`1px solid ${wc.border}`,boxShadow:wc.cardShadow}}>
            <div className="flex justify-between items-center py-2 border-b" style={{borderColor:wc.divider}}>
              <span className="text-sm" style={{color:wc.muted}}>订单号</span>
              <span className="font-mono text-sm" style={{color:wc.text}}>{order.orderNo}</span>
            </div>
            <div className="flex justify-between items-center py-2 border-b" style={{borderColor:wc.divider}}>
              <span className="text-sm" style={{color:wc.muted}}>充值金额</span>
              <span className="font-bold tabular-nums" style={{color:wc.accent}}>{formatRechargeAmount(order.amount)} USDT</span>
            </div>
            <div className="flex justify-between items-center py-2 border-b" style={{borderColor:wc.divider}}>
              <span className="text-sm" style={{color:wc.muted}}>网络</span>
              <span style={{color:wc.text}}>{order.network}</span>
            </div>
            {(order.userTxnHash || order.paymentProofUrl) && (
              <div className="flex justify-between items-center py-2 border-b" style={{borderColor:wc.divider}}>
                <span className="text-sm" style={{color:wc.muted}}>付款凭证</span>
                <span className="text-xs font-medium" style={{color:isWangka?wc.income:'#4ade80'}}>{order.userTxnHash ? 'TxID 已提交' : '截图已提交'}</span>
              </div>
            )}
            <div className="flex justify-between items-center py-2">
              <span className="text-sm" style={{color:wc.muted}}>状态</span>
              <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-medium border ${order.status === 'completed' ? (isWangka?'bg-[#EAF7F0] text-[#2E9E6B] border-[#CFEBDD]':'bg-green-900/30 text-green-300 border-green-700/50') : (isWangka?'bg-[#FBEAF1] text-[#B83367] border-[#F0D5E1]':'bg-blue-900/40 text-blue-300 border-blue-700/50')}`}>
                {order.status === 'completed' ? <CheckCircle2 className="w-3 h-3 mr-1" /> : <Clock className="w-3 h-3 mr-1" />}{order.status === 'completed' ? '已到账' : '确认中'}
              </span>
            </div>
          </div>
          <div className="rounded-2xl p-4" style={{background:wc.softBg,border:`1px solid ${wc.softBorder}`}}>
            <div className="text-sm font-medium mb-2" style={{color:wc.accent}}>温馨提示</div>
            <ul className="text-xs space-y-1.5" style={{color:wc.muted}}>
              <li>• 通常1-3分钟内即可确认到账</li>
              <li>• 您可以在充值记录中查看订单状态</li>
              <li>• 订单创建满30分钟后将停止自动扫描，后续到账需人工核验</li>
            </ul>
          </div>
          <div className="space-y-3">
            <button
              onClick={goHistory}
              className="w-full py-4 rounded-xl font-semibold tracking-widest"
              style={{background:wc.primaryGradient,color:wc.buttonText,boxShadow:isWangka?'0 4px 20px rgba(184,51,103,0.22)':'0 4px 20px rgba(203,164,113,0.4)'}}
            >
              {onClose || isWangka ? '返回钱包' : '查看充值记录'}
            </button>
            <button
              onClick={() => { setOrder(null); setSubmitted(false); }}
              className="w-full py-4 rounded-xl font-semibold"
              style={{background:'transparent',border:`1px solid ${wc.accent}`,color:wc.accent}}
            >
              继续充值
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (order) {
    return (
      <div className={darkBg} style={{background:wc.pageBg}}>
        <div className={darkNavBar} style={{background:wc.headerBg,borderColor:wc.divider}}>
          <div className="flex items-center px-4 py-3">
            <button onClick={leaveConfirmation} className="mr-3">
              <ArrowLeft className="w-6 h-6" style={{color:wc.accent}} />
            </button>
            <h1 className="text-lg font-semibold tracking-widest" style={{color:wc.accent}}>确认支付</h1>
          </div>
        </div>
        <div className="p-3 space-y-3">
          <div className="overflow-hidden rounded-2xl p-[1px]" style={{background:timeLeft > 0 ? (isWangka?wc.headerLine:'linear-gradient(135deg,rgba(203,164,113,0.9),rgba(232,201,138,0.55),rgba(203,164,113,0.9))') : 'rgba(214,69,69,0.35)',boxShadow:wc.cardShadow}}>
            <div className="overflow-hidden rounded-[15px]" style={{background:wc.cardBg}}>
            {timeLeft > 0 ? (
              <div className="flex items-center justify-between px-4 py-3" style={{background:isWangka?wc.softBg:'linear-gradient(135deg,#1b1b1b,#232323)'}}>
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl" style={{background:isWangka?wc.card:'rgba(203,164,113,0.14)',border:`1px solid ${isWangka?wc.border:'rgba(203,164,113,0.24)'}`}}>
                    <Clock className="h-5 w-5" style={{color:wc.accent}} />
                  </div>
                  <div>
                    <div className="text-sm font-semibold" style={{color:wc.accentLight}}>订单待支付</div>
                    <div className="mt-0.5 text-xs" style={{color:wc.muted}}>请在有效期内完成链上转账</div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px]" style={{color:wc.muted}}>剩余时间</div>
                  <div className="mt-0.5 text-xl font-bold tabular-nums tracking-wide" style={{color:wc.accentLight,textShadow:isWangka?'none':'0 0 16px rgba(203,164,113,0.25)'}}>{formatTime(timeLeft)}</div>
                </div>
              </div>
            ) : (
              <div className="flex items-start px-4 py-3.5" style={{background:'rgba(244,67,54,0.08)'}}>
                <AlertCircle className="mr-3 mt-0.5 h-5 w-5 shrink-0 text-red-400" />
                <div>
                  <div className="font-medium text-red-300">订单已过期</div>
                  <div className="mt-1 text-xs text-red-500/80">请重新创建充值订单</div>
                </div>
              </div>
            )}
            <div className="p-3 text-center">
              <div className="mb-1 text-sm" style={{color:wc.muted}}>应付金额</div>
              <div className="mb-1 whitespace-nowrap text-[clamp(1.5rem,7vw,2.25rem)] font-bold leading-none tabular-nums" style={{color:wc.accent,textShadow:isWangka?'none':'0 0 20px rgba(203,164,113,0.4)'}}>
                {formatRechargeAmount(order.amount)}
              </div>
              <div className="text-sm" style={{color:wc.muted}}>USDT</div>
            </div>
            <div className="border-t p-3" style={{borderColor:wc.divider}}>
              <div className="mb-2 text-base font-medium" style={{color:wc.text}}>付款信息</div>
              <div className="mb-2 flex items-center justify-between rounded-xl px-3 py-2.5" style={{background:wc.inputBg,border:`1px solid ${wc.border}`}}>
                <span className="text-sm" style={{color:wc.muted}}>支付网络</span>
                <span className="font-bold tabular-nums" style={{color:wc.accent}}>{order.network}</span>
              </div>
              <div className="mb-1.5 text-sm font-medium" style={{color:wc.text}}>付款地址</div>
              <div className="flex items-center rounded-xl p-3" style={{background:wc.inputBg,border:`1px solid ${wc.border}`}}>
                <div className="mr-3 flex-1 break-all font-mono text-base leading-relaxed" style={{color:wc.text}}>
                  {order.walletAddress}
                </div>
                <button
                  onClick={() => copyToClipboard(order.walletAddress)}
                  className="flex-shrink-0 rounded-lg p-2.5 transition-colors"
                  style={{background: copied ? (isWangka?'#EAF7F0':'rgba(76,175,80,0.2)') : wc.softBg,border:`1px solid ${copied ? (isWangka?wc.income:'#4CAF50') : wc.accent}`}}
                >
                  {copied ? <Check className="h-5 w-5" style={{color:isWangka?wc.income:'#4ade80'}} /> : <Copy className="h-5 w-5" style={{color:wc.accent}} />}
                </button>
              </div>
            </div>
            <div className="border-t p-3 text-center" style={{borderColor:wc.divider}}>
              <div className="mb-2 text-sm" style={{color:wc.muted}}>扫码支付</div>
              {qrCode && (
                <div className="inline-block rounded-xl bg-white p-1.5">
                  <img src={qrCode} alt="QR Code" className="h-32 w-32" />
                </div>
              )}
            </div>
            {renderPaymentProofEntry(isWangka ? "wangka" : "dark")}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={handleCancelOrder}
              disabled={cancelPendingOrderMutation.isPending || timeLeft === 0}
              className="rounded-xl py-3.5 font-semibold tracking-wide disabled:opacity-50"
              style={{background:wc.subtle,border:`1px solid ${wc.border}`,color:wc.muted}}
            >
              {cancelPendingOrderMutation.isPending ? '取消中...' : '取消订单'}
            </button>
            <button
              onClick={handleSubmitTransfer}
              disabled={submitting || timeLeft === 0}
              className="rounded-xl py-3.5 font-semibold tracking-widest disabled:opacity-50"
              style={{background:wc.primaryGradient,color:wc.buttonText,boxShadow:isWangka?'0 4px 20px rgba(184,51,103,0.22)':'0 4px 20px rgba(203,164,113,0.4)'}}
            >
              {submitting ? '提交中...' : '提交 TxID 并核验'}
            </button>
          </div>
          <div className="rounded-xl p-3" style={{background:'rgba(244,67,54,0.08)',border:'1px solid rgba(244,67,54,0.25)'}}>
            <div className="mb-1 text-sm font-medium text-red-300">重要提示</div>
            <ul className="space-y-1 text-xs text-red-400/90">
              <li>• 如您使用OKX（欧易）提币，请务必选择<span className="font-bold text-red-300">「链上提币」</span>方式</li>
              <li>• 若付款地址同为OKX用户，OKX可能自动触发<span className="font-bold text-red-300">「内部转账」</span>，此方式不走链上，系统将无法自动识别到账</li>
              <li>• 提币时如出现"内部转账"提示，请取消并改用链上转账</li>
            </ul>
          </div>
        </div>
      </div>
    );
  }

  const quickAmounts = [500, 1000, 5000, 10000];

  return (
    <>
    <div className={darkBg} style={{background:wc.pageBg}}>
      {!hideHeader && (
        <div className={darkNavBar} style={{background:wc.headerBg}}>
          <div style={{height:'2px',background:wc.headerLine}} />
          <div className="flex items-center justify-between px-4 py-3">
            <div className="flex items-center">
              <button onClick={handleBack} className="mr-3">
                <ArrowLeft className="w-6 h-6" style={{color:wc.accent}} />
              </button>
              <h1 className="text-lg font-semibold tracking-widest" style={{color:wc.accent}}>充值</h1>
            </div>
            <button
              onClick={goHistory}
              className="flex items-center text-sm opacity-80" style={{color:wc.accent}}
            >
              <History className="w-4 h-4 mr-1" />记录
            </button>
          </div>
        </div>
      )}
      <div className="p-4 space-y-4">
        {!hideBalance && (
          <div className="rounded-2xl p-5 relative overflow-hidden" style={{background:wc.cardBg,border:`1px solid ${wc.border}`,boxShadow:wc.cardShadow}}>
            <div style={{position:'absolute',top:0,left:0,right:0,height:'2px',background:wc.headerLine}} />
            <div className="text-sm mb-1" style={{color:wc.muted}}>当前余额</div>
            <div className="text-3xl font-bold" style={{color:wc.accent,textShadow:isWangka?'none':'0 0 20px rgba(203,164,113,0.4)'}}>
              {displayBalance != null ? parseFloat(String(displayBalance)).toFixed(2) : '0.00'}
              <span className="text-base font-normal ml-2" style={{color:wc.muted}}>USDT</span>
            </div>
          </div>
        )}
        <div className="rounded-2xl p-4" style={{background:wc.cardBg,border:`1px solid ${wc.border}`,boxShadow:wc.cardShadow}}>
          <div className="text-sm mb-3" style={{color:wc.muted}}>选择网络</div>
          <div className="flex flex-wrap gap-2">
            {RECHARGE_NETWORKS.filter((item) => item.enabled).map((item) => (
              <button
                key={item.code}
                onClick={() => setNetwork(item.code)}
                className="px-4 py-2 rounded-xl text-sm font-medium transition-all"
                style={network === item.code
                  ? {background:wc.primaryGradient,color:wc.buttonText,boxShadow:isWangka?'0 4px 12px rgba(184,51,103,0.22)':'0 4px 12px rgba(203,164,113,0.4)'}
                  : {background:wc.subtle,color:wc.muted,border:`1px solid ${wc.border}`}
                }
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="mt-3 border-t pt-3" style={{borderColor:wc.divider}}>
            <div className="mb-2 text-[11px]" style={{color:wc.muted}}>暂未开放</div>
            <div className="flex flex-wrap gap-2">
              {RECHARGE_NETWORKS.filter((item) => !item.enabled).map((item) => (
                <button key={item.code} type="button" disabled className="cursor-not-allowed rounded-xl px-4 py-2 text-sm font-medium" style={{border:`1px solid ${wc.border}`,background:wc.subtle,color:wc.muted,opacity:0.6}}>
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="rounded-2xl p-4" style={{background:wc.cardBg,border:`1px solid ${wc.border}`,boxShadow:wc.cardShadow}}>
          <div className="text-sm mb-3" style={{color:wc.muted}}>充值金额</div>
          <div className="flex items-center rounded-xl px-4 py-3 mb-3" style={{background:wc.inputBg,border:`1px solid ${wc.border}`}}>
            <input
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={`请输入金额（≥ ${MIN_RECHARGE_AMOUNT} USDT）`}
              className={`flex-1 min-w-0 text-xl font-bold outline-none bg-transparent placeholder:text-sm placeholder:font-normal ${isWangka ? 'placeholder:text-[#B79AA5]' : 'text-white placeholder-gray-600'}`}
              style={isWangka ? {color:wc.text} : undefined}
              step="0.01"
              min={MIN_RECHARGE_AMOUNT}
            />
            <span className="text-sm font-medium ml-2" style={{color:wc.accent}}>USDT</span>
          </div>
          <div className="flex gap-2">
            {quickAmounts.map(q => (
              <button
                key={q}
                onClick={() => setAmount(String(q))}
                className="flex-1 py-2 rounded-lg text-xs font-medium transition-all"
                style={amount === String(q)
                  ? {background:isWangka?wc.softBg:'rgba(203,164,113,0.2)',color:wc.accent,border:`1px solid ${isWangka?wc.softBorder:wc.accent}`}
                  : {background:wc.subtle,color:wc.muted,border:`1px solid ${wc.border}`}
                }
              >
                {q}
              </button>
            ))}
          </div>
        </div>
        {activeRechargeOrder && (
          <button onClick={goHistory} className="w-full rounded-xl px-4 py-3 text-left text-xs" style={{background:wc.softBg,border:`1px solid ${wc.softBorder}`,color:wc.muted}}>
            <span>{activeOrderHint}</span>
            <span className="ml-2 font-semibold" style={{color:wc.accent}}>前往处理</span>
          </button>
        )}
        <button
          onClick={handleCreateOrder}
          disabled={createOrderMutation.isPending || Number(amount) < MIN_RECHARGE_AMOUNT || !!activeRechargeOrder}
          className="w-full py-4 rounded-xl font-semibold tracking-widest disabled:opacity-50"
          style={{background:wc.primaryGradient,color:wc.buttonText,boxShadow:isWangka?'0 4px 20px rgba(184,51,103,0.22)':'0 4px 20px rgba(203,164,113,0.4)'}}
        >
          {createOrderMutation.isPending ? '创建中...' : activeRechargeOrder ? '已有处理中订单' : '立即充值'}
        </button>
        <div className="rounded-2xl p-4" style={{background:wc.softBg,border:`1px solid ${wc.softBorder}`}}>
          <div className="text-sm font-medium mb-2" style={{color:wc.accent}}>充值说明</div>
          <ul className="text-xs space-y-1.5" style={{color:wc.muted}}>
            <li>• 请确认选择正确的网络，转错网络资产无法找回</li>
            <li>• 最低充值金额为 {MIN_RECHARGE_AMOUNT} USDT</li>
            <li>• 充值到账时间通常为1-3分钟</li>
            <li>• 请勿向上述地址转入非 USDT 资产</li>
          </ul>
        </div>
        {fromLedgerId && (
          <div className="rounded-2xl overflow-hidden" style={{background:wc.cardBg,border:`1px solid ${wc.border}`}}>
            <button
              className="w-full flex items-center justify-between px-4 py-3"
              onClick={() => setShowLedgerHistory(v => !v)}
            >
              <span className="text-sm font-medium" style={{color:wc.accent}}>账本充值记录</span>
              {showLedgerHistory ? <ChevronUp className="w-4 h-4" style={{color:wc.muted}} /> : <ChevronDown className="w-4 h-4" style={{color:wc.muted}} />}
            </button>
            {showLedgerHistory && (
              <div className="border-t" style={{borderColor:wc.divider}}>
                {ledgerHistoryLoading ? (
                  <div className="p-6 text-center text-sm" style={{color:wc.muted}}>加载中...</div>
                ) : ledgerHistoryList.length === 0 ? (
                  <div className="p-6 text-center text-sm" style={{color:wc.muted}}>暂无记录</div>
                ) : (
                  <div className={`divide-y ${isWangka ? 'divide-[#F1E3E8]' : 'divide-[#2a2a2a]'}`}>
                    {(() => {
                      const sorted = [...ledgerHistoryList].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
                      return sorted.slice().reverse().map((item, i) => {
                        const amt = parseFloat(String(item.amount));
                        const isPositive = amt >= 0;
                        const date = new Date(item.createdAt);
                        const dateStr = `${(date.getMonth()+1).toString().padStart(2,'0')}-${date.getDate().toString().padStart(2,'0')} ${date.getHours().toString().padStart(2,'0')}:${date.getMinutes().toString().padStart(2,'0')}`;
                        const rawNote = item.note || '';
                        const orderNoMatch = rawNote.match(/AF\d{12}/);
                        const orderNo = orderNoMatch ? orderNoMatch[0] : null;
                        const cleanNote = rawNote.replace(/\s*AF\d{12}/, '').trim();
                        const typeLabel = item.sourceType === 'recharge'
                          ? (item.status === 'completed' ? '充值到账' : item.status === 'submitted' ? '确认中' : item.status === 'pending' ? '待支付' : cleanNote || '充值')
                          : (cleanNote ? cleanNote.replace('管理员调账', '调账').replace('管理员', '') : '调账');
                        const balanceAfter = item.balanceAfter == null ? null : Number(item.balanceAfter);
                        const showBalance = balanceAfter !== null && Number.isFinite(balanceAfter);
                        return (
                          <div key={item.id || i} className="flex items-start justify-between px-4 py-3">
                            <div className="flex-1 min-w-0 mr-3">
                              <div className="text-xs leading-snug" style={{color:wc.text,wordBreak:'break-all',whiteSpace:'normal',overflowWrap:'anywhere'}}>{typeLabel}</div>
                              <div className="text-xs mt-0.5" style={{color:wc.muted}}>{dateStr}{orderNo && <span className="ml-1">{orderNo}</span>}</div>
                            </div>
                            <div className="flex flex-col items-end">
                              <div className={`text-sm font-semibold whitespace-nowrap ${isPositive ? 'text-green-400' : 'text-red-400'}`}>
                                {isPositive ? '+' : ''}{amt.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} U
                              </div>
                              {showBalance && (
                                <div className="text-xs mt-0.5 whitespace-nowrap" style={{color:wc.muted}}>余额 {balanceAfter!.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} U</div>
                              )}
                            </div>
                          </div>
                        );
                      });
                    })()}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
    </>
  );
}
