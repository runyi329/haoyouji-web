import { useMemo, useState } from "react";
import { Link, useLocation } from "wouter";
import {
  ArrowLeft,
  Check,
  ChevronRight,
  CirclePause,
  Gift,
  History,
  ImagePlus,
  Play,
  Search,
  Settings2,
  Sparkles,
  Users,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type RewardKind = "fixed" | "percentage";
type RecipientKind = "recorder" | "designated" | "random";
type TriggerType = "income" | "all";
type CampaignStatus = "active" | "paused" | "ended";

interface CampaignSummary {
  id: number;
  name: string;
  rewardKind: RewardKind;
  recipientKind: RecipientKind;
  fixedAmountUsdt: number | null;
  percentage: number | null;
  noImagePercentage: number;
  designatedUserId: number | null;
  triggerType: TriggerType;
  backfillReward: boolean;
  rewardVersion: number;
  status: CampaignStatus;
  totalRewardedUsdt: number;
  totalClawedBackUsdt: number;
  outstandingDebtUsdt: number;
  netRewardedUsdt: number;
  grantCount: number;
  lastRewardAt: string | null;
}

interface CampaignLedger {
  ledgerId: number;
  ledgerName: string;
  ledgerType: string;
  ownerId: number;
  ownerName: string | null;
  ownerUsername: string | null;
  memberCount: number;
  recordCount: number;
  activeCampaign: CampaignSummary | null;
}

interface LedgerMember {
  userId: number;
  role: string;
  nickname: string | null;
  name: string | null;
  username: string | null;
  avatar: string | null;
}

interface RewardGrant {
  id: number;
  recordId: number;
  sourceUserName: string;
  recipientUserName: string;
  rewardUsdt: number;
  adjustedRewardUsdt: number;
  walletCreditUsdt: number;
  offsetUsdt: number;
  clawedBackUsdt: number;
  status: string;
  rewardVersion: number;
  note: string;
  createdAt: string;
}

function formatU(value: unknown): string {
  const number = Number(value);
  if (!Number.isFinite(number)) return "0";
  return number.toFixed(8).replace(/\.?0+$/, "") || "0";
}

function formatDateTime(value: unknown): string {
  if (!value) return "";
  const text = String(value);
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(text) ? text.replace(" ", "T") : text;
  const date = value instanceof Date ? value : new Date(normalized);
  if (Number.isNaN(date.getTime())) return text;
  const pad = (number: number) => String(number).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function rewardRuleText(campaign: CampaignSummary): string {
  const base =
    campaign.rewardKind === "fixed"
      ? `每笔 ${formatU(campaign.fixedAmountUsdt)} U`
      : `账目金额的 ${Number(campaign.percentage || 0)}%`;
  const recipient =
    campaign.recipientKind === "recorder"
      ? "发给记账人"
      : campaign.recipientKind === "designated"
        ? "发给指定成员"
        : "随机发给一名账本成员";
  const trigger = campaign.triggerType === "income" ? "仅收入账目" : "所有新账目";
  const backfill = campaign.backfillReward ? "补登记历史账目也有奖励" : "仅登记当天账目有奖励";
  const noImagePercentage = Number(campaign.noImagePercentage ?? 100);
  const images =
    noImagePercentage >= 100
      ? "有无图片均按100%奖励"
      : noImagePercentage <= 0
        ? "仅上传图片的账目有奖励"
        : `有图片按100%奖励，无图片按${noImagePercentage}%奖励`;
  return `${base}，${images}，${recipient}，${trigger}，${backfill}`;
}

const TYPE_LABELS: Record<string, string> = {
  personal: "个人",
  family: "家庭",
  custom_aa: "AA",
  custom_ab: "AB",
  custom_ac: "AC",
  custom_ad: "AD",
  custom_ae: "抽奖",
  custom_af: "AF",
  custom_ag: "AG",
  custom_ah: "AH",
  custom_ai: "AI",
  custom_aj: "AJ",
  business: "生意",
  travel: "旅游",
  renovation: "装修",
  reimbursement: "报销",
  custom: "自定义",
  wangka_pet: "旺卡",
  diet: "减肥",
  opinion_book: "意见本",
  opinion_book_demo: "意见本",
};

export default function LedgerCampaigns() {
  const [, setLocation] = useLocation();
  const utils = trpc.useUtils();
  const { data: me } = trpc.auth.me.useQuery();
  const isSuperAdmin = me?.role === "super_admin";

  const [query, setQuery] = useState("");
  const [createLedger, setCreateLedger] = useState<CampaignLedger | null>(null);
  const [detailLedger, setDetailLedger] = useState<CampaignLedger | null>(null);
  const [grantsCampaign, setGrantsCampaign] = useState<{ campaign: CampaignSummary; ledger: CampaignLedger } | null>(null);

  const [name, setName] = useState("");
  const [rewardKind, setRewardKind] = useState<RewardKind>("fixed");
  const [recipientKind, setRecipientKind] = useState<RecipientKind>("recorder");
  const [fixedAmount, setFixedAmount] = useState("1");
  const [percentage, setPercentage] = useState("10");
  const [noImagePercentage, setNoImagePercentage] = useState("100");
  const [designatedUserId, setDesignatedUserId] = useState<number | null>(null);
  const [triggerType, setTriggerType] = useState<TriggerType>("income");
  const [backfillReward, setBackfillReward] = useState(false);
  const [adjustCampaign, setAdjustCampaign] = useState<{ campaign: CampaignSummary; ledger: CampaignLedger } | null>(null);
  const [adjustKind, setAdjustKind] = useState<RewardKind>("fixed");
  const [adjustFixed, setAdjustFixed] = useState("1");
  const [adjustPercentage, setAdjustPercentage] = useState("10");
  const [adjustNoImagePercentage, setAdjustNoImagePercentage] = useState("100");
  const [adjustRecipientKind, setAdjustRecipientKind] = useState<RecipientKind>("recorder");
  const [adjustDesignatedUserId, setAdjustDesignatedUserId] = useState<number | null>(null);
  const [adjustTriggerType, setAdjustTriggerType] = useState<TriggerType>("income");
  const [adjustBackfill, setAdjustBackfill] = useState(false);

  const ledgerQuery = trpc.ledgerCampaign.listLedgers.useQuery(
    { query: query.trim() || undefined },
    { enabled: isSuperAdmin },
  );
  const overviewQuery = trpc.ledgerCampaign.overview.useQuery(undefined, { enabled: isSuperAdmin });
  const ledgers = (ledgerQuery.data || []) as unknown as CampaignLedger[];
  const overview = overviewQuery.data as any;

  const detailQuery = trpc.ledgerCampaign.listForLedger.useQuery(
    { ledgerId: detailLedger?.ledgerId || 0 },
    { enabled: isSuperAdmin && !!detailLedger },
  );
  const detailCampaigns = (detailQuery.data || []) as unknown as CampaignSummary[];

  const membersQuery = trpc.ledgerCampaign.members.useQuery(
    { ledgerId: createLedger?.ledgerId || 0 },
    { enabled: isSuperAdmin && !!createLedger && recipientKind === "designated" },
  );
  const members = (membersQuery.data || []) as unknown as LedgerMember[];
  const adjustMembersQuery = trpc.ledgerCampaign.members.useQuery(
    { ledgerId: adjustCampaign?.ledger.ledgerId || 0 },
    { enabled: isSuperAdmin && !!adjustCampaign && adjustRecipientKind === "designated" },
  );
  const adjustMembers = (adjustMembersQuery.data || []) as unknown as LedgerMember[];

  const grantsQuery = trpc.ledgerCampaign.listGrants.useQuery(
    { campaignId: grantsCampaign?.campaign.id || 0, limit: 200 },
    { enabled: isSuperAdmin && !!grantsCampaign },
  );
  const grants = (grantsQuery.data || []) as unknown as RewardGrant[];

  const invalidate = () => {
    void utils.ledgerCampaign.listLedgers.invalidate();
    void utils.ledgerCampaign.overview.invalidate();
    if (detailLedger) void utils.ledgerCampaign.listForLedger.invalidate({ ledgerId: detailLedger.ledgerId });
    void (utils.ledger as any).list.invalidate();
  };

  const createMutation = trpc.ledgerCampaign.create.useMutation({
    onSuccess: (campaign: any) => {
      toast.success(`活动已创建：${campaign?.name || name}`);
      setCreateLedger(null);
      invalidate();
    },
    onError: (error) => toast.error(error.message),
  });

  const statusMutation = trpc.ledgerCampaign.setStatus.useMutation({
    onSuccess: (campaign: any) => {
      toast.success(
        campaign?.status === "paused"
          ? "活动已暂停，新账目不再发放奖励"
          : campaign?.status === "active"
            ? "活动已继续"
            : "活动已结束",
      );
      invalidate();
    },
    onError: (error) => toast.error(error.message),
  });

  const updateMutation = trpc.ledgerCampaign.update.useMutation({
    onSuccess: () => {
      toast.success("奖励设置已更新，只影响保存之后的新账目");
      setAdjustCampaign(null);
      invalidate();
    },
    onError: (error) => toast.error(error.message),
  });

  const summaryText = useMemo(() => {
    const base =
      rewardKind === "fixed"
        ? `每笔奖励 ${fixedAmount || "0"} U`
        : `每笔奖励账目金额的 ${percentage || "0"}%`;
    const recipient =
      recipientKind === "recorder" ? "记账人" : recipientKind === "designated" ? "指定成员" : "随机一名成员";
    const backfill = backfillReward ? "补登记历史日期也发奖励" : "仅登记当天有奖励，补登记旧日期不发";
    const imageRule =
      Number(noImagePercentage) >= 100
        ? "有无图片均按100%奖励"
        : Number(noImagePercentage) <= 0
          ? "仅上传图片的账目有奖励"
          : `有图片按100%奖励，无图片按${noImagePercentage || "0"}%奖励`;
    return `${base}，${imageRule}，发给${recipient}；${triggerType === "income" ? "仅收入账目" : "所有新账目"}触发；${backfill}。奖励实时进入全局钱包。`;
  }, [rewardKind, fixedAmount, percentage, noImagePercentage, recipientKind, triggerType, backfillReward]);

  const openCreate = (ledger: CampaignLedger) => {
    setCreateLedger(ledger);
    setName(`${ledger.ledgerName}奖励活动`);
    setRewardKind("fixed");
    setRecipientKind("recorder");
    setFixedAmount("1");
    setPercentage("10");
    setNoImagePercentage("100");
    setDesignatedUserId(null);
    setTriggerType("income");
    setBackfillReward(false);
  };

  const submitCreate = () => {
    if (!createLedger) return;
    const fixed = Number(fixedAmount);
    const pct = Number(percentage);
    if (!name.trim()) return toast.error("请填写活动名称");
    if (rewardKind === "fixed" && (!Number.isFinite(fixed) || fixed <= 0)) return toast.error("固定奖励必须大于0 U");
    if (rewardKind === "percentage" && (!Number.isFinite(pct) || pct <= 0 || pct > 100)) {
      return toast.error("百分比必须在0到100之间");
    }
    const noImagePct = Number(noImagePercentage);
    if (!Number.isFinite(noImagePct) || noImagePct < 0 || noImagePct > 100) {
      return toast.error("无图片奖励比例必须在0到100之间");
    }
    if (recipientKind === "designated" && !designatedUserId) return toast.error("请选择指定收款成员");
    createMutation.mutate({
      ledgerId: createLedger.ledgerId,
      name: name.trim(),
      rewardKind,
      recipientKind,
      fixedAmountUsdt: rewardKind === "fixed" ? fixed : null,
      percentage: rewardKind === "percentage" ? pct : null,
      noImagePercentage: noImagePct,
      designatedUserId: recipientKind === "designated" ? designatedUserId : null,
      triggerType,
      backfillReward,
    });
  };

  const openAdjust = (campaign: CampaignSummary, ledger: CampaignLedger) => {
    setAdjustCampaign({ campaign, ledger });
    setAdjustKind(campaign.rewardKind);
    setAdjustFixed(campaign.fixedAmountUsdt ? String(campaign.fixedAmountUsdt) : "1");
    setAdjustPercentage(campaign.percentage ? String(campaign.percentage) : "10");
    setAdjustNoImagePercentage(String(campaign.noImagePercentage ?? 100));
    setAdjustRecipientKind(campaign.recipientKind);
    setAdjustDesignatedUserId(campaign.designatedUserId);
    setAdjustTriggerType(campaign.triggerType);
    setAdjustBackfill(campaign.backfillReward);
  };

  const submitAdjust = () => {
    if (!adjustCampaign) return;
    const fixed = Number(adjustFixed);
    const pct = Number(adjustPercentage);
    if (adjustKind === "fixed" && (!Number.isFinite(fixed) || fixed <= 0)) return toast.error("固定奖励必须大于0 U");
    if (adjustKind === "percentage" && (!Number.isFinite(pct) || pct <= 0 || pct > 100)) {
      return toast.error("百分比必须在0到100之间");
    }
    const adjustNoImagePct = Number(adjustNoImagePercentage);
    if (!Number.isFinite(adjustNoImagePct) || adjustNoImagePct < 0 || adjustNoImagePct > 100) {
      return toast.error("无图片奖励比例必须在0到100之间");
    }
    if (adjustRecipientKind === "designated" && !adjustDesignatedUserId) {
      return toast.error("请选择指定收款成员");
    }
    updateMutation.mutate({
      campaignId: adjustCampaign.campaign.id,
      rewardKind: adjustKind,
      fixedAmountUsdt: adjustKind === "fixed" ? fixed : null,
      percentage: adjustKind === "percentage" ? pct : null,
      noImagePercentage: adjustNoImagePct,
      recipientKind: adjustRecipientKind,
      designatedUserId: adjustRecipientKind === "designated" ? adjustDesignatedUserId : null,
      triggerType: adjustTriggerType,
      backfillReward: adjustBackfill,
    });
  };

  const changeStatus = (campaign: CampaignSummary, status: CampaignStatus) => {
    if (status === "ended" && !window.confirm(`确定结束「${campaign.name}」吗？结束后不能再继续，历史奖励保留。`)) return;
    statusMutation.mutate({ campaignId: campaign.id, status });
  };

  if (me === undefined) {
    return (
      <div className="min-h-screen bg-[#FAF3ED] flex items-center justify-center px-6">
        <div className="text-center text-sm text-gray-500">
          <Gift className="w-9 h-9 text-[#D4A017] mx-auto mb-3 animate-pulse" />
          正在加载活动管理...
        </div>
      </div>
    );
  }

  if (!isSuperAdmin) {
    return (
      <div className="min-h-screen bg-[#FAF3ED] flex items-center justify-center px-6">
        <div className="bg-white rounded-2xl shadow-sm p-6 text-center max-w-sm">
          <Gift className="w-10 h-10 text-[#D4A017] mx-auto mb-3" />
          <h1 className="text-lg font-semibold text-[#222222]">仅超级管理员可管理账本活动</h1>
          <p className="text-sm text-gray-500 mt-2">活动奖励会直接进入用户钱包，需要超级管理员权限。</p>
          <Button className="mt-4 bg-[#D32F2F] hover:bg-[#B71C1C]" onClick={() => setLocation("/ledger/list")}>
            返回账本列表
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF3ED] pb-24 max-w-md mx-auto relative shadow-2xl">
      <div className="bg-white shadow-sm sticky top-0 z-30">
        <div className="px-4 py-3 flex items-center">
          <Link href="/ledger/list">
            <button className="p-2 -ml-2 hover:bg-gray-100 rounded-lg transition-colors" aria-label="返回账本列表">
              <ArrowLeft className="w-6 h-6 text-[#222222]" />
            </button>
          </Link>
          <div className="flex-1 text-center">
            <h1 className="text-lg font-medium text-[#222222]">账本活动</h1>
            <p className="text-[10px] text-gray-400">奖励实时进入全局钱包</p>
          </div>
          <div className="w-8" />
        </div>
      </div>

      <div className="px-4 pt-4 space-y-4">
        <div className="grid grid-cols-3 gap-2">
          <div className="bg-white rounded-2xl p-3 shadow-sm">
            <p className="text-[10px] text-gray-400">活动账本</p>
            <p className="text-xl font-bold text-[#222222] mt-1">{Number(overview?.activeLedgerCount || 0)}</p>
            <p className="text-[10px] text-gray-400 mt-0.5">个进行中</p>
          </div>
          <div className="bg-white rounded-2xl p-3 shadow-sm">
            <p className="text-[10px] text-gray-400">累计发放</p>
            <p className="text-xl font-bold text-[#D4A017] mt-1">{formatU(overview?.totalRewardedUsdt)}</p>
            <p className="text-[10px] text-gray-400 mt-0.5">U</p>
          </div>
          <div className="bg-white rounded-2xl p-3 shadow-sm">
            <p className="text-[10px] text-gray-400">今日发放</p>
            <p className="text-xl font-bold text-[#D32F2F] mt-1">{formatU(overview?.todayRewardedUsdt)}</p>
            <p className="text-[10px] text-gray-400 mt-0.5">U</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="bg-white rounded-2xl p-3 shadow-sm">
            <p className="text-[10px] text-gray-400">累计扣回</p>
            <p className="text-lg font-bold text-[#D32F2F] mt-1">{formatU(overview?.totalClawedBackUsdt)} U</p>
          </div>
          <div className="bg-white rounded-2xl p-3 shadow-sm">
            <p className="text-[10px] text-gray-400">待抵扣欠款</p>
            <p className="text-lg font-bold text-[#9B7A3A] mt-1">{formatU(overview?.outstandingDebtUsdt)} U</p>
          </div>
        </div>

        <div className="bg-gradient-to-r from-[#FFF8E8] to-[#FFFDF7] border border-[#F0D9A8] rounded-2xl p-4">
          <div className="flex items-start gap-2.5">
            <Sparkles className="w-4 h-4 text-[#D4A017] mt-0.5 flex-shrink-0" />
            <div className="text-xs text-[#7A5B20] leading-relaxed">
              <p className="font-semibold text-[#5C4312] mb-1">活动规则</p>
              <p>每个账本同一时间只能有一个进行中的活动。新账目保存后立即计算奖励并写入收款人的全局钱包可用余额；待审批账目在全部审批通过后发放。</p>
              <p className="mt-1">同一账目只奖励一次；编辑账目不会再次发奖。删除账目或编辑时覆盖旧账目会扣回原奖励；钱包余额不足时只扣现有余额，剩余记待抵扣欠款，后续奖励优先抵扣。</p>
              <p className="mt-1">活动进行中可以调整金额、收款人、触发规则或暂停、结束；所有参数修改只影响保存之后的新账目，历史奖励不会重算。</p>
            </div>
          </div>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索账本名称、账本编号或所有者"
            className="h-10 pl-9 bg-white border-0 shadow-sm rounded-xl"
          />
        </div>

        {ledgerQuery.isLoading ? (
          <div className="bg-white rounded-2xl p-8 shadow-sm text-center text-sm text-gray-500">加载中...</div>
        ) : ledgers.length === 0 ? (
          <div className="bg-white rounded-2xl p-8 shadow-sm text-center">
            <Gift className="w-8 h-8 text-gray-300 mx-auto mb-2" />
            <p className="text-sm text-gray-500">没有找到可配置活动的账本</p>
          </div>
        ) : (
          <div className="space-y-3">
            {ledgers.map((ledger) => {
              const campaign = ledger.activeCampaign;
              const campaignActive = campaign?.status === "active";
              return (
                <div key={ledger.ledgerId} className="bg-white rounded-2xl shadow-sm overflow-hidden">
                  <div className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <Gift className="w-4 h-4 text-[#D4A017] flex-shrink-0" />
                          <h3 className="font-semibold text-[#222222] truncate">{ledger.ledgerName}</h3>
                          <span className="text-[10px] text-gray-400 flex-shrink-0">#{ledger.ledgerId}</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#FAF3ED] text-[#9B7A3A] flex-shrink-0">
                            {TYPE_LABELS[ledger.ledgerType] || ledger.ledgerType || "账本"}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 mt-1.5 text-[11px] text-gray-400">
                          <span className="flex items-center gap-1"><Users className="w-3 h-3" />{ledger.memberCount}人</span>
                          <span>·</span>
                          <span>{ledger.recordCount}条账目</span>
                          <span>·</span>
                          <span className="truncate">所有者 {ledger.ownerName || ledger.ownerUsername || `#${ledger.ownerId}`}</span>
                        </div>
                      </div>
                      <button
                        className="text-gray-300 hover:text-gray-500 p-1"
                        onClick={() => setDetailLedger(ledger)}
                        title="活动历史"
                      >
                        <ChevronRight className="w-5 h-5" />
                      </button>
                    </div>

                    {campaign ? (
                      <div className={`mt-3 rounded-xl border p-3 ${campaignActive ? "bg-[#FFF8E8] border-[#F0D9A8]" : "bg-[#FAF7F4] border-gray-200"}`}>
                        <div className="flex items-center justify-between gap-2">
                          <span className={`inline-flex items-center gap-1 text-[11px] font-medium ${campaignActive ? "text-[#9B7A3A]" : "text-gray-500"}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${campaignActive ? "bg-[#D4A017] animate-pulse" : "bg-gray-400"}`} />
                            {campaignActive ? "活动中" : "已暂停"}
                          </span>
                          <span className="text-[11px] text-[#9B7A3A] font-semibold">
                            已发 {formatU(campaign.totalRewardedUsdt)} U · {campaign.grantCount}笔
                          </span>
                        </div>
                        <p className="text-sm font-medium text-[#5C4312] mt-1.5 truncate">{campaign.name}</p>
                        <p className="text-[11px] text-[#7A5B20] mt-0.5 leading-relaxed">{rewardRuleText(campaign)}</p>
                        {(Number(campaign.totalClawedBackUsdt) > 0 || Number(campaign.outstandingDebtUsdt) > 0) && (
                          <p className="text-[10px] text-gray-500 mt-1">
                            已扣回 {formatU(campaign.totalClawedBackUsdt)} U
                            {Number(campaign.outstandingDebtUsdt) > 0
                              ? ` · 待抵扣 ${formatU(campaign.outstandingDebtUsdt)} U`
                              : ""}
                            {" · "}净奖励 {formatU(campaign.netRewardedUsdt)} U
                          </p>
                        )}
                        <div className="grid grid-cols-2 gap-2 mt-3">
                          {campaignActive ? (
                            <button
                              className="flex-1 h-8 rounded-lg bg-white/80 text-[#7A5B20] text-xs font-medium flex items-center justify-center gap-1"
                              onClick={() => changeStatus(campaign, "paused")}
                              disabled={statusMutation.isPending}
                            >
                              <CirclePause className="w-3.5 h-3.5" />暂停
                            </button>
                          ) : (
                            <button
                              className="flex-1 h-8 rounded-lg bg-white/80 text-[#7A5B20] text-xs font-medium flex items-center justify-center gap-1"
                              onClick={() => changeStatus(campaign, "active")}
                              disabled={statusMutation.isPending}
                            >
                              <Play className="w-3.5 h-3.5" />继续
                            </button>
                          )}
                          <button
                            className="flex-1 h-8 rounded-lg bg-white/80 text-[#7A5B20] text-xs font-medium flex items-center justify-center gap-1"
                            onClick={() => setGrantsCampaign({ campaign, ledger })}
                          >
                            <History className="w-3.5 h-3.5" />奖励记录
                          </button>
                          <button
                            className="flex-1 h-8 rounded-lg bg-white/80 text-[#7A5B20] text-xs font-medium flex items-center justify-center gap-1"
                            onClick={() => openAdjust(campaign, ledger)}
                          >
                            <Settings2 className="w-3.5 h-3.5" />调整
                          </button>
                          <button
                            className="flex-1 h-8 rounded-lg bg-[#D4A017] text-white text-xs font-medium flex items-center justify-center gap-1"
                            onClick={() => changeStatus(campaign, "ended")}
                            disabled={statusMutation.isPending}
                          >
                            <Check className="w-3.5 h-3.5" />结束
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-[#FAF7F4] p-3">
                        <div>
                          <p className="text-xs font-medium text-gray-600">未参加活动</p>
                          <p className="text-[10px] text-gray-400 mt-0.5">添加活动后，新账目会按规则奖励到钱包</p>
                        </div>
                        <Button
                          size="sm"
                          className="h-8 rounded-lg bg-[#D32F2F] hover:bg-[#B71C1C] text-xs flex-shrink-0"
                          onClick={() => openCreate(ledger)}
                        >
                          <Gift className="w-3.5 h-3.5 mr-1" />添加活动
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 创建活动 */}
      <Dialog open={!!createLedger} onOpenChange={(open) => { if (!open) setCreateLedger(null); }}>
        <DialogContent className="max-w-md max-h-[92vh] overflow-y-auto p-0 gap-0">
          <DialogHeader className="px-4 pt-4 pb-3 border-b border-gray-100">
            <DialogTitle className="text-base">为「{createLedger?.ledgerName}」添加活动</DialogTitle>
          </DialogHeader>
          <div className="px-4 py-4 space-y-4">
            <div>
              <label className="text-xs font-medium text-gray-600 mb-1.5 block">活动名称</label>
              <Input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} placeholder="例如：11月记账奖励" />
            </div>

            <div>
              <label className="text-xs font-medium text-gray-600 mb-1.5 block">奖励方式</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  className={`h-10 rounded-xl text-xs font-medium border ${rewardKind === "fixed" ? "border-[#D32F2F] bg-[#FFF5F5] text-[#D32F2F]" : "border-gray-200 text-gray-500"}`}
                  onClick={() => setRewardKind("fixed")}
                >
                  固定 U
                </button>
                <button
                  className={`h-10 rounded-xl text-xs font-medium border ${rewardKind === "percentage" ? "border-[#D32F2F] bg-[#FFF5F5] text-[#D32F2F]" : "border-gray-200 text-gray-500"}`}
                  onClick={() => setRewardKind("percentage")}
                >
                  收入金额百分比
                </button>
              </div>
            </div>

            {rewardKind === "fixed" ? (
              <div>
                <label className="text-xs font-medium text-gray-600 mb-1.5 block">每笔固定奖励（U）</label>
                <Input type="number" min="0" step="0.00000001" value={fixedAmount} onChange={(event) => setFixedAmount(event.target.value)} />
              </div>
            ) : (
              <div>
                <label className="text-xs font-medium text-gray-600 mb-1.5 block">奖励比例（账目金额的 %）</label>
                <Input type="number" min="0" max="100" step="0.0001" value={percentage} onChange={(event) => setPercentage(event.target.value)} />
                <p className="text-[10px] text-gray-400 mt-1">例如收入 1000 元、比例 10%，奖励 100 U。</p>
              </div>
            )}

            <div className="rounded-xl border border-gray-200 bg-white p-3 space-y-3">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-lg bg-[#FFF5F5] flex items-center justify-center flex-shrink-0">
                  <ImagePlus className="w-4 h-4 text-[#D32F2F]" />
                </span>
                <div>
                  <p className="text-xs font-medium text-gray-700">图片奖励条件</p>
                  <p className="text-[10px] text-gray-400 mt-0.5">上传图片的账目按 100% 发放</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <label className="text-xs text-gray-600 flex-1">无图片账目奖励比例</label>
                <div className="relative w-28 flex-shrink-0">
                  <Input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={noImagePercentage}
                    onChange={(event) => setNoImagePercentage(event.target.value)}
                    className="h-9 pr-8 text-right"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400">%</span>
                </div>
              </div>
              <p className="text-[10px] text-gray-400 leading-relaxed">
                未上传图片的账目按此比例发放；填 100 表示有无图片规则相同，填 0 表示无图不发。修改只影响保存之后的新账目。
              </p>
            </div>

            <div>
              <label className="text-xs font-medium text-gray-600 mb-1.5 block">发放给谁</label>
              <div className="grid grid-cols-3 gap-2">
                {([
                  ["recorder", "记账人"],
                  ["designated", "指定成员"],
                  ["random", "随机成员"],
                ] as const).map(([value, label]) => (
                  <button
                    key={value}
                    className={`h-9 rounded-xl text-[11px] font-medium border ${recipientKind === value ? "border-[#D32F2F] bg-[#FFF5F5] text-[#D32F2F]" : "border-gray-200 text-gray-500"}`}
                    onClick={() => setRecipientKind(value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {recipientKind === "designated" && (
              <div>
                <label className="text-xs font-medium text-gray-600 mb-1.5 block">指定收款成员</label>
                <select
                  className="w-full h-10 rounded-xl border border-gray-200 bg-white px-3 text-sm"
                  value={designatedUserId || ""}
                  onChange={(event) => setDesignatedUserId(event.target.value ? Number(event.target.value) : null)}
                >
                  <option value="">请选择账本真实成员</option>
                  {members.map((member) => (
                    <option key={member.userId} value={member.userId}>
                      {member.name || member.nickname || member.username || `用户#${member.userId}`}
                    </option>
                  ))}
                </select>
                {membersQuery.isLoading && <p className="text-[10px] text-gray-400 mt-1">加载成员...</p>}
              </div>
            )}

            <div>
              <label className="text-xs font-medium text-gray-600 mb-1.5 block">触发账目</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  className={`h-9 rounded-xl text-[11px] font-medium border ${triggerType === "income" ? "border-[#D32F2F] bg-[#FFF5F5] text-[#D32F2F]" : "border-gray-200 text-gray-500"}`}
                  onClick={() => setTriggerType("income")}
                >
                  仅收入账目
                </button>
                <button
                  className={`h-9 rounded-xl text-[11px] font-medium border ${triggerType === "all" ? "border-[#D32F2F] bg-[#FFF5F5] text-[#D32F2F]" : "border-gray-200 text-gray-500"}`}
                  onClick={() => setTriggerType("all")}
                >
                  所有新账目
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setBackfillReward((value) => !value)}
              className={`w-full rounded-xl border p-3 text-left ${backfillReward ? "border-[#D4A017] bg-[#FFF8E8]" : "border-gray-200 bg-white"}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-gray-700">补登记账目也发奖励</p>
                  <p className="text-[10px] text-gray-400 mt-1 leading-relaxed">
                    关闭时只有登记日期为今天的账目有奖励，补登记旧日期不发；未来日期始终不发。
                  </p>
                </div>
                <span className={`mt-0.5 w-9 h-5 rounded-full p-0.5 flex-shrink-0 transition-colors ${backfillReward ? "bg-[#D4A017]" : "bg-gray-300"}`}>
                  <span className={`block w-4 h-4 rounded-full bg-white transition-transform ${backfillReward ? "translate-x-4" : ""}`} />
                </span>
              </div>
            </button>

            <div className="rounded-xl bg-[#FAF7F4] p-3 text-[11px] text-gray-500 leading-relaxed">
              {summaryText}
              {recipientKind === "random" && <p className="mt-1 text-[#D4A017]">随机发放包含记账人本人；每次只随机选一名真实成员。</p>}
            </div>

            <Button
              className="w-full h-11 rounded-xl bg-[#D32F2F] hover:bg-[#B71C1C]"
              onClick={submitCreate}
              disabled={createMutation.isPending}
            >
              {createMutation.isPending ? "创建中..." : "创建活动"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* 调整奖励 */}
      <Dialog open={!!adjustCampaign} onOpenChange={(open) => { if (!open) setAdjustCampaign(null); }}>
        <DialogContent className="max-w-md max-h-[92vh] overflow-y-auto p-0 gap-0">
          <DialogHeader className="px-4 pt-4 pb-3 border-b border-gray-100">
            <DialogTitle className="text-base">调整「{adjustCampaign?.campaign.name}」</DialogTitle>
          </DialogHeader>
          <div className="px-4 py-4 space-y-4">
            <div className="rounded-xl bg-[#FAF7F4] p-3 text-[11px] text-gray-500 leading-relaxed">
              <p>已发 {formatU(adjustCampaign?.campaign.totalRewardedUsdt)} U · 已扣回 {formatU(adjustCampaign?.campaign.totalClawedBackUsdt)} U</p>
              <p className="mt-1">待抵扣欠款 {formatU(adjustCampaign?.campaign.outstandingDebtUsdt)} U · 净奖励 {formatU(adjustCampaign?.campaign.netRewardedUsdt)} U</p>
            </div>

            <div>
              <label className="text-xs font-medium text-gray-600 mb-1.5 block">奖励方式</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  className={`h-10 rounded-xl text-xs font-medium border ${adjustKind === "fixed" ? "border-[#D32F2F] bg-[#FFF5F5] text-[#D32F2F]" : "border-gray-200 text-gray-500"}`}
                  onClick={() => setAdjustKind("fixed")}
                >
                  固定 U
                </button>
                <button
                  className={`h-10 rounded-xl text-xs font-medium border ${adjustKind === "percentage" ? "border-[#D32F2F] bg-[#FFF5F5] text-[#D32F2F]" : "border-gray-200 text-gray-500"}`}
                  onClick={() => setAdjustKind("percentage")}
                >
                  收入金额百分比
                </button>
              </div>
            </div>

            {adjustKind === "fixed" ? (
              <div>
                <label className="text-xs font-medium text-gray-600 mb-1.5 block">每笔固定奖励（U）</label>
                <Input type="number" min="0" step="0.00000001" value={adjustFixed} onChange={(event) => setAdjustFixed(event.target.value)} />
              </div>
            ) : (
              <div>
                <label className="text-xs font-medium text-gray-600 mb-1.5 block">奖励比例（账目金额的 %）</label>
                <Input type="number" min="0" max="100" step="0.0001" value={adjustPercentage} onChange={(event) => setAdjustPercentage(event.target.value)} />
              </div>
            )}

            <div className="rounded-xl border border-gray-200 bg-white p-3 space-y-3">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-lg bg-[#FFF5F5] flex items-center justify-center flex-shrink-0">
                  <ImagePlus className="w-4 h-4 text-[#D32F2F]" />
                </span>
                <div>
                  <p className="text-xs font-medium text-gray-700">图片奖励条件</p>
                  <p className="text-[10px] text-gray-400 mt-0.5">上传图片的账目按 100% 发放</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <label className="text-xs text-gray-600 flex-1">无图片账目奖励比例</label>
                <div className="relative w-28 flex-shrink-0">
                  <Input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={adjustNoImagePercentage}
                    onChange={(event) => setAdjustNoImagePercentage(event.target.value)}
                    className="h-9 pr-8 text-right"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400">%</span>
                </div>
              </div>
              <p className="text-[10px] text-gray-400 leading-relaxed">
                有图 100%，无图按此比例。修改立即对新账目生效，已经发放的历史奖励不变。
              </p>
            </div>

            <div>
              <label className="text-xs font-medium text-gray-600 mb-1.5 block">发放给谁</label>
              <div className="grid grid-cols-3 gap-2">
                {([
                  ["recorder", "记账人"],
                  ["designated", "指定成员"],
                  ["random", "随机成员"],
                ] as const).map(([value, label]) => (
                  <button
                    key={value}
                    className={`h-9 rounded-xl text-[11px] font-medium border ${adjustRecipientKind === value ? "border-[#D32F2F] bg-[#FFF5F5] text-[#D32F2F]" : "border-gray-200 text-gray-500"}`}
                    onClick={() => setAdjustRecipientKind(value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {adjustRecipientKind === "designated" && (
              <div>
                <label className="text-xs font-medium text-gray-600 mb-1.5 block">指定收款成员</label>
                <select
                  className="w-full h-10 rounded-xl border border-gray-200 bg-white px-3 text-sm"
                  value={adjustDesignatedUserId || ""}
                  onChange={(event) => setAdjustDesignatedUserId(event.target.value ? Number(event.target.value) : null)}
                >
                  <option value="">请选择账本真实成员</option>
                  {adjustMembers.map((member) => (
                    <option key={member.userId} value={member.userId}>
                      {member.name || member.nickname || member.username || `用户#${member.userId}`}
                    </option>
                  ))}
                </select>
                {adjustMembersQuery.isLoading && <p className="text-[10px] text-gray-400 mt-1">加载成员...</p>}
              </div>
            )}

            <div>
              <label className="text-xs font-medium text-gray-600 mb-1.5 block">触发账目</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  className={`h-9 rounded-xl text-[11px] font-medium border ${adjustTriggerType === "income" ? "border-[#D32F2F] bg-[#FFF5F5] text-[#D32F2F]" : "border-gray-200 text-gray-500"}`}
                  onClick={() => setAdjustTriggerType("income")}
                >
                  仅收入账目
                </button>
                <button
                  className={`h-9 rounded-xl text-[11px] font-medium border ${adjustTriggerType === "all" ? "border-[#D32F2F] bg-[#FFF5F5] text-[#D32F2F]" : "border-gray-200 text-gray-500"}`}
                  onClick={() => setAdjustTriggerType("all")}
                >
                  所有新账目
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setAdjustBackfill((value) => !value)}
              className={`w-full rounded-xl border p-3 text-left ${adjustBackfill ? "border-[#D4A017] bg-[#FFF8E8]" : "border-gray-200 bg-white"}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-gray-700">补登记账目也发奖励</p>
                  <p className="text-[10px] text-gray-400 mt-1">关闭时只有登记当天的账目有奖励。</p>
                </div>
                <span className={`mt-0.5 w-9 h-5 rounded-full p-0.5 flex-shrink-0 transition-colors ${adjustBackfill ? "bg-[#D4A017]" : "bg-gray-300"}`}>
                  <span className={`block w-4 h-4 rounded-full bg-white transition-transform ${adjustBackfill ? "translate-x-4" : ""}`} />
                </span>
              </div>
            </button>

            <div className="rounded-xl border border-[#F0D9A8] bg-[#FFF8E8] p-3 text-[11px] text-[#7A5B20] leading-relaxed">
              <p className="font-semibold text-[#5C4312]">修改只影响之后</p>
              <p className="mt-1">保存后，新账目按新规则计算；已经发放的历史奖励不会重算、补发或扣回。需要停止发放时可直接暂停或结束活动。</p>
            </div>

            <Button
              className="w-full h-11 rounded-xl bg-[#D32F2F] hover:bg-[#B71C1C]"
              onClick={submitAdjust}
              disabled={updateMutation.isPending}
            >
              {updateMutation.isPending ? "保存中..." : "保存奖励设置"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* 活动历史 */}
      <Dialog open={!!detailLedger} onOpenChange={(open) => { if (!open) setDetailLedger(null); }}>
        <DialogContent className="max-w-md max-h-[88vh] overflow-y-auto p-0 gap-0">
          <DialogHeader className="px-4 pt-4 pb-3 border-b border-gray-100">
            <DialogTitle className="text-base">「{detailLedger?.ledgerName}」活动记录</DialogTitle>
          </DialogHeader>
          <div className="px-4 py-4 space-y-3">
            {detailQuery.isLoading ? (
              <p className="text-sm text-gray-500 text-center py-6">加载中...</p>
            ) : detailCampaigns.length === 0 ? (
              <p className="text-sm text-gray-500 text-center py-6">还没有活动记录</p>
            ) : (
              detailCampaigns.map((campaign) => (
                <div key={campaign.id} className="rounded-xl border border-gray-100 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium text-[#222222] truncate">{campaign.name}</p>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded flex-shrink-0 ${campaign.status === "active" ? "bg-[#FFF8E8] text-[#9B7A3A]" : campaign.status === "paused" ? "bg-gray-100 text-gray-500" : "bg-gray-100 text-gray-400"}`}>
                      {campaign.status === "active" ? "进行中" : campaign.status === "paused" ? "已暂停" : "已结束"}
                    </span>
                  </div>
                  <p className="text-[11px] text-gray-500 mt-1 leading-relaxed">{rewardRuleText(campaign)}</p>
                  <div className="flex items-center justify-between mt-2">
                    <span className="text-[11px] text-[#D4A017] font-medium">已发 {formatU(campaign.totalRewardedUsdt)} U · {campaign.grantCount}笔</span>
                    <div className="flex items-center gap-2">
                      {campaign.status === "active" && (
                        <button className="text-[11px] text-gray-500" onClick={() => changeStatus(campaign, "paused")}>暂停</button>
                      )}
                      {campaign.status === "paused" && (
                        <button className="text-[11px] text-[#D32F2F]" onClick={() => changeStatus(campaign, "active")}>继续</button>
                      )}
                      {campaign.status !== "ended" && (
                        <button className="text-[11px] text-gray-400" onClick={() => changeStatus(campaign, "ended")}>结束</button>
                      )}
                      {campaign.status !== "ended" && (
                        <button className="text-[11px] text-[#7A5B20]" onClick={() => openAdjust(campaign, detailLedger!)}>调整</button>
                      )}
                      <button className="text-[11px] text-[#D4A017]" onClick={() => setGrantsCampaign({ campaign, ledger: detailLedger! })}>明细</button>
                    </div>
                  </div>
                  {(Number(campaign.totalClawedBackUsdt) > 0 || Number(campaign.outstandingDebtUsdt) > 0) && (
                    <p className="text-[10px] text-gray-400 mt-1">
                      已扣回 {formatU(campaign.totalClawedBackUsdt)} U
                      {Number(campaign.outstandingDebtUsdt) > 0 ? ` · 待抵扣 ${formatU(campaign.outstandingDebtUsdt)} U` : ""}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* 奖励明细 */}
      <Dialog open={!!grantsCampaign} onOpenChange={(open) => { if (!open) setGrantsCampaign(null); }}>
        <DialogContent className="max-w-md max-h-[88vh] overflow-y-auto p-0 gap-0">
          <DialogHeader className="px-4 pt-4 pb-3 border-b border-gray-100">
            <DialogTitle className="text-base">奖励明细</DialogTitle>
          </DialogHeader>
          <div className="px-4 py-4">
            <div className="rounded-xl bg-[#FFF8E8] p-3 mb-3">
              <p className="text-sm font-medium text-[#5C4312]">{grantsCampaign?.campaign.name}</p>
              <p className="text-[11px] text-[#7A5B20] mt-1">{grantsCampaign ? rewardRuleText(grantsCampaign.campaign) : ""}</p>
              <p className="text-[11px] text-[#D4A017] mt-1 font-semibold">累计 {formatU(grantsCampaign?.campaign.totalRewardedUsdt)} U</p>
            </div>
            {grantsQuery.isLoading ? (
              <p className="text-sm text-gray-500 text-center py-6">加载中...</p>
            ) : grants.length === 0 ? (
              <p className="text-sm text-gray-500 text-center py-6">还没有发放记录</p>
            ) : (
              <div className="space-y-2">
                {grants.map((grant) => (
                  <div key={grant.id} className="flex items-start justify-between gap-2 rounded-xl border border-gray-100 p-3">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#222222]">账目 #{grant.recordId} · 记账人 {grant.sourceUserName}</p>
                      <p className="text-[10px] text-gray-400 mt-0.5">发给 {grant.recipientUserName}</p>
                      <p className="text-[10px] text-gray-500 mt-0.5">
                        应得 {formatU(grant.adjustedRewardUsdt)} U · 入钱包 {formatU(grant.walletCreditUsdt)} U
                        {Number(grant.offsetUsdt) > 0 ? ` · 抵扣 ${formatU(grant.offsetUsdt)} U` : ""}
                      </p>
                      {Number(grant.clawedBackUsdt) > 0 && (
                        <p className="text-[10px] text-[var(--brand-red)] mt-0.5">
                          已扣回 {formatU(grant.clawedBackUsdt)} U{grant.status === "reversed" ? " · 已全部扣回" : " · 部分扣回"}
                        </p>
                      )}
                      <p className="text-[10px] text-gray-300 mt-0.5">{formatDateTime(grant.createdAt)}</p>
                    </div>
                    <span className="text-sm font-semibold text-[#D4A017] flex-shrink-0">+{formatU(grant.walletCreditUsdt)} U</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <div className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-white/90 backdrop-blur border-t border-gray-100 px-4 py-3">
        <div className="flex items-center justify-center gap-1.5 text-[11px] text-gray-400">
          <Wallet className="w-3.5 h-3.5" />
          奖励写入全局钱包 · 与转账、提现、钱包明细共用同一余额
        </div>
      </div>
    </div>
  );
}
