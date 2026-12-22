/**
 * 奢贝美容院 - 我的客户
 * 显示邀请的客户列表，可管理积分（加/减/记录）、消费卡（增删改）、消费次数（增删改），优惠券功能预留
 * 路径: /beauty/clients
 */
import { useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import {
  Plus, Minus, History, Gift, Search, Star, Share2, Copy,
  CreditCard, CheckCircle, Calendar, Edit2, Trash2
} from "lucide-react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BEAUTY_UI, BeautyPrimaryButton, BeautyShopTopBar } from "./beauty-shop-ui";

// 卡类型配置
const CARD_TYPES = [
  { value: 'monthly', label: '月卡', days: 30 },
  { value: 'quarterly', label: '季卡', days: 90 },
  { value: 'semiannual', label: '半年卡', days: 180 },
  { value: 'annual', label: '年卡', days: 365 },
] as const;

type CardType = typeof CARD_TYPES[number]['value'];
type CardDialogMode = 'add' | 'edit' | 'manage';

// 积分管理弹窗的三个tab
type PointsTab = 'add' | 'subtract' | 'log';

// 消费次数管理弹窗的两个tab
type VisitTab = 'add' | 'log';

const fieldClass = "h-10 w-full min-w-0 rounded-none border bg-transparent px-3 py-1 text-[13px] shadow-none outline-none transition-colors focus:ring-0 placeholder:text-inherit placeholder:opacity-50";
const fieldStyle = { borderColor: BEAUTY_UI.line, background: BEAUTY_UI.surface, color: BEAUTY_UI.ink, accentColor: BEAUTY_UI.accent };
const dialogStyle = { borderColor: BEAUTY_UI.line, background: BEAUTY_UI.surface, color: BEAUTY_UI.ink };
const dialogClass = "max-w-lg max-h-[90dvh] overflow-y-auto gap-0 rounded-none border p-0 shadow-none focus:outline-none [&_[data-slot=dialog-close]]:rounded-none [&_[data-slot=dialog-close]]:focus:ring-0 [&_[data-slot=dialog-close]]:focus:ring-offset-0";
const cancelClass = "flex h-10 flex-1 items-center justify-center border text-[13px] transition-opacity active:opacity-70 disabled:opacity-50";
const smallButtonClass = "flex h-10 flex-1 items-center justify-center gap-1.5 border text-[12px] transition-opacity active:opacity-70 disabled:opacity-50";

function dialogTabStyle(active: boolean) {
  return {
    color: active ? BEAUTY_UI.ink : BEAUTY_UI.sub,
    background: BEAUTY_UI.surface,
    borderColor: active ? BEAUTY_UI.ink : "transparent",
    fontWeight: active ? 600 : 400,
  };
}

function getDaysUntilExpiry(endDate: string): number {
  const end = new Date(endDate);
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  end.setHours(0, 0, 0, 0);
  return Math.ceil((end.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

function getCardLabel(cardType: string): string {
  return CARD_TYPES.find(c => c.value === cardType)?.label ?? cardType;
}

export default function BeautyClients() {
  const [, navigate] = useLocation();
  const searchInput = useRef<HTMLInputElement>(null);
  const [searchTerm, setSearchTerm] = useState("");

  // ===== 积分管理弹窗（三tab合一） =====
  const [pointsDialog, setPointsDialog] = useState(false);
  const [pointsTab, setPointsTab] = useState<PointsTab>('add');
  const [pointsUserId, setPointsUserId] = useState<number | null>(null);
  const [pointsUserName, setPointsUserName] = useState("");
  const [pointsAmount, setPointsAmount] = useState("");
  const [pointsRemark, setPointsRemark] = useState("");

  // ===== 消费卡管理弹窗 =====
  const [cardDialog, setCardDialog] = useState(false);
  const [cardDialogMode, setCardDialogMode] = useState<CardDialogMode>('add');
  const [cardUserId, setCardUserId] = useState<number | null>(null);
  const [cardUserName, setCardUserName] = useState("");
  const [editCardId, setEditCardId] = useState<number | null>(null);
  const [selectedCardType, setSelectedCardType] = useState<CardType>('monthly');
  const [cardStartDate, setCardStartDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [cardRemark, setCardRemark] = useState("");
  const [deleteCardConfirmDialog, setDeleteCardConfirmDialog] = useState(false);
  const [deleteCardId, setDeleteCardId] = useState<number | null>(null);

  // ===== 消费次数管理弹窗（两tab合一） =====
  const [visitDialog, setVisitDialog] = useState(false);
  const [visitTab, setVisitTab] = useState<VisitTab>('add');
  const [visitUserId, setVisitUserId] = useState<number | null>(null);
  const [visitUserName, setVisitUserName] = useState("");
  const [visitDate, setVisitDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [visitRemark, setVisitRemark] = useState("");
  // 编辑消费记录
  const [editVisitId, setEditVisitId] = useState<number | null>(null);
  const [editVisitDate, setEditVisitDate] = useState("");
  const [editVisitRemark, setEditVisitRemark] = useState("");
  const [editVisitDialog, setEditVisitDialog] = useState(false);
  const [deleteVisitConfirmDialog, setDeleteVisitConfirmDialog] = useState(false);
  const [deleteVisitId, setDeleteVisitId] = useState<number | null>(null);

  // ===== 分享弹窗 =====
  const [shareDialog, setShareDialog] = useState(false);

  // ===== 查询 =====
  const clientsQuery = trpc.beauty.points.getMyClients.useQuery(undefined, {
    refetchOnMount: 'always',
  });

  const clientIds = useMemo(() => (clientsQuery.data ?? []).map(c => c.id), [clientsQuery.data]);

  const cardsQuery = trpc.beauty.card.getClientsCards.useQuery(
    { userIds: clientIds },
    { enabled: clientIds.length > 0, refetchOnMount: 'always' }
  );

  const visitCountQuery = trpc.beauty.visit.getClientsVisitCount.useQuery(
    { userIds: clientIds },
    { enabled: clientIds.length > 0, refetchOnMount: 'always' }
  );

  // 积分日志（在积分管理弹窗的记录tab中使用）
  const logQuery = trpc.beauty.points.getPointsLog.useQuery(
    { userId: pointsUserId! },
    { enabled: pointsDialog && pointsTab === 'log' && !!pointsUserId }
  );

  // 消费次数日志（在消费次数管理弹窗的记录tab中使用）
  const visitLogQuery = trpc.beauty.visit.getVisitLog.useQuery(
    { userId: visitUserId! },
    { enabled: visitDialog && visitTab === 'log' && !!visitUserId }
  );

  // 邀请信息
  const inviteInfoQuery = trpc.invite.getMyInviteInfo.useQuery(undefined, {
    enabled: shareDialog,
  });
  const qrCodeQuery = trpc.invite.generateQRCode.useQuery(
    { inviteCode: inviteInfoQuery.data?.inviteCode || "" },
    { enabled: shareDialog && !!inviteInfoQuery.data?.inviteCode }
  );

  // ===== Mutations =====
  const adjustMutation = trpc.beauty.points.adjustPoints.useMutation({
    onSuccess: (data) => {
      const type = pointsTab === 'add' ? '增加' : '扣减';
      toast.success(`积分${type}成功，当前余额: ${data.newBalance}`);
      setPointsAmount("");
      setPointsRemark("");
      clientsQuery.refetch();
      // 切换到记录tab查看
      setPointsTab('log');
    },
    onError: (err) => toast.error(err.message),
  });

  const addCardMutation = trpc.beauty.card.addCard.useMutation({
    onSuccess: (data) => {
      toast.success(`消费卡添加成功，到期日: ${data.endDate}`);
      setCardDialog(false);
      setCardRemark("");
      cardsQuery.refetch();
    },
    onError: (err) => toast.error(err.message),
  });

  const updateCardMutation = trpc.beauty.card.updateCard.useMutation({
    onSuccess: (data) => {
      toast.success(`消费卡已更新，到期日: ${data.endDate}`);
      setCardDialog(false);
      setCardRemark("");
      cardsQuery.refetch();
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteCardMutation = trpc.beauty.card.deleteCard.useMutation({
    onSuccess: () => {
      toast.success("消费卡已删除");
      setDeleteCardConfirmDialog(false);
      setCardDialog(false);
      cardsQuery.refetch();
    },
    onError: (err) => toast.error(err.message),
  });

  const addVisitMutation = trpc.beauty.visit.addVisit.useMutation({
    onSuccess: () => {
      toast.success("消费记录已添加");
      setVisitDate(new Date().toISOString().split('T')[0]);
      setVisitRemark("");
      visitCountQuery.refetch();
      // 切换到记录tab
      setVisitTab('log');
    },
    onError: (err) => toast.error(err.message),
  });

  const updateVisitMutation = trpc.beauty.visit.updateVisit.useMutation({
    onSuccess: () => {
      toast.success("消费记录已更新");
      setEditVisitDialog(false);
      visitLogQuery.refetch();
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteVisitMutation = trpc.beauty.visit.deleteVisit.useMutation({
    onSuccess: () => {
      toast.success("消费记录已删除");
      setDeleteVisitConfirmDialog(false);
      visitCountQuery.refetch();
      visitLogQuery.refetch();
    },
    onError: (err) => toast.error(err.message),
  });

  // ===== 映射 =====
  const cardMap = useMemo(() => {
    const map: Record<number, typeof cardsQuery.data extends (infer T)[] ? T : never> = {};
    (cardsQuery.data ?? []).forEach(card => {
      if (!map[card.userId]) map[card.userId] = card;
    });
    return map;
  }, [cardsQuery.data]);

  const visitCountMap = useMemo(() => {
    const map: Record<number, number> = {};
    (visitCountQuery.data ?? []).forEach(row => {
      map[row.userId] = Number(row.count);
    });
    return map;
  }, [visitCountQuery.data]);

  function copyToClipboard(text: string, label: string) {
    navigator.clipboard.writeText(text).then(() => {
      toast.success(`${label}已复制`);
    }).catch(() => {
      toast.error("复制失败");
    });
  }

  const clients = clientsQuery.data ?? [];
  const filteredClients = searchTerm
    ? clients.filter((c) =>
        [c.nickname, c.name, c.username]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(searchTerm.trim().toLowerCase())
      )
    : clients;

  // ===== 积分管理 =====
  function openPoints(userId: number, userName: string, tab: PointsTab = 'add') {
    setPointsUserId(userId);
    setPointsUserName(userName);
    setPointsTab(tab);
    setPointsAmount("");
    setPointsRemark("");
    setPointsDialog(true);
  }

  function handlePointsSubmit() {
    if (!pointsUserId || !pointsAmount) return;
    const num = parseInt(pointsAmount);
    if (isNaN(num) || num <= 0) {
      toast.error("请输入有效的正整数");
      return;
    }
    adjustMutation.mutate({
      userId: pointsUserId,
      amount: pointsTab === 'add' ? num : -num,
      remark: pointsRemark || undefined,
    });
  }

  // ===== 消费卡管理 =====
  function openCardManage(userId: number, userName: string) {
    setCardUserId(userId);
    setCardUserName(userName);
    const existingCard = cardMap[userId];
    if (existingCard) {
      setCardDialogMode('manage');
      setEditCardId(existingCard.id);
      setSelectedCardType(existingCard.cardType as CardType);
      setCardStartDate(existingCard.startDate);
      setCardRemark(existingCard.remark || "");
    } else {
      setCardDialogMode('add');
      setEditCardId(null);
      setSelectedCardType('monthly');
      setCardStartDate(new Date().toISOString().split('T')[0]);
      setCardRemark("");
    }
    setCardDialog(true);
  }

  function handleCardSubmit() {
    if (!cardUserId) return;
    if (cardDialogMode === 'add') {
      addCardMutation.mutate({
        userId: cardUserId,
        cardType: selectedCardType,
        startDate: cardStartDate,
        remark: cardRemark || undefined,
      });
    } else if (cardDialogMode === 'edit' && editCardId) {
      updateCardMutation.mutate({
        cardId: editCardId,
        cardType: selectedCardType,
        startDate: cardStartDate,
        remark: cardRemark || undefined,
      });
    }
  }

  // ===== 消费次数管理 =====
  function openVisitManage(userId: number, userName: string, tab: VisitTab = 'add') {
    setVisitUserId(userId);
    setVisitUserName(userName);
    setVisitTab(tab);
    setVisitDate(new Date().toISOString().split('T')[0]);
    setVisitRemark("");
    setVisitDialog(true);
  }

  function handleAddVisit() {
    if (!visitUserId) return;
    addVisitMutation.mutate({
      userId: visitUserId,
      visitDate: visitDate || undefined,
      remark: visitRemark || undefined,
    });
  }

  function openEditVisit(visitId: number, currentDate: string, currentRemark: string) {
    setEditVisitId(visitId);
    setEditVisitDate(currentDate || new Date().toISOString().split('T')[0]);
    setEditVisitRemark(currentRemark || "");
    setEditVisitDialog(true);
  }

  function handleUpdateVisit() {
    if (!editVisitId) return;
    updateVisitMutation.mutate({
      visitId: editVisitId,
      visitDate: editVisitDate,
      remark: editVisitRemark || undefined,
    });
  }

  function confirmDeleteVisit(visitId: number) {
    setDeleteVisitId(visitId);
    setDeleteVisitConfirmDialog(true);
  }

  function handleDeleteVisit() {
    if (!deleteVisitId) return;
    deleteVisitMutation.mutate({ visitId: deleteVisitId });
  }

  // ===== 渲染卡状态标签 =====
  function renderCardBadge(userId: number) {
    const card = cardMap[userId];
    if (!card) return null;
    const days = getDaysUntilExpiry(card.endDate);
    if (days < 0) {
      return (
        <span className="inline-flex items-center gap-1 text-[10px]" style={{ color: BEAUTY_UI.faint }}>
          <CreditCard className="h-3 w-3" strokeWidth={1.4} />
          {getCardLabel(card.cardType)} · 已过期
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-[10px]" style={{ color: days <= 7 ? BEAUTY_UI.accent : BEAUTY_UI.sub }}>
        <CreditCard className="h-3 w-3" strokeWidth={1.4} />
        {getCardLabel(card.cardType)} · 还有{days}天
      </span>
    );
  }

  function calcEndDate(startDate: string, cardType: CardType): string {
    const days = CARD_TYPES.find(c => c.value === cardType)?.days ?? 30;
    const end = new Date(startDate);
    end.setDate(end.getDate() + days);
    return end.toLocaleDateString('zh-CN');
  }

  const logs = logQuery.data ?? [];
  const visitLogs = visitLogQuery.data ?? [];

  return (
    <div className="min-h-screen pb-28" style={{ background: BEAUTY_UI.bg, color: BEAUTY_UI.ink }}>
      <BeautyShopTopBar
        title="我的客户"
        subtitle="CUSTOMERS"
        onBack={() => navigate("/beauty/profile")}
        right={
          <>
            <button
              type="button"
              onClick={() => searchInput.current?.focus()}
              aria-label="搜索客户"
              className="flex h-9 w-9 items-center justify-center rounded-none transition-opacity active:opacity-60"
              style={{ color: BEAUTY_UI.ink }}
            >
              <Search className="h-4 w-4" strokeWidth={1.4} />
            </button>
            <button
              type="button"
              onClick={() => setShareDialog(true)}
              aria-label="分享邀请"
              className="flex h-9 w-9 items-center justify-center rounded-none transition-opacity active:opacity-60"
              style={{ color: BEAUTY_UI.ink }}
            >
              <Share2 className="h-4 w-4" strokeWidth={1.4} />
            </button>
          </>
        }
      />

      <div className="mx-auto max-w-lg px-4 pt-3">
        <div className="flex h-10 items-center gap-2 border px-3" style={fieldStyle}>
          <Search className="h-4 w-4 shrink-0" strokeWidth={1.4} style={{ color: BEAUTY_UI.faint }} />
          <input
            ref={searchInput}
            type="text"
            placeholder="搜索客户姓名或账号..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="h-full min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:opacity-50"
            style={{ color: BEAUTY_UI.ink }}
          />
        </div>
        <div className="flex items-center justify-between py-3 text-[11px]" style={{ color: BEAUTY_UI.sub }}>
          <span>客户资料与到店记录</span>
          <span>共 {filteredClients.length} 位</span>
        </div>
      </div>

      <div className="mx-auto max-w-lg border-y bg-white" style={{ borderColor: BEAUTY_UI.line }}>
        {clientsQuery.isLoading ? (
          <div className="py-16 text-center text-[13px]" style={{ color: BEAUTY_UI.faint }}>加载中...</div>
        ) : filteredClients.length === 0 ? (
          <div className="py-16 text-center text-[13px]" style={{ color: BEAUTY_UI.faint }}>
            {searchTerm ? "未找到匹配的客户" : "暂无客户"}
          </div>
        ) : (
          filteredClients.map((client) => {
            const clientName = client.name || client.username || `用户${client.id}`;
            const visitCount = visitCountMap[client.id] ?? 0;
            const hasCard = !!cardMap[client.id];
            return (
              <div key={client.id} className="border-b last:border-b-0" style={{ borderColor: BEAUTY_UI.line }}>
                <div className="flex items-start gap-3 px-4 py-4">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-none" style={{ background: BEAUTY_UI.roseSoft }}>
                    {client.avatar ? (
                      <img src={client.avatar} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <span className="text-[14px] font-semibold" style={{ color: BEAUTY_UI.ink }}>
                        {clientName.charAt(0).toUpperCase()}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-semibold" style={{ color: BEAUTY_UI.ink }}>{clientName}</p>
                    {client.username && client.username !== clientName ? (
                      <p className="mt-1 truncate text-[11px]" style={{ color: BEAUTY_UI.sub }}>{client.username}</p>
                    ) : null}
                    <p className="mt-1 text-[10px]" style={{ color: BEAUTY_UI.faint }}>
                      加入: {client.invitedAt ? new Date(client.invitedAt).toLocaleDateString('zh-CN') : '-'}
                      <span className="ml-3">到店 {visitCount} 次</span>
                    </p>
                    <div className="mt-1.5">{renderCardBadge(client.id)}</div>
                  </div>
                  <div className="shrink-0 text-right" aria-label={`客户积分 ${client.pointsBalance}`}>
                    <p className="text-[18px] font-semibold leading-tight" style={{ color: BEAUTY_UI.rose }}>
                      {client.pointsBalance}<span className="ml-1 text-[10px] font-normal">分</span>
                    </p>
                    <p className="mt-1 text-[10px]" style={{ color: BEAUTY_UI.faint }}>积分余额</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 border-t" style={{ borderColor: BEAUTY_UI.line }}>
                  <button
                    type="button"
                    onClick={() => openPoints(client.id, clientName, 'add')}
                    className="flex h-10 items-center justify-center gap-1.5 border-b border-r text-[12px] active:opacity-60"
                    style={{ color: BEAUTY_UI.ink, borderColor: BEAUTY_UI.line }}
                  >
                    <Star className="h-3.5 w-3.5" strokeWidth={1.4} />
                    积分管理
                  </button>
                  <button
                    type="button"
                    onClick={() => toast.info("优惠券功能即将上线")}
                    className="flex h-10 items-center justify-center gap-1.5 border-b text-[12px] active:opacity-60"
                    style={{ color: BEAUTY_UI.sub, borderColor: BEAUTY_UI.line }}
                  >
                    <Gift className="h-3.5 w-3.5" strokeWidth={1.4} />
                    优惠券
                  </button>
                  <button
                    type="button"
                    onClick={() => openCardManage(client.id, clientName)}
                    className="flex h-10 items-center justify-center gap-1.5 border-r text-[12px] active:opacity-60"
                    style={{ color: hasCard ? BEAUTY_UI.accent : BEAUTY_UI.ink, borderColor: BEAUTY_UI.line }}
                  >
                    <CreditCard className="h-3.5 w-3.5" strokeWidth={1.4} />
                    消费卡管理
                  </button>
                  <button
                    type="button"
                    onClick={() => openVisitManage(client.id, clientName, 'add')}
                    className="flex h-10 items-center justify-center gap-1.5 text-[12px] active:opacity-60"
                    style={{ color: BEAUTY_UI.ink }}
                  >
                    <CheckCircle className="h-3.5 w-3.5" strokeWidth={1.4} />
                    消费次数管理
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* ===== 积分管理弹窗（三tab：加积分 / 减积分 / 记录） ===== */}
      <Dialog open={pointsDialog} onOpenChange={setPointsDialog}>
        <DialogContent showCloseButton className={dialogClass} style={dialogStyle}>
          <div className="border-b px-5 pb-4 pt-5" style={{ borderColor: BEAUTY_UI.line }}>
            <DialogHeader className="gap-1 pr-6 text-left">
              <DialogTitle className="text-[14px] font-semibold leading-normal">积分管理 · {pointsUserName}</DialogTitle>
              <DialogDescription className="text-[11px]" style={{ color: BEAUTY_UI.sub }}>管理客户积分与积分变动记录</DialogDescription>
            </DialogHeader>
          </div>
          <div className="px-5 pt-4">
            <div className="flex border-b" style={{ borderColor: BEAUTY_UI.line }}>
              <button type="button" onClick={() => setPointsTab('add')} className="flex h-10 flex-1 items-center justify-center gap-1 border-b-2 text-[12px]" style={dialogTabStyle(pointsTab === 'add')}>
                <Plus className="h-3.5 w-3.5" strokeWidth={1.4} />加积分
              </button>
              <button type="button" onClick={() => setPointsTab('subtract')} className="flex h-10 flex-1 items-center justify-center gap-1 border-b-2 text-[12px]" style={dialogTabStyle(pointsTab === 'subtract')}>
                <Minus className="h-3.5 w-3.5" strokeWidth={1.4} />减积分
              </button>
              <button type="button" onClick={() => setPointsTab('log')} className="flex h-10 flex-1 items-center justify-center gap-1 border-b-2 text-[12px]" style={dialogTabStyle(pointsTab === 'log')}>
                <History className="h-3.5 w-3.5" strokeWidth={1.4} />记录
              </button>
            </div>
          </div>
          {(pointsTab === 'add' || pointsTab === 'subtract') && (
            <div className="space-y-4 px-5 py-5">
              <div className="space-y-2">
                <Label className="text-[12px]">积分数量</Label>
                <Input type="number" min="1" placeholder="请输入积分数量" value={pointsAmount} onChange={(e) => setPointsAmount(e.target.value)} className={fieldClass} style={fieldStyle} />
              </div>
              <div className="space-y-2">
                <Label className="text-[12px]">备注（选填）</Label>
                <Input placeholder="如：消费赠送、活动奖励等" value={pointsRemark} onChange={(e) => setPointsRemark(e.target.value)} className={fieldClass} style={fieldStyle} />
              </div>
            </div>
          )}
          {pointsTab === 'log' && (
            <div className="max-h-[50vh] overflow-y-auto px-5">
              {logQuery.isLoading ? (
                <p className="py-8 text-center text-[13px]" style={{ color: BEAUTY_UI.faint }}>加载中...</p>
              ) : logs.length === 0 ? (
                <p className="py-8 text-center text-[13px]" style={{ color: BEAUTY_UI.faint }}>暂无积分记录</p>
              ) : (
                logs.map((log) => (
                  <div key={log.id} className="flex items-center justify-between gap-3 border-b py-3 last:border-b-0" style={{ borderColor: BEAUTY_UI.line }}>
                    <div className="min-w-0 flex-1">
                      <p className="text-[14px] font-semibold" style={{ color: log.amount > 0 ? BEAUTY_UI.accent : BEAUTY_UI.sub }}>
                        {log.amount > 0 ? `+${log.amount}` : log.amount}<span className="ml-1 text-[10px] font-normal">分</span>
                      </p>
                      {log.remark && <p className="mt-1 truncate text-[11px]" style={{ color: BEAUTY_UI.sub }}>{log.remark}</p>}
                      <p className="mt-1 text-[10px]" style={{ color: BEAUTY_UI.faint }}>{new Date(log.createdAt).toLocaleString('zh-CN')}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-[10px]" style={{ color: BEAUTY_UI.faint }}>余额</p>
                      <p className="mt-1 text-[13px] font-semibold">{log.balanceAfter}<span className="ml-1 text-[10px] font-normal">分</span></p>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
          <DialogFooter className="flex flex-row gap-2 border-t px-5 py-4" style={{ borderColor: BEAUTY_UI.line }}>
            <button type="button" onClick={() => setPointsDialog(false)} className={cancelClass} style={fieldStyle}>取消</button>
            <div className="flex-1">
              <BeautyPrimaryButton onClick={handlePointsSubmit} disabled={adjustMutation.isPending || !pointsAmount}>
                {adjustMutation.isPending ? "处理中..." : "确认"}
              </BeautyPrimaryButton>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ===== 消费卡管理弹窗 ===== */}
      <Dialog open={cardDialog} onOpenChange={setCardDialog}>
        <DialogContent showCloseButton className={dialogClass} style={dialogStyle}>
          <div className="border-b px-5 pb-4 pt-5" style={{ borderColor: BEAUTY_UI.line }}>
            <DialogHeader className="gap-1 pr-6 text-left">
              <DialogTitle className="text-[14px] font-semibold leading-normal">
                {cardDialogMode === 'manage' ? '消费卡管理' : cardDialogMode === 'edit' ? '编辑消费卡' : '添加消费卡'} · {cardUserName}
              </DialogTitle>
              <DialogDescription className="text-[11px] leading-relaxed" style={{ color: BEAUTY_UI.sub }}>
                {cardDialogMode === 'manage' ? '当前客户已有消费卡，可编辑或删除' : cardDialogMode === 'edit' ? '修改卡类型和开始日期，系统自动重新计算到期日' : '选择卡类型和开始日期，系统自动计算到期日'}
              </DialogDescription>
            </DialogHeader>
          </div>
          <div className="px-5 py-4">
            {cardDialogMode === 'manage' && cardUserId && cardMap[cardUserId] && (
              <div className="space-y-4">
                <div className="space-y-3 border p-4" style={{ borderColor: BEAUTY_UI.line, background: BEAUTY_UI.surface }}>
                  <div className="flex items-center justify-between gap-3 text-[12px]">
                    <span style={{ color: BEAUTY_UI.sub }}>卡类型</span>
                    <span className="font-semibold">{getCardLabel(cardMap[cardUserId].cardType)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-3 text-[12px]">
                    <span style={{ color: BEAUTY_UI.sub }}>开始日期</span><span>{cardMap[cardUserId].startDate}</span>
                  </div>
                  <div className="flex items-center justify-between gap-3 text-[12px]">
                    <span style={{ color: BEAUTY_UI.sub }}>到期日期</span><span>{cardMap[cardUserId].endDate}</span>
                  </div>
                  {(() => {
                    const days = getDaysUntilExpiry(cardMap[cardUserId].endDate);
                    return (
                      <div className="flex items-center justify-between gap-3 text-[12px]">
                        <span style={{ color: BEAUTY_UI.sub }}>状态</span>
                        <span className="font-semibold" style={{ color: days < 0 ? BEAUTY_UI.faint : days <= 7 ? BEAUTY_UI.accent : BEAUTY_UI.ink }}>{days < 0 ? '已过期' : `还有 ${days} 天`}</span>
                      </div>
                    );
                  })()}
                  {cardMap[cardUserId].remark && (
                    <div className="flex items-start justify-between gap-3 border-t pt-3 text-[12px]" style={{ borderColor: BEAUTY_UI.line }}>
                      <span className="shrink-0" style={{ color: BEAUTY_UI.sub }}>备注</span>
                      <span className="break-all text-right" style={{ color: BEAUTY_UI.sub }}>{cardMap[cardUserId].remark}</span>
                    </div>
                  )}
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setCardDialogMode('edit')} className={smallButtonClass} style={fieldStyle}>
                    <Edit2 className="h-4 w-4" strokeWidth={1.4} />编辑
                  </button>
                  <button type="button" onClick={() => { setDeleteCardId(cardMap[cardUserId!]!.id); setDeleteCardConfirmDialog(true); }} className={smallButtonClass} style={fieldStyle}>
                    <Trash2 className="h-4 w-4" strokeWidth={1.4} />删除
                  </button>
                </div>
              </div>
            )}
            {(cardDialogMode === 'add' || cardDialogMode === 'edit') && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label className="text-[12px]">卡类型</Label>
                  <div className="grid grid-cols-4 gap-2">
                    {CARD_TYPES.map((ct) => (
                      <button key={ct.value} type="button" onClick={() => setSelectedCardType(ct.value)} className="h-10 border text-[12px]" style={{ ...dialogTabStyle(selectedCardType === ct.value), borderColor: selectedCardType === ct.value ? BEAUTY_UI.ink : BEAUTY_UI.line }}>
                        {ct.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-2">
                  <Label className="flex items-center gap-1.5 text-[12px]"><Calendar className="h-3.5 w-3.5" strokeWidth={1.4} />开始日期</Label>
                  <input type="date" value={cardStartDate} onChange={(e) => setCardStartDate(e.target.value)} className={fieldClass} style={fieldStyle} />
                </div>
                {cardStartDate && (
                  <div className="flex items-center justify-between gap-3 border px-4 py-3" style={{ borderColor: BEAUTY_UI.line, background: BEAUTY_UI.surface }}>
                    <p className="text-[11px]" style={{ color: BEAUTY_UI.sub }}>预计到期日</p>
                    <p className="text-[13px] font-semibold">{calcEndDate(cardStartDate, selectedCardType)}</p>
                  </div>
                )}
                <div className="space-y-2">
                  <Label className="text-[12px]">备注（选填）</Label>
                  <Input placeholder="如：首次办卡、续卡等" value={cardRemark} onChange={(e) => setCardRemark(e.target.value)} className={fieldClass} style={fieldStyle} />
                </div>
              </div>
            )}
          </div>
          <DialogFooter className="flex flex-row gap-2 border-t px-5 py-4" style={{ borderColor: BEAUTY_UI.line }}>
            {cardDialogMode === 'manage' ? (
              <div className="w-full"><BeautyPrimaryButton variant="ghost" onClick={() => setCardDialog(false)}>关闭</BeautyPrimaryButton></div>
            ) : (
              <>
                <button type="button" onClick={() => cardDialogMode === 'edit' ? setCardDialogMode('manage') : setCardDialog(false)} className={cancelClass} style={fieldStyle}>{cardDialogMode === 'edit' ? '返回' : '取消'}</button>
                <div className="flex-1">
                  <BeautyPrimaryButton onClick={handleCardSubmit} disabled={addCardMutation.isPending || updateCardMutation.isPending}>
                    {(addCardMutation.isPending || updateCardMutation.isPending) ? "处理中..." : cardDialogMode === 'edit' ? "保存修改" : "确认添加"}
                  </BeautyPrimaryButton>
                </div>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 删除消费卡确认 */}
      <Dialog open={deleteCardConfirmDialog} onOpenChange={setDeleteCardConfirmDialog}>
        <DialogContent showCloseButton className={dialogClass} style={dialogStyle}>
          <div className="border-b px-5 pb-4 pt-5" style={{ borderColor: BEAUTY_UI.line }}>
            <DialogHeader className="gap-1 pr-6 text-left">
              <DialogTitle className="text-[14px] font-semibold leading-normal">确认删除消费卡</DialogTitle>
              <DialogDescription className="text-[12px] leading-relaxed" style={{ color: BEAUTY_UI.sub }}>确定要删除 {cardUserName} 的消费卡吗？删除后不可恢复。</DialogDescription>
            </DialogHeader>
          </div>
          <DialogFooter className="flex flex-row gap-2 px-5 py-4">
            <button type="button" onClick={() => setDeleteCardConfirmDialog(false)} className={cancelClass} style={fieldStyle}>取消</button>
            <div className="flex-1"><BeautyPrimaryButton onClick={() => deleteCardId && deleteCardMutation.mutate({ cardId: deleteCardId })} disabled={deleteCardMutation.isPending}>{deleteCardMutation.isPending ? "删除中..." : "确认删除"}</BeautyPrimaryButton></div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ===== 消费次数管理弹窗（两tab：添加 / 记录） ===== */}
      <Dialog open={visitDialog} onOpenChange={setVisitDialog}>
        <DialogContent showCloseButton className={dialogClass} style={dialogStyle}>
          <div className="border-b px-5 pb-4 pt-5" style={{ borderColor: BEAUTY_UI.line }}>
            <DialogHeader className="gap-1 pr-6 text-left">
              <DialogTitle className="text-[14px] font-semibold leading-normal">消费次数管理 · {visitUserName}</DialogTitle>
              <DialogDescription className="text-[11px]" style={{ color: BEAUTY_UI.sub }}>管理客户到店消费次数与历史记录</DialogDescription>
            </DialogHeader>
          </div>
          <div className="px-5 pt-4">
            <div className="flex border-b" style={{ borderColor: BEAUTY_UI.line }}>
              <button type="button" onClick={() => setVisitTab('add')} className="flex h-10 flex-1 items-center justify-center gap-1 border-b-2 text-[12px]" style={dialogTabStyle(visitTab === 'add')}>
                <Plus className="h-3.5 w-3.5" strokeWidth={1.4} />添加记录
              </button>
              <button type="button" onClick={() => setVisitTab('log')} className="flex h-10 flex-1 items-center justify-center gap-1 border-b-2 text-[12px]" style={dialogTabStyle(visitTab === 'log')}>
                <History className="h-3.5 w-3.5" strokeWidth={1.4} />历史记录
              </button>
            </div>
          </div>
          {visitTab === 'add' && (
            <div className="space-y-4 px-5 py-5">
              <div className="flex items-center gap-3 border px-4 py-3" style={{ borderColor: BEAUTY_UI.line, background: BEAUTY_UI.surface }}>
                <CheckCircle className="h-5 w-5 shrink-0" strokeWidth={1.4} style={{ color: BEAUTY_UI.accent }} />
                <div>
                  <p className="text-[13px] font-semibold">确认本次到店消费</p>
                  <p className="mt-1 text-[11px]" style={{ color: BEAUTY_UI.sub }}>当前消费次数: {visitCountMap[visitUserId ?? 0] ?? 0} 次</p>
                </div>
              </div>
              <div className="space-y-2">
                <Label className="flex flex-wrap items-center gap-1.5 text-[12px]">
                  <Calendar className="h-3.5 w-3.5" strokeWidth={1.4} />消费日期
                  <span className="text-[10px] font-normal" style={{ color: BEAUTY_UI.faint }}>（默认今天，可修改）</span>
                </Label>
                <input type="date" value={visitDate} onChange={(e) => setVisitDate(e.target.value)} className={fieldClass} style={fieldStyle} />
              </div>
              <div className="space-y-2">
                <Label className="text-[12px]">备注（选填）</Label>
                <Input placeholder="如：红光养护、经络疏通等" value={visitRemark} onChange={(e) => setVisitRemark(e.target.value)} className={fieldClass} style={fieldStyle} />
              </div>
            </div>
          )}
          {visitTab === 'log' && (
            <div className="max-h-[50vh] overflow-y-auto px-5">
              {visitLogQuery.isLoading ? (
                <p className="py-8 text-center text-[13px]" style={{ color: BEAUTY_UI.faint }}>加载中...</p>
              ) : visitLogs.length === 0 ? (
                <p className="py-8 text-center text-[13px]" style={{ color: BEAUTY_UI.faint }}>暂无消费记录</p>
              ) : (
                visitLogs.map((log, index) => (
                  <div key={log.id} className="flex items-center justify-between gap-2 border-b py-3 last:border-b-0" style={{ borderColor: BEAUTY_UI.line }}>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-semibold" style={{ color: BEAUTY_UI.accent }}>第 {visitLogs.length - index} 次</span>
                        <span className="text-[11px]" style={{ color: BEAUTY_UI.sub }}>{log.visitDate || new Date(log.createdAt).toLocaleDateString('zh-CN')}</span>
                      </div>
                      {log.remark && <p className="mt-1 truncate text-[11px]" style={{ color: BEAUTY_UI.sub }}>{log.remark}</p>}
                    </div>
                    <div className="ml-2 flex shrink-0 items-center gap-1">
                      <button type="button" onClick={() => openEditVisit(log.id, log.visitDate || new Date(log.createdAt).toISOString().split('T')[0], log.remark || "")} aria-label="编辑消费记录" className="flex h-9 w-9 items-center justify-center border" style={fieldStyle}>
                        <Edit2 className="h-3.5 w-3.5" strokeWidth={1.4} />
                      </button>
                      <button type="button" onClick={() => confirmDeleteVisit(log.id)} aria-label="删除消费记录" className="flex h-9 w-9 items-center justify-center border" style={fieldStyle}>
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.4} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
          <DialogFooter className="flex flex-row gap-2 border-t px-5 py-4" style={{ borderColor: BEAUTY_UI.line }}>
            <button type="button" onClick={() => setVisitDialog(false)} className={cancelClass} style={fieldStyle}>取消</button>
            <div className="flex-1"><BeautyPrimaryButton onClick={handleAddVisit} disabled={addVisitMutation.isPending}>{addVisitMutation.isPending ? "处理中..." : "确认记录"}</BeautyPrimaryButton></div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 编辑消费记录弹窗 */}
      <Dialog open={editVisitDialog} onOpenChange={setEditVisitDialog}>
        <DialogContent showCloseButton tabIndex={-1} onOpenAutoFocus={(event) => { event.preventDefault(); event.currentTarget.focus(); }} className={dialogClass} style={dialogStyle}>
          <div className="border-b px-5 pb-4 pt-5" style={{ borderColor: BEAUTY_UI.line }}>
            <DialogHeader className="gap-1 pr-6 text-left">
              <DialogTitle className="text-[14px] font-semibold leading-normal">编辑消费记录</DialogTitle>
              <DialogDescription className="text-[11px]" style={{ color: BEAUTY_UI.sub }}>修改消费日期和备注</DialogDescription>
            </DialogHeader>
          </div>
          <div className="space-y-4 px-5 py-5">
            <div className="space-y-2">
              <Label className="flex items-center gap-1.5 text-[12px]"><Calendar className="h-3.5 w-3.5" strokeWidth={1.4} />消费日期</Label>
              <input type="date" value={editVisitDate} onChange={(e) => setEditVisitDate(e.target.value)} className={fieldClass} style={fieldStyle} />
            </div>
            <div className="space-y-2">
              <Label className="text-[12px]">备注（选填）</Label>
              <Input placeholder="如：红光养护、经络疏通等" value={editVisitRemark} onChange={(e) => setEditVisitRemark(e.target.value)} className={fieldClass} style={fieldStyle} />
            </div>
          </div>
          <DialogFooter className="flex flex-row gap-2 border-t px-5 py-4" style={{ borderColor: BEAUTY_UI.line }}>
            <button type="button" onClick={() => setEditVisitDialog(false)} className={cancelClass} style={fieldStyle}>取消</button>
            <div className="flex-1"><BeautyPrimaryButton onClick={handleUpdateVisit} disabled={updateVisitMutation.isPending}>{updateVisitMutation.isPending ? "保存中..." : "保存修改"}</BeautyPrimaryButton></div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 删除消费记录确认 */}
      <Dialog open={deleteVisitConfirmDialog} onOpenChange={setDeleteVisitConfirmDialog}>
        <DialogContent showCloseButton className={dialogClass} style={dialogStyle}>
          <div className="border-b px-5 pb-4 pt-5" style={{ borderColor: BEAUTY_UI.line }}>
            <DialogHeader className="gap-1 pr-6 text-left">
              <DialogTitle className="text-[14px] font-semibold leading-normal">确认删除消费记录</DialogTitle>
              <DialogDescription className="text-[12px] leading-relaxed" style={{ color: BEAUTY_UI.sub }}>确定要删除这条消费记录吗？删除后消费次数将减少1次。</DialogDescription>
            </DialogHeader>
          </div>
          <DialogFooter className="flex flex-row gap-2 px-5 py-4">
            <button type="button" onClick={() => setDeleteVisitConfirmDialog(false)} className={cancelClass} style={fieldStyle}>取消</button>
            <div className="flex-1"><BeautyPrimaryButton onClick={handleDeleteVisit} disabled={deleteVisitMutation.isPending}>{deleteVisitMutation.isPending ? "删除中..." : "确认删除"}</BeautyPrimaryButton></div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ===== 分享邀请弹窗 ===== */}
      <Dialog open={shareDialog} onOpenChange={setShareDialog}>
        <DialogContent showCloseButton className={dialogClass} style={dialogStyle}>
          <div className="border-b px-5 pb-4 pt-5" style={{ borderColor: BEAUTY_UI.line }}>
            <DialogHeader className="gap-1 pr-6 text-left">
              <DialogTitle className="text-[14px] font-semibold leading-normal">分享邀请</DialogTitle>
              <DialogDescription className="text-[11px]" style={{ color: BEAUTY_UI.sub }}>通过以下方式邀请新客户加入</DialogDescription>
            </DialogHeader>
          </div>
          <div className="space-y-4 px-5 py-5">
            <div className="space-y-2 border p-4" style={{ borderColor: BEAUTY_UI.line, background: BEAUTY_UI.surface }}>
              <p className="text-[11px]" style={{ color: BEAUTY_UI.rose }}>我的邀请码</p>
              <div className="flex items-center justify-between gap-3">
                <p className="min-w-0 break-all text-[20px] font-semibold tracking-[0.16em]">{inviteInfoQuery.data?.inviteCode || "------"}</p>
                <button type="button" onClick={() => inviteInfoQuery.data?.inviteCode && copyToClipboard(inviteInfoQuery.data.inviteCode, "邀请码")} className="flex h-9 shrink-0 items-center justify-center gap-1.5 border px-3 text-[12px]" style={fieldStyle}>
                  <Copy className="h-3.5 w-3.5" strokeWidth={1.4} />复制
                </button>
              </div>
            </div>
            <div className="space-y-2">
              <p className="text-[11px]" style={{ color: BEAUTY_UI.sub }}>邀请链接</p>
              <div className="border px-3 py-2 text-[11px]" style={{ ...fieldStyle, color: BEAUTY_UI.sub }}>
                <p className="break-all">{inviteInfoQuery.data?.inviteLink || "------"}</p>
              </div>
              <button type="button" onClick={() => inviteInfoQuery.data?.inviteLink && copyToClipboard(inviteInfoQuery.data.inviteLink, "邀请链接")} className="flex h-10 w-full items-center justify-center gap-1.5 border text-[12px]" style={fieldStyle}>
                <Copy className="h-3.5 w-3.5" strokeWidth={1.4} />复制邀请链接
              </button>
            </div>
            <div className="flex flex-col items-center pt-1">
              <div className="border p-3" style={fieldStyle}>
                {qrCodeQuery.isLoading ? (
                  <div className="flex h-36 w-36 items-center justify-center">
                    <p className="text-[11px]" style={{ color: BEAUTY_UI.faint }}>加载中...</p>
                  </div>
                ) : qrCodeQuery.data?.qrCodeDataUrl ? (
                  <img src={qrCodeQuery.data.qrCodeDataUrl} alt="邀请二维码" className="h-36 w-36" />
                ) : (
                  <div className="flex h-36 w-36 items-center justify-center" style={{ background: BEAUTY_UI.surface }}>
                    <p className="text-[11px]" style={{ color: BEAUTY_UI.faint }}>暂无二维码</p>
                  </div>
                )}
              </div>
              <p className="mt-3 text-[11px]" style={{ color: BEAUTY_UI.sub }}>扫码注册加入</p>
              <p className="mt-1 text-[10px]" style={{ color: BEAUTY_UI.faint }}>长按保存二维码</p>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
