import { useState, useEffect, useRef, useMemo } from "react";
import { useLocation, useParams, useSearch } from "wouter";
import { Button } from "@/components/ui/button";
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  Link2,
  Minus,
  Plus,
  Trash2,
  User,
  X,
  ZoomIn,
} from "lucide-react";
import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { trpc } from "@/lib/trpc";
import { EXPENSE_CATEGORIES, getDefaultExpenseConfig } from "@/pages/AJCompanyManager";
import { useAuth } from "@/_core/hooks/useAuth";
import { autoCompressImage } from "@/utils/imageUtils";
import { setSmartAccountingLastPage } from "@/lib/smartAccountingNavigation";
import StockTagPortfolio from "@/pages/StockTagPortfolio";
import { getBeijingLedgerRecordToday, getLedgerRecordDateError } from "@shared/ledger-record-date";
import { formatLedgerRecordDate, getLedgerRecordInitialDate } from "@/lib/ledgerRecordDate";
import { Ledger37PresentationGate, useLedger37PresentationContext } from "@/components/Ledger37AiHome";
import AJInvoiceAIPanel from "@/components/AJInvoiceAIPanel";
import { LedgerInventoryQuickLink, type InventoryQuickLine } from "@/components/LedgerInventoryQuickLink";
import { isVenueLedger } from "@/data/venueLedgers";

type TransactionType = "expense" | "income" | "transfer";

interface Category {
  id: number;
  ledgerId: number;
  name: string;
  type: "income" | "expense";
  parentId: number | null;
  icon: string | null;
  color: string | null;
  sortOrder: number;
  createdBy: number;
}

function getAJMaterialKey(material: { amount: unknown; description?: string; images?: string[]; transactionDate: string; type: string; categoryId?: number | null }) {
  return JSON.stringify({
    amount: Number(material.amount) || 0,
    description: material.description || "",
    images: material.images || [],
    date: material.transactionDate,
    type: material.type,
    categoryId: material.categoryId ?? null,
  });
}

const AddTransaction = () => {
  const [location, setLocation] = useLocation();
  const { id } = useParams<{ id: string }>();
  const ledgerId = parseInt(id || "0");
  const utils = trpc.useUtils();
  
  // 监听页面进入，刷新分类数据
  useEffect(() => {
    // 每次组件挂载或ledgerId变化时，使分类缓存失效
    utils.ledger.getCategories.invalidate();
  }, [ledgerId, utils]);
  
  // 监听路由变化，当返回到添加账目页面时刷新分类数据
  useEffect(() => {
    // 当路由包含 /add 时，说明在添加账目页面，刷新分类数据
    if (location.includes('/add')) {
      utils.ledger.getCategories.invalidate();
    }
  }, [location, ledgerId, utils]);
  
  // 监听页面可见性变化，当页面重新可见时刷新分类数据
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (!document.hidden) {
        // 页面重新可见时，刷新分类数据
        utils.ledger.getCategories.invalidate();
      }
    };
    
    document.addEventListener('visibilitychange', handleVisibilityChange);
    
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [ledgerId, utils]);
  
  // 编辑模式：从 URL 参数获取要编辑的账目 ID
  // 使用 wouter 的 useSearch 确保 SPA 路由下能正确读取 URL 参数
  const searchString = useSearch();
  const urlParams = new URLSearchParams(searchString);
  const editId = urlParams.get('edit');
  const fromPage = urlParams.get('from'); // 来源页面：home=首页智能会计
  const isEditMode = !!editId;
  const editTransactionId = editId ? parseInt(editId) : undefined;
  const isResubmitEntry = urlParams.get('resubmit') === '1';
  const [resubmitComment, setResubmitComment] = useState('');
  const [ajSaveBusy, setAJSaveBusy] = useState(false);
  const [ajSaveAction, setAJSaveAction] = useState<'save' | 'resubmit'>('save');
  const [ajSaveMessage, setAJSaveMessage] = useState('');
  const [ajSaveError, setAJSaveError] = useState('');
  const [ajSavedDraftKey, setAJSavedDraftKey] = useState<string | null>(null);
  const [ajSubmittedRecordId, setAJSubmittedRecordId] = useState<number | null>(null);
  const [ajSubmitError, setAJSubmitError] = useState('');
  const ajSaveLock = useRef(false);
  const initializedEditRef = useRef<string | null>(null);
  const ajNewSubmitLock = useRef(false);
  const ajUploadLock = useRef(false);
  const [ajUploadBusy, setAJUploadBusy] = useState(false);
  // 视角切换：管理员切换为业务员视角时，从 URL参数或sessionStorage获取 viewAs 参数
  // 使用useState初始化一次，避免sessionStorage清除后重新渲染时丢失
  const [viewAsUserId] = useState<number | null>(() => {
    const fromUrl = urlParams.get('viewAs') ? Number(urlParams.get('viewAs')) : null;
    const fromSession = sessionStorage.getItem('aj_view_as_user_id') ? Number(sessionStorage.getItem('aj_view_as_user_id')) : null;
    const result = fromUrl || fromSession;
    // 读取后立即清除sessionStorage，避免干扰其他页面
    if (fromSession) sessionStorage.removeItem('aj_view_as_user_id');
    return result;
  });
  
  // 获取账本信息（用于获取功能开关）
  const { data: ledger } = trpc.ledger.getLedger.useQuery({ id: ledgerId });
  const isCustomAA = (ledger as any)?.type === 'custom_aa';
  const isCustomAJ = (ledger as any)?.type === 'custom_aj';
  const userRole = (ledger as any)?.userRole;
  const { user: currentUser } = useAuth();
  // 获取视角用户信息（切换视角时显示业务员姓名）
  const { data: viewAsUserInfo } = trpc.ledger.ajGetViewAsUserInfo.useQuery(
    { ledgerId, viewAsUserId: viewAsUserId! },
    { enabled: isCustomAJ && !!viewAsUserId }
  );
  const applicantName = viewAsUserId && viewAsUserInfo
    ? viewAsUserInfo.name
    : ((currentUser as any)?.name || (currentUser as any)?.username || '—');
  // custom_aa账本：只有owner（创建者）才能添加分类标签，管理员不显示加号
  const canManageCategories = !isCustomAA || userRole === 'owner';
  
  // AJ账本：获取业务员有权限的企业列表（切换视角时传入viewAsUserId）
  const { data: ajCompanies } = trpc.ledger.ajGetMyCompanies.useQuery(
    { ledgerId, ...(viewAsUserId ? { viewAsUserId } : {}) },
    { enabled: isCustomAJ }
  );
  const [selectedCompanyId, setSelectedCompanyId] = useState<number | null>(null);
  const [showCompanyPicker, setShowCompanyPicker] = useState(false);
  const [showAJMenu, setShowAJMenu] = useState(false);
  // AJ账本：获取当前选中企业的报销类型配置
  const { data: companyExpenseConfig } = trpc.ledger.ajGetCompanyExpenseTypes.useQuery(
    { ledgerId, companyId: selectedCompanyId! },
    { enabled: isCustomAJ && !!selectedCompanyId }
  );
  const effectiveExpenseConfig = (companyExpenseConfig as any) ?? getDefaultExpenseConfig();
  const selectedCompany = (ajCompanies as any[])?.find((c: any) => c.id === selectedCompanyId);
  // 当企业列表加载完成时，自动选中第1个企业（必须选中一个企业才能提交）
  useEffect(() => {
    if (isCustomAJ && !isEditMode && ajCompanies && (ajCompanies as any[]).length > 0 && selectedCompanyId === null) {
      setSelectedCompanyId((ajCompanies as any[])[0].id);
    }
  }, [isCustomAJ, isEditMode, ajCompanies]);
  const hasMultipleCompanies = isCustomAJ && (ajCompanies as any[])?.length > 1;
  
  // 获取要编辑的账目详情
  const { data: editTransaction } = trpc.ledger.getTransactionDetail.useQuery(
    { ledgerId, transactionId: editTransactionId! },
    { enabled: isEditMode && !!editTransactionId }
  );
  const ajEditStatus = (editTransaction as any)?.ajStatus ?? editTransaction?.approvalStatus;
  const isAJReturned = isCustomAJ && isEditMode && (ajEditStatus === 'rejected' || ajEditStatus === 'support_needed');
  const isOwnAJEdit = !!currentUser && Number(editTransaction?.createdBy) === Number(currentUser.id);
  const canResubmitAJ = isAJReturned && isOwnAJEdit;
  const isAJEditBlocked = isCustomAJ && isEditMode && (ajEditStatus === 'approved' || (isAJReturned && !isOwnAJEdit));

  useEffect(() => {
    const originalCompanyId = Number((editTransaction as any)?.ajCompanyId);
    if (isCustomAJ && isEditMode && originalCompanyId > 0) setSelectedCompanyId(originalCompanyId);
  }, [isCustomAJ, isEditMode, editTransaction]);

  const [transactionType, setTransactionType] = useState<TransactionType>("expense");
  const [amount, setAmount] = useState("");
  // 共享账本：记账时顺手入库
  const isBusinessLedger = (ledger as any)?.type === "business";
  // 库存只对有封面的门店账本（105、108-128）开放
  const inventoryAvailable = isBusinessLedger && isVenueLedger(ledgerId);
  const [inventoryEnabled, setInventoryEnabled] = useState(false);
  const [inventoryLines, setInventoryLines] = useState<InventoryQuickLine[]>([]);

  // AJ 实际报销用途复用 note，并原样写入 description；未知保留空白。

  // 分类选择状态：存储选中的分类路径 [一级分类ID, 二级分类ID, 三级分类ID, ...]
  // 初始为空，待真实分类加载后自动选中第一项，避免空账本引用不存在的分类。
  const [selectedCategoryPath, setSelectedCategoryPath] = useState<number[]>([]);
  const categoryManagePath = `/ledger/${id}/categories?type=${transactionType === "income" ? "income" : "expense"}`;
  // 用户主动切换收支类型后，等待新类型的分类加载完成，再选中该类型的第一项。
  // 编辑模式首次载入不能走这里，否则会覆盖原账目的分类路径。
  const categoryTypeChangeRef = useRef(false);
  const handleTransactionTypeChange = (nextType: "expense" | "income") => {
    if (nextType === transactionType) return;
    categoryTypeChangeRef.current = true;
    setTransactionType(nextType);
    setSelectedCategoryPath([]);
  };
  
  const [selectedAccounts, setSelectedAccounts] = useState<string[]>(["微信"]);
  const [reimbursementStatus, setReimbursementStatus] = useState<'none' | 'pending'>('none');
  const [pendingType, setPendingType] = useState<'receivable' | 'payable' | null>(null);
  const [pendingIncludeStats, setPendingIncludeStats] = useState<number>(
    (ledger as any)?.pendingDefaultIncludeStats ?? 1
  ); // 0=仅显示不计入，1=显示并计入，默认使用账本设置
  const [note, setNote] = useState("");
  
  // 日期相关状态：支持 ?date=YYYY-MM-DD URL 参数预设日期
  const presetDateStr = urlParams.get('date');
  const initDate = getLedgerRecordInitialDate(ledgerId, presetDateStr);
  const [selectedDate, setSelectedDate] = useState(initDate);
  const [displayDate, setDisplayDate] = useState(initDate.toLocaleDateString("zh-CN", { month: "numeric", day: "numeric" }));
  const [calendarMonth, setCalendarMonth] = useState(initDate);
  const [isDateSheetOpen, setIsDateSheetOpen] = useState(false);
  const [showDateConfirm, setShowDateConfirm] = useState(false);
  const [pendingDate, setPendingDate] = useState<Date | null>(null);
  
  const [payer, setPayer] = useState("我自己");
  const [isPayerSheetOpen, setIsPayerSheetOpen] = useState(false);

  // ===== 重复账目检测 =====
  // 防抖金额（500ms）
  const [debouncedAmount, setDebouncedAmount] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedAmount(amount), 500);
    return () => clearTimeout(timer);
  }, [amount]);

  // 当天日期字符串
  const selectedDateStr = useMemo(() => formatLedgerRecordDate(selectedDate), [selectedDate]);
  const recordDateError = getLedgerRecordDateError(ledgerId, selectedDateStr);

  // max/禁用日历仅是交互提示；每个写账入口仍须实时校验，防止键盘或URL绕过。
  const validateRecordDate = (date: unknown) => {
    const error = getLedgerRecordDateError(ledgerId, date);
    if (error) toast.error(error);
    return !error;
  };

  // 当前选中的最终类目 ID
  const currentCategoryId = selectedCategoryPath.length > 0
    ? selectedCategoryPath[selectedCategoryPath.length - 1]
    : undefined;

  const amountNum = debouncedAmount ? parseFloat(debouncedAmount) : undefined;
  const hasAmountInput = !!amountNum && amountNum > 0;

  const { data: dupData } = trpc.ledger.checkDuplicateTransaction.useQuery(
    {
      ledgerId,
      type: transactionType,
      amount: hasAmountInput ? amountNum : undefined,
      categoryId: currentCategoryId,
      date: selectedDateStr,
      excludeId: isEditMode && editTransactionId ? editTransactionId : undefined,
    },
    { enabled: hasAmountInput && !isEditMode || (isEditMode && hasAmountInput) }
  );

  const duplicateWarnings = useMemo(() => {
    if (!dupData?.duplicates || dupData.duplicates.length === 0) return [];
    return dupData.duplicates.map((d) => {
      const typeLabel = transactionType === 'income' ? '收入' : '支出';
      if (d.matchType === 'both') {
        return { text: `今天已有一笔相同类目和金额的${typeLabel}（${d.amount}元）`, id: d.id };
      }
      return { text: `今天已有一笔相同金额的${typeLabel}（${d.amount}元）`, id: d.id };
    });
  }, [dupData, transactionType]);
  const [showDuplicateConfirm, setShowDuplicateConfirm] = useState(false);
  const [pendingDuplicatePayload, setPendingDuplicatePayload] = useState<any | null>(null);
  const [pendingDuplicateMode, setPendingDuplicateMode] = useState<'add' | 'edit'>('add');
  // ===== 重复检测结束 =====
  
  // 图片上传相关
  const [uploadedImages, setUploadedImages] = useState<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // 图片放大预览
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  // 选图后预览确认
  const [pendingFiles, setPendingFiles] = useState<{ file: File; previewUrl: string }[]>([]);
  const [pendingUploadCallback, setPendingUploadCallback] = useState<((files: File[]) => void) | null>(null);
  const [pendingPreviewIndex, setPendingPreviewIndex] = useState(0);

  // 股票代码相关（custom_aa管理员）
  const [stockInputs, setStockInputs] = useState<Array<{code: string; name: string; loading: boolean}>>(
    [{code: '', name: '', loading: false}, {code: '', name: '', loading: false}, {code: '', name: '', loading: false}]
  );

  // 股票代码查询函数
  const handleQueryStock = async (index: number, code: string) => {
    if (!code.trim()) return;
    setStockInputs(prev => prev.map((s, i) => i === index ? { ...s, loading: true } : s));
    try {
      const result = await utils.ledger.queryStockName.fetch({ code: code.trim() });
      setStockInputs(prev => prev.map((s, i) => i === index ? { ...s, name: result.found ? result.name : '未找到', loading: false } : s));
    } catch {
      setStockInputs(prev => prev.map((s, i) => i === index ? { ...s, name: '查询失败', loading: false } : s));
    }
  };

  // ===== 历史出入金面板（独立于余额记录） =====
  const [transferPanelOpen, setTransferPanelOpen] = useState(false);
  const [transferAmount, setTransferAmount] = useState('');
  const [transferSubType, setTransferSubType] = useState<'withdraw'>('withdraw');
  const [transferNote, setTransferNote] = useState('');
  const [transferDate, setTransferDate] = useState(selectedDate);

  // 查询历史 transfer 记录（按当前选中标签过滤）
  const { data: transferHistory = [], refetch: refetchTransfers } = trpc.ledger.getTransactions.useQuery(
    { ledgerId, type: 'transfer', categoryId: currentCategoryId, limit: 100 },
    { enabled: isCustomAA && !!currentCategoryId }
  );

  // 获取初始金额配置（用于余额输入框下方的盈亏预览提示）
  const { data: aaInitialBalancesData } = trpc.ledger.getMyInitialBalances.useQuery(
    { ledgerId },
    { enabled: isCustomAA }
  );

  // 计算累计提现（排除 capital_ 开头的本金变动记录）
  const transferSummary = useMemo(() => {
    let totalWithdraw = 0;
    const allRecords: any[] = [];
    (transferHistory as any[]).forEach((group: any) => {
      group.records?.forEach((r: any) => {
        // 排除本金变动记录
        if (r.description?.startsWith('capital_')) return;
        allRecords.push(r);
        totalWithdraw += Number(r.amount);
      });
    });
    return { totalWithdraw, records: allRecords };
  }, [transferHistory]);

  // ===== 增减本金面板（独立于出入利润） =====
  const [capitalPanelOpen, setCapitalPanelOpen] = useState(false);
  const [capitalAmount, setCapitalAmount] = useState('');
  const [capitalSubType, setCapitalSubType] = useState<'capital_add' | 'capital_reduce'>('capital_add');
  const [capitalNote, setCapitalNote] = useState('');
  const [capitalDate, setCapitalDate] = useState(selectedDate);

  // 计算本金变动汇总
  const capitalSummary = useMemo(() => {
    let totalAdd = 0;
    let totalReduce = 0;
    const allRecords: any[] = [];
    (transferHistory as any[]).forEach((group: any) => {
      group.records?.forEach((r: any) => {
        if (!r.description?.startsWith('capital_')) return;
        allRecords.push(r);
        if (r.description?.startsWith('capital_add')) {
          totalAdd += Number(r.amount);
        } else {
          totalReduce += Number(r.amount);
        }
      });
    });
    return { totalAdd, totalReduce, net: totalAdd - totalReduce, records: allRecords };
  }, [transferHistory]);

  // 添加本金变动 mutation
  const addCapitalMutation = trpc.ledger.addTransaction.useMutation({
    onSuccess: () => {
      toast.success(capitalSubType === 'capital_add' ? '增加本金已记录' : '减少本金已记录');
      setCapitalAmount('');
      setCapitalNote('');
      utils.ledger.getTransactions.invalidate();
    },
    onError: (error) => {
      toast.error('添加失败：' + error.message);
    },
  });

  // 删除本金变动记录
  const deleteCapitalMutation = trpc.ledger.deleteTransaction.useMutation({
    onSuccess: () => {
      toast.success('记录已删除');
      utils.ledger.getTransactions.invalidate();
    },
    onError: (error) => {
      toast.error('删除失败：' + error.message);
    },
  });

  const handleSaveCapital = () => {
    if (!capitalAmount || parseFloat(capitalAmount) <= 0) {
      toast.error('请输入金额');
      return;
    }
    const transactionDate = formatLedgerRecordDate(capitalDate);
    if (!validateRecordDate(transactionDate)) return;
    addCapitalMutation.mutate({
      ledgerId,
      amount: parseFloat(capitalAmount),
      type: 'transfer',
      categoryId: currentCategoryId!,
      transactionDate,
      description: capitalNote ? `${capitalSubType}:${capitalNote}` : capitalSubType,
    });
  };

  // 添加出入金 mutation（独立）
  const addTransferMutation = trpc.ledger.addTransaction.useMutation({
    onSuccess: () => {
      toast.success('提现记录已添加');
      setTransferAmount('');
      setTransferNote('');
      utils.ledger.getTransactions.invalidate();
    },
    onError: (error) => {
      toast.error('添加失败：' + error.message);
    },
  });

  // 删除出入金记录
  const deleteTransferMutation = trpc.ledger.deleteTransaction.useMutation({
    onSuccess: () => {
      toast.success('记录已删除');
      utils.ledger.getTransactions.invalidate();
    },
    onError: (error) => {
      toast.error('删除失败：' + error.message);
    },
  });

  const handleSaveTransfer = () => {
    if (!transferAmount || parseFloat(transferAmount) <= 0) {
      toast.error('请输入金额');
      return;
    }
    const transactionDate = formatLedgerRecordDate(transferDate);
    if (!validateRecordDate(transactionDate)) return;
    addTransferMutation.mutate({
      ledgerId,
      amount: parseFloat(transferAmount),
      type: 'transfer',
      categoryId: currentCategoryId!,
      transactionDate,
      description: transferNote ? `${transferSubType}:${transferNote}` : transferSubType,
    });
  };
  // ===== 历史出入金面板结束 =====
  
  // 加载编辑数据
  // 当账本数据加载后，同步默认统计模式（仅在非编辑模式且未选择待结类型时）
  useEffect(() => {
    if (!isEditMode && ledger && !pendingType) {
      setPendingIncludeStats((ledger as any).pendingDefaultIncludeStats ?? 1);
    }
  }, [ledger, isEditMode, pendingType]);

  useEffect(() => {
    if (isEditMode && editTransaction) {
      const editKey = `${ledgerId}:${editTransactionId}`;
      // 缓存刷新只更新审核状态，不覆盖仍在页面上编辑的已存/未存材料。
      if (isCustomAJ && initializedEditRef.current === editKey) return;
      if (isCustomAJ) initializedEditRef.current = editKey;
      setTransactionType(editTransaction.type as TransactionType);
      setAmount(editTransaction.amount.toString());
      setNote(editTransaction.description || "");
      // 保留历史未来日期供用户修正，不自动改成今天；保存时必须通过同一校验。
      const recordDate = ledgerId === 37
        ? getLedgerRecordInitialDate(ledgerId, editTransaction.recordDate)
        : new Date(editTransaction.recordDate);
      setSelectedDate(recordDate);
      setDisplayDate(recordDate.toLocaleDateString("zh-CN", { month: "numeric", day: "numeric" }));
      setCalendarMonth(recordDate);
      if (isCustomAJ) {
        const originalPath = editTransaction.categoryPath;
        setAJSavedDraftKey(getAJMaterialKey({
          amount: editTransaction.amount, description: editTransaction.description || "", images: editTransaction.images || [],
          transactionDate: formatLedgerRecordDate(recordDate), type: editTransaction.type,
          categoryId: originalPath?.length ? originalPath[originalPath.length - 1] : editTransaction.categoryId || currentCategoryId,
        }));
      }
      
      // 设置分类路径
      if (editTransaction.categoryPath && editTransaction.categoryPath.length > 0) {
        setSelectedCategoryPath(editTransaction.categoryPath);
      } else if (editTransaction.categoryId) {
        // 如果没有categoryPath，使用categoryId
        setSelectedCategoryPath([editTransaction.categoryId]);
      }
      
      // 加载图片
      if (editTransaction.images && editTransaction.images.length > 0) {
        setUploadedImages(editTransaction.images);
      } else if (isCustomAJ) {
        setUploadedImages([]);
      }

      // 加载股票代码
      if ((editTransaction as any).stockCodes && (editTransaction as any).stockCodes.length > 0) {
        const codes = (editTransaction as any).stockCodes as Array<{code: string; name: string}>;
        const newInputs = [...Array(Math.max(3, codes.length))].map((_, i) => ({
          code: codes[i]?.code || '',
          name: codes[i]?.name || '',
          loading: false,
        }));
        setStockInputs(newInputs);
      }
      
      // 加载报销状态
      if (editTransaction.reimbursementStatus) {
        setReimbursementStatus(editTransaction.reimbursementStatus as 'none' | 'pending');
      }
      
      // 加载待结类型
      if (editTransaction.pendingType) {
        setPendingType(editTransaction.pendingType as 'receivable' | 'payable');
        setPendingIncludeStats(editTransaction.pendingIncludeStats ?? 1);
      }
    }
  }, [isEditMode, editTransaction, isCustomAJ]);



  // 账户选项
  const accounts = ["微信", "支付宝", "银行卡", "数字钱包", "现金"];

  // 模拟成员列表
  const members = [
    { id: 1, name: "我自己", avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=me" },
    { id: 2, name: "Yunting", avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=yunting" },
    { id: 3, name: "M", avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=m" },
  ];

  // 普通账本：收入与支出分类完全隔离。AA/AJ 等特殊账本仍沿用原有分类体系。
  const categoryType = (!ledger || isCustomAA || isCustomAJ)
    ? undefined
    : transactionType === "income"
      ? "income"
      : transactionType === "expense"
        ? "expense"
        : undefined;

  // 获取顶级分类（parentId = null），普通账本按当前收支类型过滤
  const { data: topCategories = [], isLoading: isLoadingTop, isFetching: isFetchingTop } = trpc.ledger.getCategories.useQuery({
    ledgerId,
    ...(categoryType ? { type: categoryType } : {}),
    parentId: null,
  }, {
    // 禁用缓存，每次都重新获取
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
    staleTime: 0,
  });

  // 只展示真实分类；空账本由下方的新增入口引导创建，避免用不存在的占位分类保存账目。
  const displayCategories = topCategories;
  // 股票模式只能是37号账本的一级标签。进入原有 /add 路由时切换到统一的股票账户页，
  // 因而不会渲染余额、图片、提现或本金增减等手工余额功能。
  const selectedCategory = topCategories.find((category: any) => Number(category.id) === Number(currentCategoryId));
  const isStockPortfolioTag = isCustomAA && selectedCategory?.accountingMode === 'stock_portfolio';

  // 历史兼容：分类独立之前创建的账目可能仍引用另一端的旧分类。
  // 编辑这类账目时展示原分类名称，保存时继续保留原路径，不做静默改写。
  const hasLegacyCategory =
    isEditMode &&
    !!categoryType &&
    selectedCategoryPath.length > 0 &&
    !topCategories.some((category: any) => Number(category.id) === Number(selectedCategoryPath[0]));
  const { data: allCategoriesForLegacy = [] } = trpc.ledger.getCategories.useQuery(
    { ledgerId },
    { enabled: hasLegacyCategory, staleTime: 0 }
  );
  const legacyCategoryLabel = useMemo(() => {
    if (!hasLegacyCategory) return "";
    const byId = new Map((allCategoriesForLegacy as any[]).map((category) => [Number(category.id), category]));
    const names: string[] = [];
    const visited = new Set<number>();
    let current = byId.get(Number(selectedCategoryPath[selectedCategoryPath.length - 1]));
    while (current && !visited.has(Number(current.id))) {
      visited.add(Number(current.id));
      names.unshift(String(current.name || ""));
      current = current.parentId ? byId.get(Number(current.parentId)) : undefined;
    }
    return names.filter(Boolean).join(" / ");
  }, [allCategoriesForLegacy, hasLegacyCategory, selectedCategoryPath]);
  
  // 当真实分类加载完成后，更新选中状态
  useEffect(() => {
    if (!isEditMode && topCategories.length > 0) {
      // 优先使用 URL 中的 categoryId 参数（从详情页传入的当前选中标签）
      const urlCategoryId = urlParams.get('categoryId');
      if (urlCategoryId) {
        const catId = parseInt(urlCategoryId);
        const found = topCategories.find((c: any) => c.id === catId);
        if (found) {
          setSelectedCategoryPath([catId]);
          return;
        }
      }
      setSelectedCategoryPath([topCategories[0].id]);
    } else if (isEditMode && topCategories.length > 0) {
      // 编辑模式下：如果URL中有categoryId参数（管理员从日历进入），用URL的categoryId覆盖
      const urlCategoryId = urlParams.get('categoryId');
      if (urlCategoryId) {
        const catId = parseInt(urlCategoryId);
        const found = topCategories.find((c: any) => c.id === catId);
        if (found) {
          setSelectedCategoryPath([catId]);
        }
      }
    }
  }, [isEditMode, topCategories.length > 0 ? topCategories[0]?.id : null]);

  // 用户切换收支后，等新类型分类请求结束再选中第一项；没有分类时保持空选择。
  useEffect(() => {
    if (!categoryTypeChangeRef.current || isFetchingTop) return;
    categoryTypeChangeRef.current = false;
    if (topCategories.length === 0) {
      setSelectedCategoryPath([]);
      return;
    }
    const urlCategoryId = urlParams.get('categoryId');
    const parsedUrlCategoryId = urlCategoryId ? parseInt(urlCategoryId) : null;
    const found = parsedUrlCategoryId
      ? topCategories.find((category: any) => Number(category.id) === parsedUrlCategoryId)
      : null;
    setSelectedCategoryPath([found ? found.id : topCategories[0].id]);
  }, [isFetchingTop, topCategories]);

  // 防止账本信息加载完成、收支类型查询切换时残留上一端的分类ID。
  // 编辑模式除外：历史账目可能仍引用旧版共用分类，需要保留原路径。
  useEffect(() => {
    if (isEditMode || isFetchingTop) return;
    if (topCategories.length === 0) {
      if (selectedCategoryPath.length > 0) setSelectedCategoryPath([]);
      return;
    }
    if (
      selectedCategoryPath.length === 0 ||
      !topCategories.some((category: any) => Number(category.id) === Number(selectedCategoryPath[0]))
    ) {
      setSelectedCategoryPath([topCategories[0].id]);
    }
  }, [isEditMode, isFetchingTop, topCategories]);

  // 动态加载子分类 - 使用固定的3个查询(最多支持3级分类)，普通账本同样按收支类型隔离
  const level1Query = trpc.ledger.getCategories.useQuery(
    {
      ledgerId,
      ...(categoryType ? { type: categoryType } : {}),
      parentId: selectedCategoryPath[0] || null,
    },
    { 
      enabled: selectedCategoryPath.length >= 1,
      refetchOnMount: 'always',
      refetchOnWindowFocus: true,
      staleTime: 0,
    }
  );

  const level2Query = trpc.ledger.getCategories.useQuery(
    {
      ledgerId,
      ...(categoryType ? { type: categoryType } : {}),
      parentId: selectedCategoryPath[1] || null,
    },
    { 
      enabled: selectedCategoryPath.length >= 2,
      refetchOnMount: 'always',
      refetchOnWindowFocus: true,
      staleTime: 0,
    }
  );

  // 构建多级分类数据
  const categoryLevels: any[][] = (() => {
    const levels: any[][] = [displayCategories];
    
    // 添加一级子分类
    if (selectedCategoryPath.length >= 1) {
      const parentId = selectedCategoryPath[0];
      const subCategories = level1Query.data || [];
      if (subCategories.length > 0) {
        levels.push(subCategories);
      }
    }
    
    // 添加二级子分类
    if (selectedCategoryPath.length >= 2) {
      const parentId = selectedCategoryPath[1];
      const subCategories = level2Query.data || [];
      if (subCategories.length > 0) {
        levels.push(subCategories);
      }
    }
    
    return levels;
  })();

  // 处理分类选择
  const handleCategorySelect = (categoryId: number, level: number) => {
    // 如果点击的是已经选中的分类，则取消选中并收起下级分类
    if (selectedCategoryPath[level] === categoryId) {
      // 取消选中：移除当前层级及之后的所有选择
      const newPath = selectedCategoryPath.slice(0, level);
      setSelectedCategoryPath(newPath);
    } else {
      // 选中新分类：更新选中路径，保留到当前层级，移除后续层级
      const newPath = [...selectedCategoryPath.slice(0, level), categoryId];
      setSelectedCategoryPath(newPath);
    }
  };

  // 获取当前选中的分类名称（用于显示）
  const getSelectedCategoryName = () => {
    if (selectedCategoryPath.length === 0) return "";
    
    // 找到最后一级选中的分类
    const lastSelectedId = selectedCategoryPath[selectedCategoryPath.length - 1];
    const lastLevelCategories = categoryLevels[selectedCategoryPath.length];
    
    // 在上一级的分类列表中查找
    if (selectedCategoryPath.length > 0) {
      const prevLevelCategories = categoryLevels[selectedCategoryPath.length - 1];
      const category = prevLevelCategories.find(c => c.id === lastSelectedId);
      return category?.name || "";
    }
    
    return "";
  };


  // 判断是否是今天
  const isToday = (date: Date) => {
    if (ledgerId === 37) return formatLedgerRecordDate(date) === getBeijingLedgerRecordToday();
    const today = new Date();
    return date.getDate() === today.getDate() &&
           date.getMonth() === today.getMonth() &&
           date.getFullYear() === today.getFullYear();
  };

  // 判断是否是同一天
  const isSameDay = (date1: Date, date2: Date) => {
    return date1.getDate() === date2.getDate() &&
           date1.getMonth() === date2.getMonth() &&
           date1.getFullYear() === date2.getFullYear();
  };

  // 获取月历数据
  const getCalendarDays = () => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    
    // 获取当月第一天和最后一天
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    
    // 获取第一天是星期几（0=周日，需要调整为1=周一）
    let firstDayOfWeek = firstDay.getDay();
    if (firstDayOfWeek === 0) firstDayOfWeek = 7; // 周日改为7
    
    // 计算需要显示的上个月的天数
    const prevMonthDays = firstDayOfWeek - 1;
    const prevMonthLastDay = new Date(year, month, 0).getDate();
    
    const days: Date[] = [];
    
    // 添加上个月的日期
    for (let i = prevMonthDays; i > 0; i--) {
      days.push(new Date(year, month - 1, prevMonthLastDay - i + 1));
    }
    
    // 添加当月的日期
    for (let i = 1; i <= lastDay.getDate(); i++) {
      days.push(new Date(year, month, i));
    }
    
    // 添加下个月的日期，补足到42天（6周）
    const remainingDays = 42 - days.length;
    for (let i = 1; i <= remainingDays; i++) {
      days.push(new Date(year, month + 1, i));
    }
    
    return days;
  };

  // ===== A股非交易日判断（与 LedgerDetailAA 保持一致）=====
  const HOLIDAYS_2026: Record<string, string> = {
    '2026-01-01': '元旦', '2026-01-02': '元旦', '2026-01-03': '元旦',
    '2026-02-15': '春节', '2026-02-16': '春节', '2026-02-17': '春节',
    '2026-02-18': '春节', '2026-02-19': '春节', '2026-02-20': '春节',
    '2026-02-21': '春节', '2026-02-22': '春节', '2026-02-23': '春节',
    '2026-04-04': '清明节', '2026-04-05': '清明节', '2026-04-06': '清明节',
    '2026-05-01': '劳动节', '2026-05-02': '劳动节', '2026-05-03': '劳动节',
    '2026-05-04': '劳动节', '2026-05-05': '劳动节',
    '2026-06-19': '端午节', '2026-06-20': '端午节', '2026-06-21': '端午节',
    '2026-09-25': '中秋节', '2026-09-26': '中秋节', '2026-09-27': '中秋节',
    '2026-10-01': '国庆节', '2026-10-02': '国庆节', '2026-10-03': '国庆节',
    '2026-10-04': '国庆节', '2026-10-05': '国庆节', '2026-10-06': '国庆节',
    '2026-10-07': '国庆节',
  };

  const isNonTradingDay = (date: Date): string | null => {
    // 只有 AA 型账本（A 股账本）才限制交易日
    if (!isCustomAA) return null;
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    const key = `${y}-${m}-${d}`;
    // 法定节假日
    if (HOLIDAYS_2026[key]) return HOLIDAYS_2026[key];
    // 周六周日一律休市
    const dow = date.getDay();
    if (dow === 0) return '周日';
    if (dow === 6) return '周六';
    return null;
  };
  // ===================================================

  // 处理日期选择
  const handleDateSelect = (date: Date) => {
    if (!validateRecordDate(formatLedgerRecordDate(date))) return;
    // 非交易日不可选
    if (isNonTradingDay(date)) {
      const label = isNonTradingDay(date);
      toast.error(`${label}为A股休市日，无法录入数据`);
      return;
    }
    if (isToday(date)) {
      // 如果选择今天，直接设置
      setSelectedDate(date);
      setDisplayDate(date.toLocaleDateString("zh-CN", { month: "numeric", day: "numeric" }));
      setIsDateSheetOpen(false);
    } else {
      // 如果不是今天，显示确认对话框
      setPendingDate(date);
      setShowDateConfirm(true);
    }
  };

  // 确认日期选择
  const confirmDateSelect = () => {
    if (pendingDate) {
      if (!validateRecordDate(formatLedgerRecordDate(pendingDate))) return;
      setSelectedDate(pendingDate);
      setDisplayDate(pendingDate.toLocaleDateString("zh-CN", { month: "numeric", day: "numeric" }));
      setIsDateSheetOpen(false);
      setShowDateConfirm(false);
      setPendingDate(null);
    }
  };

  // 取消日期选择
  const cancelDateSelect = () => {
    setShowDateConfirm(false);
    setPendingDate(null);
  };

  // 切换到今天
  const goToToday = () => {
    const today = getLedgerRecordInitialDate(ledgerId);
    setSelectedDate(today);
    setDisplayDate(today.toLocaleDateString("zh-CN", { month: "numeric", day: "numeric" }));
    setCalendarMonth(today);
    setIsDateSheetOpen(false);
  };

  // 上一年
  const prevYear = () => {
    setCalendarMonth(new Date(calendarMonth.getFullYear() - 1, calendarMonth.getMonth()));
  };

  // 下一年
  const nextYear = () => {
    setCalendarMonth(new Date(calendarMonth.getFullYear() + 1, calendarMonth.getMonth()));
  };

  // 上一个月
  const prevMonth = () => {
    setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1));
  };

  // 下一个月
  const nextMonth = () => {
    setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1));
  };

  // 处理数字键盘输入
  const handleNumberInput = (num: string) => {
    setAmount((prevAmount) => {
      // 如果是小数点
      if (num === ".") {
        if (prevAmount.includes(".")) return prevAmount; // 已经有小数点
        return (!prevAmount || prevAmount === "0.00" || prevAmount === "") ? "0." : prevAmount + ".";
      }
      
      // 检查小数点后是否已有两位
      if (prevAmount.includes(".")) {
        const parts = prevAmount.split(".");
        if (parts[1] && parts[1].length >= 2) return prevAmount; // 限制小数点后两位
        return prevAmount + num;
      }
      
      // 如果当前是空字符串、0或0.00，替换为新数字
      if (!prevAmount || prevAmount === "0" || prevAmount === "0.00" || prevAmount === "") {
        return num;
      }
      
      // 否则追加数字
      return prevAmount + num;
    });
  };

  // 处理删除
  const handleDelete = () => {
    if (amount.length > 1) {
      const newAmount = amount.slice(0, -1);
      // 如果删除后为空或只剩下小数点，重置为空字符串
      if (newAmount === "" || newAmount === ".") {
        setAmount("");
      } else {
        setAmount(newAmount);
      }
    } else {
      setAmount("");
    }
  };

  // 添加记账mutation
  const addTransactionMutation = trpc.ledger.addTransaction.useMutation({
    onSuccess: (result) => {
      ajNewSubmitLock.current = false;
      toast.success(result?.overwritten ? "已覆盖原记录，只保留一条数据" : "记账成功！");
      const inventoryResult = (result as any)?.inventory;
      if (inventoryResult?.ok) {
        toast.success(`已同时入库，共 ${inventoryResult.totalQty} 件`);
        utils.ledgerInventory.get.invalidate({ ledgerId });
      } else if (inventoryResult && !inventoryResult.ok) {
        toast.error(`账目已保存，但入库失败：${inventoryResult.message}`);
      }
      const campaignRewards = Array.isArray((result as any)?.campaignRewards) ? ((result as any).campaignRewards as any[]) : [];
      if (campaignRewards.length > 1) {
        const formatRewardMulti = (value: number) => Number(value || 0).toFixed(8).replace(/\.?0+$/, '');
        const parts = campaignRewards.map((item: any) => {
          const wallet = Number(item.walletCreditUsdt ?? item.rewardUsdt ?? 0);
          const offset = Number(item.offsetUsdt || 0);
          const who = item.recipientName ? `${item.recipientName} ` : '';
          const share = item.sharePercent && Number(item.sharePercent) !== 100 ? `${Number(item.sharePercent)}%·` : '';
          return `${who}${share}${formatRewardMulti(wallet)} U 到账${offset > 0 ? `（另抵扣欠款 ${formatRewardMulti(offset)} U）` : ''}`;
        });
        toast.success(`活动奖励已分成发放：${parts.join('；')}`, { duration: 8000 });
      } else if ((result as any)?.campaignReward) {
        const reward = (result as any).campaignReward;
        const wallet = Number(reward.walletCreditUsdt ?? reward.rewardUsdt ?? 0);
        const offset = Number(reward.offsetUsdt || 0);
        const rewardPercentage = Number(reward.rewardPercentage ?? 100);
        const formatReward = (value: number) => value.toFixed(8).replace(/\.?0+$/, '');
        const imageHint = rewardPercentage < 100 ? `（未上传图片，按 ${formatReward(rewardPercentage)}% 发放）` : '';
        toast.success(
          offset > 0
            ? `活动奖励 ${formatReward(Number(reward.rewardUsdt))} U${imageHint}：${formatReward(wallet)} U 到账${reward.recipientName ? `（${reward.recipientName}的钱包）` : ''}，${formatReward(offset)} U 抵扣欠款`
            : `活动奖励 ${formatReward(Number(reward.rewardUsdt))} U${imageHint}已到账${reward.recipientName ? `（${reward.recipientName}的钱包）` : ''}`,
          { duration: offset > 0 ? 8000 : 5000 },
        );
      }
      if ((result as any)?.campaignRewardError) {
        toast.error((result as any).campaignRewardError, { duration: 8000 });
      }
      setShowDuplicateConfirm(false);
      setPendingDuplicatePayload(null);
      setPendingDuplicateMode('add');
      // 使缓存失效，强制重新获取数据
      utils.ledger.getTransactions.invalidate({ ledgerId });
      if (isCustomAJ) {
        const savedRecordId = Number(result.id); // dbLedger.addTransaction 的真实返回契约为 id。
        setAJSubmitError('');
        if (Number.isSafeInteger(savedRecordId) && savedRecordId > 0) {
          setAJSubmittedRecordId(savedRecordId);
          void (utils as any).ledger.invalidate();
          if (fromPage === 'home') setSmartAccountingLastPage((currentUser as any)?.id, 'reimbursement');
        } else {
          setAJSubmitError('申请已提交，但服务器未返回有效原单 ID。请到原单列表查看，不要重复提交。');
          setAJSubmittedRecordId(-1);
        }
        return;
      }
      if (fromPage === 'home') {
        // 从首页智能会计进入：提交后继续留在报销申请单，并记住该功能页。
        setSmartAccountingLastPage((currentUser as any)?.id, 'reimbursement');
        setLocation(`/ledger/${id}/add?from=home`);
      } else {
        setLocation(`/ledger/${id}`);
      }
    },
    onError: (error, variables) => {
      ajNewSubmitLock.current = false;
      if (isCustomAA && error.data?.code === 'CONFLICT' && !variables.overwriteExisting) {
        setPendingDuplicatePayload(variables);
        setPendingDuplicateMode('add');
        setShowDuplicateConfirm(true);
        return;
      }
      if (isCustomAJ) setAJSubmitError("申请未提交：" + error.message);
      toast.error("记账失败：" + error.message);
    },
  });
  
  // 更新记账mutation
  const updateTransactionMutation = trpc.ledger.updateTransaction.useMutation({
    onSuccess: (result) => {
      // AJ 编辑由下方串联流程负责提示、刷新和导航，保存本身不代表重提成功。
      if (isCustomAJ) return;
      toast.success(result?.overwritten ? "已覆盖冲突记录，只保留一条数据" : "账目修改成功！");
      setShowDuplicateConfirm(false);
      setPendingDuplicatePayload(null);
      setPendingDuplicateMode('add');
      utils.ledger.getTransactions.invalidate({ ledgerId });
      if (editTransactionId) {
        utils.ledger.getTransactionDetail.invalidate({ ledgerId, transactionId: editTransactionId });
        utils.ledger.getRecordLogCount.invalidate({ recordId: editTransactionId, ledgerId });
      }
      utils.ledger.getById.invalidate({ ledgerId });
      setLocation(`/ledger/${id}`);
    },
    onError: (error, variables) => {
      if (isCustomAJ) return;
      if (isCustomAA && error.data?.code === 'CONFLICT' && !variables.overwriteExisting) {
        setPendingDuplicatePayload(variables);
        setPendingDuplicateMode('edit');
        setShowDuplicateConfirm(true);
        return;
      }
      toast.error("修改失败：" + error.message);
    },
  });
  
  // 上传图片mutation
  const uploadImageMutation = trpc.ledger.uploadLedgerImage.useMutation();

  // 新路由在当前生成类型中尚未存在，通过 any 兼容；只更新原 transactionId。
  const ajResubmitMutation = (trpc as any).ledger.ajResubmitInvoice.useMutation();
  const isSaving = ajSaveBusy || addTransactionMutation.isPending || updateTransactionMutation.isPending || ajResubmitMutation.isPending || (isCustomAJ && ajUploadBusy);
  const ajCurrentMaterialKey = getAJMaterialKey({
    amount, description: note, images: uploadedImages, transactionDate: selectedDateStr,
    type: transactionType, categoryId: currentCategoryId,
  });
  const ajCurrentMaterialRef = useRef(ajCurrentMaterialKey);
  ajCurrentMaterialRef.current = ajCurrentMaterialKey;
  const ajHasUnsavedChanges = isCustomAJ && isEditMode && (
    !ajSavedDraftKey || ajSavedDraftKey !== ajCurrentMaterialKey || pendingFiles.length > 0 || uploadImageMutation.isPending
  );
  const invalidateAJEditCaches = () => {
    // 全部详情/分类/日志/统计/AI 派生缓存均只读刷新，保存不执行识别。
    void (utils as any).ledger.invalidate().catch(() => {
      setAJSaveError('原单操作已完成，但只读缓存刷新失败；请刷新查看最新原单，不要重复保存或再次提交。');
    });
  };

  const handleAJAIChanged = () => {
    // 仅在无本地未保存材料时可操作 AI；确认后清掉旧提示并读取真实原单用途。
    setAJSaveMessage('');
    setAJSaveError('');
    invalidateAJEditCaches();
    if (!editTransactionId || ajHasUnsavedChanges) return;
    const originalKey = getAJMaterialKey({
      amount, description: note, images: uploadedImages, transactionDate: selectedDateStr,
      type: transactionType, categoryId: currentCategoryId,
    });
    void utils.ledger.getTransactionDetail.fetch({ ledgerId, transactionId: editTransactionId }).then(fresh => {
      if (!fresh) throw new Error('原单暂无可读取详情');
      // 任一材料在 fetch 期间变化均保留草稿；不只比较备注，避免覆盖新选择。
      if (ajCurrentMaterialRef.current !== originalKey) return;
      const freshPath = fresh.categoryPath?.length ? fresh.categoryPath : fresh.categoryId ? [fresh.categoryId] : [];
      setSelectedCategoryPath(freshPath);
      setNote(fresh.description || '');
      setAJSavedDraftKey(getAJMaterialKey({
        amount, description: fresh.description || '', images: uploadedImages,
        transactionDate: selectedDateStr, type: transactionType, categoryId: freshPath.at(-1),
      }));
    }).catch(() => setAJSaveError('AI 操作已成功，但原单用途刷新失败；请刷新原单查看最新材料，不要重复确认。'));
  };

  const saveAJOriginal = async (payload: any, resubmit: boolean) => {
    if (ajSaveLock.current || isSaving || !editTransactionId) return;
    ajSaveLock.current = true;
    setAJSaveBusy(true);
    setAJSaveAction(resubmit ? 'resubmit' : 'save');
    setAJSaveError('');
    setAJSaveMessage('');
    let saved = false;
    try {
      await updateTransactionMutation.mutateAsync({ recordId: editTransactionId, ...payload });
      saved = true;
      setAJSavedDraftKey(getAJMaterialKey({ ...payload, categoryId: currentCategoryId }));
      if (resubmit) {
        await ajResubmitMutation.mutateAsync({
          ledgerId,
          transactionId: editTransactionId,
          ...(resubmitComment.trim() ? { comment: resubmitComment.trim() } : {}),
        });
        // 只有后端明确重提成功才提示进入申请中；不写乐观 pending、不新增账单。
        toast.success('已再次提交，等待审核');
        invalidateAJEditCaches();
        setLocation(`/ledger/${ledgerId}/transaction/${editTransactionId}`);
      } else {
        const message = isAJReturned ? '修改已保存，仍保持退回状态；尚未再次提交。' : '修改已保存，审核状态未改变。';
        setAJSaveMessage(message);
        toast.success(message);
        invalidateAJEditCaches();
      }
    } catch (error: any) {
      const message = saved
        ? `修改已保存，但再次提交失败或结果未确认：${error.message || '请稍后重试'}。请刷新原单核对当前审核状态，不要直接重复提交。`
        : `修改保存失败：${error.message || '请稍后重试'}，未再次提交。`;
      setAJSaveError(message);
      toast.error(message);
      if (saved) invalidateAJEditCaches();
    } finally {
      ajSaveLock.current = false;
      setAJSaveBusy(false);
    }
  };

  const handleConfirmOverwrite = () => {
    if (!pendingDuplicatePayload || addTransactionMutation.isPending || updateTransactionMutation.isPending) return;
    if (!validateRecordDate(pendingDuplicatePayload.transactionDate)) return;
    const overwritePayload = {
      ...pendingDuplicatePayload,
      overwriteExisting: true,
    };
    if (pendingDuplicateMode === 'edit') {
      updateTransactionMutation.mutate(overwritePayload);
    } else {
      addTransactionMutation.mutate(overwritePayload);
    }
  };

  // 处理保存
  const handleSave = () => saveTransaction(false);
  const saveTransaction = (resubmit: boolean) => {
    if (ajSaveLock.current || isSaving || (isCustomAJ && (ajNewSubmitLock.current || ajUploadLock.current || pendingFiles.length > 0 || (!isEditMode && ajSubmittedRecordId !== null)))) return;
    if (!ledger) {
      toast.error('账本信息尚未加载，请稍后重试');
      return;
    }
    if (isEditMode && !editTransaction) {
      toast.error("账目详情尚未加载，请稍后重试");
      return;
    }
    if (isAJEditBlocked) {
      toast.error(ajEditStatus === 'approved' ? '已批准的报销申请不可普通修改或再次提交' : '只有申请人本人可以修改并再次提交退回申请');
      return;
    }
    if (resubmit && !canResubmitAJ) {
      toast.error('只有本人拒绝退回或待补充材料的申请可以再次提交');
      return;
    }
    if (isCustomAJ && (!Number.isFinite(Number(amount)) || Number(amount) <= 0)) {
      toast.error('请输入有效的正数报销金额');
      return;
    }
    if (isCustomAJ && !isEditMode && (!selectedCompanyId || !selectedCompany)) {
      toast.error('请先选择有权限的开票企业');
      return;
    }
    if (!validateRecordDate(selectedDateStr)) return;
    // 余额记录保存（底部按钮仅用于余额记录，提现/入金已在折叠面板中独立处理）
    if (selectedCategoryPath.length === 0 && !(isCustomAJ && isEditMode)) {
      toast.error("请选择分类");
      return;
    }
    // 允许零金额提交

    // 调用后端API保存记账
    // selectedAccounts是数组,取第一个元素(如果存在)
    const accountIdNum = selectedAccounts.length > 0 ? parseInt(selectedAccounts[0]) : NaN;
    
    const payload: any = {
      ledgerId,
      amount: Math.abs(parseFloat(amount) || 0),
      type: transactionType as 'income' | 'expense',
      categoryId: selectedCategoryPath[selectedCategoryPath.length - 1],
      transactionDate: selectedDateStr,
      description: note || undefined,
      images: uploadedImages.length > 0 ? uploadedImages : undefined,
      stockCodes: isCustomAA ? stockInputs.filter(s => s.code.trim()).map(s => ({ code: s.code.trim(), name: s.name })) : undefined,
      reimbursementStatus, // 添加报销状态
      pendingType: pendingType || undefined, // 添加待结类型
      pendingIncludeStats: pendingType ? pendingIncludeStats : undefined, // 添加待结统计模式
    };
    // 共享账本：本次进货同时入库（仅新增支出时）
    if (!isEditMode && inventoryAvailable && transactionType === "expense" && inventoryEnabled) {
      const validLines = inventoryLines
        .map((line) => ({
          itemId: line.itemId,
          qty: Number(line.qty),
          unitPrice: line.unitPrice === "" ? null : Number(line.unitPrice),
        }))
        .filter((line) => line.qty > 0);
      if (validLines.length > 0) payload.inventoryLines = validLines;
    }
    
    // 只有当accountId是有效数字时才添加
    if (!isNaN(accountIdNum)) {
      payload.accountId = accountIdNum;
    }
    
    // 管理员以业务员视角提交时，传入viewAsUserId确保记录属于该业务员
    if (viewAsUserId) {
      payload.viewAsUserId = viewAsUserId;
    }
    // AJ账本：必须至少上传一张图片
    if (isCustomAJ && uploadedImages.length === 0) {
      toast.error("请至少上传一张开票凭证图片");
      return;
    }
    // AJ 新增提交使用原逻辑；编辑不触碰审批/报销状态，不把退回悄悄改成申请中。
    // 实际用途直接保存，不以「待确认」覆盖用户填写；空用途也不编造。
    if (isCustomAJ && !isEditMode) {
      payload.description = note;
      setAJSubmitError('');
    }
    if (isCustomAJ && !isEditMode && selectedCompanyId) {
      payload.ajCompanyId = selectedCompanyId;
      payload.ajCompanyName = selectedCompany?.name || undefined;
    }
    
    if (isEditMode && editTransactionId) {
      // 编辑模式：调用更新API
      if (isCustomAJ) {
        delete payload.reimbursementStatus;
        delete payload.pendingType;
        delete payload.pendingIncludeStats;
        delete payload.viewAsUserId;
        // AJ 用途/图片编辑没有分类选择器，不写回旧 categoryId 覆盖 AI/人工已确认类目。
        delete payload.categoryId;
        payload.description = note;
        payload.images = uploadedImages;
        void saveAJOriginal(payload, resubmit);
        return;
      }
      updateTransactionMutation.mutate({
        recordId: editTransactionId,
        ...payload,
      });
    } else {
      // 新增模式：调用添加API
      if (isCustomAJ) ajNewSubmitLock.current = true;
      addTransactionMutation.mutate(payload);
    }
  };

  const calendarDays = getCalendarDays();
  const weekDays = ["一", "二", "三", "四", "五", "六", "日"]; // 从周一开始，与日历数据对齐

  // 主题颜色数组
  const themeColors = ["bg-[#D32F2F]", "bg-[#CBA471]", "bg-[#4CAF50]", "bg-[#1976D2]"];

  if (isStockPortfolioTag && currentCategoryId) {
    return (
      <StockTagPortfolio
        ledgerId={ledgerId}
        categoryId={currentCategoryId}
        categoryName={selectedCategory?.name || '股票持仓'}
        participantView={userRole !== 'owner' && userRole !== 'admin'}
        onBack={() => setLocation(`/ledger/${id}`)}
      />
    );
  }

  return (
    <div className={`h-screen flex flex-col overflow-x-hidden ${isCustomAJ ? 'bg-[#F4F6F9]' : 'bg-[#FAF3ED]'}`}>
      {/* 顶部导航 */}
      <div className={`${isCustomAJ ? 'bg-[#1A2B4A]' : 'bg-[#D32F2F]'} text-white p-3 flex items-center justify-between flex-shrink-0`}>
        <button
          onClick={() => {
            if (fromPage === 'home' && isCustomAJ) {
              setSmartAccountingLastPage((currentUser as any)?.id, 'reimbursement');
            }
            setLocation(fromPage === 'home' ? '/' : `/ledger/${id}`);
          }}
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        {isCustomAJ && !isEditMode ? (
          <div className="relative">
            <button
              onClick={() => setShowAJMenu(prev => !prev)}
              className="flex items-center space-x-1 text-base font-semibold"
            >
              <span>报销申请单</span>
              <ChevronDown className="w-4 h-4 opacity-70" />
            </button>
            {showAJMenu && (
              <div className="absolute top-full left-1/2 -translate-x-1/2 mt-2 bg-white rounded-xl shadow-lg overflow-hidden z-50 min-w-[140px]">
                <button
                  onClick={() => setShowAJMenu(false)}
                  className="w-full px-4 py-3 text-sm text-left text-[#1A2B4A] font-semibold bg-blue-50"
                >
                  报销申请单
                </button>
                <button
                  onClick={() => {
                    setSmartAccountingLastPage((currentUser as any)?.id, 'loans');
                    setShowAJMenu(false);
                    setLocation('/credit-cards?from=home');
                  }}
                  className="w-full px-4 py-3 text-sm text-left text-gray-700 border-t border-gray-100"
                >
                  贷款管理
                </button>
              </div>
            )}
          </div>
        ) : (
          <h1 className="text-base font-semibold">{isCustomAJ ? "修改报销申请" : (isEditMode ? "修改账目" : "添加账目")}</h1>
        )}
        {inventoryAvailable && !isEditMode ? (
          // 门店账本：红栏右侧“货”按钮，一键切到入库
          <button
            type="button"
            aria-label="切换到货（入库）"
            title="去入库"
            onClick={() => setLocation(`/ledger/${ledgerId}/inventory?tab=inbound&dir=in`)}
            className="flex h-7 w-7 items-center justify-center rounded-full border text-[12px] font-semibold active:scale-95"
            style={{ background: "#FFFDF9", borderColor: "rgba(255,255,255,0.75)", color: "#D32F2F" }}
          >
            货
          </button>
        ) : (
          <div className="w-5" /> /* 占位 */
        )}
      </div>

      {/* 类型标签页 - 独立白色容器，custom_aa/custom_aj 账本不显示 */}
      {!isCustomAA && !isCustomAJ && <div className="px-4 py-3 flex-shrink-0">
        <div className="bg-white rounded-lg flex overflow-hidden shadow-sm">
          <button
            className={`flex-1 py-2 text-sm text-center transition-colors ${
              transactionType === "expense"
                ? "bg-[#D32F2F] text-white font-semibold"
                : "text-[#757575] bg-white"
            }`}
            onClick={() => handleTransactionTypeChange("expense")}
          >
            支出
          </button>
          <button
            className={`flex-1 py-2 text-sm text-center transition-colors ${
              transactionType === "income"
                ? "bg-[#D32F2F] text-white font-semibold"
                : "text-[#757575] bg-white"
            }`}
            onClick={() => handleTransactionTypeChange("income")}
          >
            收入
          </button>
        </div>
      </div>}

      {/* custom_aj 账本：报销申请单风格 */}
      {isCustomAJ ? (
        <div className="flex-1 overflow-hidden overflow-x-hidden bg-[#F5F5F5] flex flex-col" style={{ maxWidth: '100vw' }}>
          {/* 单据头 */}
          <div className="bg-[#1A2B4A] px-4 pt-1.5 pb-4 flex items-center justify-between flex-shrink-0">
            <div>
              <div className="text-white text-xs opacity-80">申请人</div>
              <div className="text-white text-sm font-semibold mt-0.5">{applicantName}</div>
            </div>
            <div className="text-right">
              <div className="text-white text-xs opacity-80">申请日期</div>
              <div className="text-white text-sm font-semibold mt-0.5">
                {selectedDate.toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' })}
              </div>
            </div>
          </div>
          {/* 内容区（可滚动） */}
          <div className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden flex flex-col px-3 pt-2 pb-4 gap-2">
          <fieldset disabled={isSaving || isAJEditBlocked || ajSubmittedRecordId !== null} className="min-w-0 flex-shrink-0 space-y-2 border-0 m-0 p-0">
          {isEditMode && (
            <div className="rounded-xl bg-white border border-amber-200 p-3 text-sm space-y-2 flex-shrink-0">
              <p className="font-medium text-[#1A2B4A]">{ajEditStatus === 'rejected' ? '拒绝退回·本次不予报销' : ajEditStatus === 'support_needed' ? '补充材料' : ajEditStatus === 'approved' ? '已批准' : '申请中，等待审核'}</p>
              {(editTransaction as any)?.ajApproveComment && <p className="text-gray-700 whitespace-pre-wrap break-words">审核意见：{String((editTransaction as any).ajApproveComment)}</p>}
              {(editTransaction as any)?.ajApprovedAt && <p className="text-xs text-gray-500">审核时间：{String((editTransaction as any).ajApprovedAt)}</p>}
              {isAJEditBlocked ? <p className="text-xs text-amber-800">{ajEditStatus === 'approved' ? '已批准单据不可普通修改或重提，请联系财务处理。' : '只有本人可以修改和重提此退回申请。'}</p> : <p className="text-xs text-amber-800">保存修改不改变审核状态。{canResubmitAJ ? '再次提交成功后才回到申请中；请修改材料或填写复核说明，纯重提且无说明会被拒绝。' : '此状态不可再次提交。'}</p>}
              {canResubmitAJ && (
                <div>
                  <label htmlFor="aj-resubmit-comment" className="block text-xs text-gray-600 mb-1">复核说明（可选，无材料修改时请填写）</label>
                  <textarea id="aj-resubmit-comment" value={resubmitComment} onChange={e => setResubmitComment(e.target.value)} disabled={isSaving} placeholder="说明补充的材料、修改内容或申请复核的依据" className="w-full min-h-[80px] rounded-lg border border-gray-200 p-2 text-sm" autoFocus={isResubmitEntry} />
                </div>
              )}
              {ajSaveMessage && <p role="status" className="text-xs text-green-700">{ajSaveMessage}</p>}
              {ajSaveError && <p role="alert" className="text-xs text-red-700 whitespace-pre-wrap break-words">{ajSaveError}</p>}
            </div>
          )}
          {/* 容器一：开票信息（紧凑两行） */}
          <div className="rounded-2xl bg-white overflow-hidden shadow-sm flex-shrink-0" style={{ border: '1px solid #E2E8F0' }}>
            <div className="px-3 py-3">
              {selectedCompany ? (
                <div className="flex flex-col gap-2">
                  {/* 第一行：公司名称 + 复制按鈕 */}
                  <div className="flex items-center gap-3">
                    <div className="flex-1 min-w-0 text-lg font-bold text-[#1A2B4A] leading-tight" style={{ wordBreak: 'break-all' }}>{selectedCompany.name}</div>
                    <button className="w-8 h-8 flex-shrink-0 rounded-md border border-gray-300 text-gray-500 flex items-center justify-center active:bg-gray-100" onClick={() => { navigator.clipboard.writeText(selectedCompany.name); toast.success('\u5df2\u590d\u5236\u4f01\u4e1a\u540d\u79f0'); }} title="\u590d\u5236\u4f01\u4e1a\u540d\u79f0">
                      <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                    </button>
                  </div>
                  {/* 第二行：税号 + 复制按鈕 */}
                  {selectedCompany.taxNo && (
                    <div className="flex items-center gap-3">
                      <div className="flex-1 min-w-0 text-lg font-bold text-[#1A2B4A] leading-tight" style={{ wordBreak: 'break-all' }}>{selectedCompany.taxNo}</div>
                      <button className="w-8 h-8 flex-shrink-0 rounded-md border border-gray-300 text-gray-500 flex items-center justify-center active:bg-gray-100" onClick={() => { navigator.clipboard.writeText(selectedCompany.taxNo); toast.success('\u5df2\u590d\u5236\u7a0e\u53f7'); }} title="\u590d\u5236\u7a0e\u53f7">
                        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                      </button>
                    </div>
                  )}
                  {!isEditMode && (ajCompanies as any[])?.length > 1 && (
                    <button className="text-[10px] text-[#1A2B4A] underline self-start" onClick={() => setShowCompanyPicker(true)}>更换企业</button>
                  )}
                </div>
              ) : (
                <div
                  className="text-sm text-gray-400 cursor-pointer flex items-center gap-1"
                  onClick={() => !isEditMode && (ajCompanies as any[])?.length > 0 && setShowCompanyPicker(true)}
                >
                  <span>{isEditMode ? ((editTransaction as any)?.ajCompanyName || '原单开票企业（保持不变）') : '请选择企业'}</span>
                  <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
                </div>
              )}
            </div>
          </div>

          {/* 容器二：报销金额 + 发票凭证（自适应高度） */}
          <div className="rounded-2xl bg-white shadow-sm flex-shrink-0 flex flex-col" style={{ border: '1px solid #E2E8F0' }}>
            {/* 报销金额 */}
            <div className="px-4 py-3 flex flex-col" style={{ borderBottom: '1px solid #E8D5A3', background: '#FEF9EC', borderLeft: '4px solid #C9A84C' }}>
              <div className="flex items-center gap-2 mb-2">
                <span className="w-6 h-6 rounded-full bg-[#C9A84C] text-white text-xs font-bold flex items-center justify-center flex-shrink-0">1</span>
                <span className="text-xs font-bold tracking-wider" style={{ color: '#8B6914' }}>报销金额</span>
              </div>
              <div className="flex items-end gap-1">
                <span className="text-2xl font-bold text-gray-400">¥</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={amount || ""}
                  placeholder="0.00"
                  onChange={(e) => {
                    const val = e.target.value;
                    if (/^\d*\.?\d{0,2}$/.test(val) || val === "") {
                      setAmount(val);
                    }
                  }}
                  className="min-w-0 text-3xl font-bold text-[#1A2B4A] bg-transparent border-none outline-none flex-1 placeholder-gray-200"
                  style={{ caretColor: '#1A2B4A' }}
                  autoComplete="off"
                  onBlur={() => {
                    if (amount && parseFloat(amount) > 0) {
                      setAmount(parseFloat(amount).toFixed(2));
                    }
                  }}
                />
              </div>
              {amount && parseFloat(amount) > 0 && (
                <div className="mt-1 text-[11px] font-medium truncate" style={{ color: '#8B6914' }}>
                  {(() => {
                    const num = parseFloat(amount) || 0;
                    const digits = ['零','壹','贰','叁','肆','伍','陆','柒','捌','玖'];
                    const units = ['','拾','佰','仟'];
                    const bigUnits = ['','万','亿'];
                    const [intPart, decPart] = num.toFixed(2).split('.');
                    const intNum = parseInt(intPart);
                    if (intNum === 0) return `大写：零元${parseInt(decPart) > 0 ? (digits[parseInt(decPart[0])] + (parseInt(decPart[0])>0?'角':'') + (parseInt(decPart[1])>0?digits[parseInt(decPart[1])]+'分':'')) : '整'}`;
                    let result = '';
                    const intStr = intNum.toString();
                    const groups: string[] = [];
                    for (let i = intStr.length; i > 0; i -= 4) groups.unshift(intStr.slice(Math.max(0, i-4), i));
                    groups.forEach((g, gi) => {
                      let groupStr = '';
                      for (let i = 0; i < g.length; i++) {
                        const d = parseInt(g[i]);
                        const u = units[g.length - 1 - i];
                        if (d !== 0) groupStr += digits[d] + u;
                        else if (groupStr && !groupStr.endsWith('零')) groupStr += '零';
                      }
                      if (groupStr.endsWith('零')) groupStr = groupStr.slice(0,-1);
                      if (groupStr) result += groupStr + bigUnits[groups.length - 1 - gi];
                    });
                    result += '元';
                    const j = parseInt(decPart[0]), f = parseInt(decPart[1]);
                    if (j > 0) result += digits[j] + '角';
                    if (f > 0) result += digits[f] + '分';
                    if (j === 0 && f === 0) result += '整';
                    return `大写：${result}`;
                  })()}
                </div>
              )}
            </div>
            {/* 发票凭证 */}
            <div className="px-4 py-3 flex flex-col" style={{ background: '#FEF9EC', borderLeft: '4px solid #C9A84C' }}>
              <div className="flex items-center gap-2 mb-2">
                <span className="w-6 h-6 rounded-full bg-[#C9A84C] text-white text-xs font-bold flex items-center justify-center flex-shrink-0">2</span>
                <span className="text-xs font-bold tracking-wider" style={{ color: '#8B6914' }}>发票 / 凭证</span>
              </div>
              <input ref={fileInputRef} type="file" accept="image/*" multiple className="hidden" onChange={async (e) => {
                const files = e.target.files;
                if (!files || files.length === 0) return;
                const MAX_IMAGES = 10;
                const remaining = MAX_IMAGES - uploadedImages.length;
                if (remaining <= 0) { toast.error('最多只能上传10张图片'); e.target.value = ''; return; }
                const filesToProcess = Array.from(files).slice(0, remaining);
                // 先生成预览，弹出确认弹窗
                const previews = filesToProcess.map(f => ({ file: f, previewUrl: URL.createObjectURL(f) }));
                setPendingPreviewIndex(0);
                setPendingFiles(previews);
                setPendingUploadCallback(() => async (confirmedFiles: File[]) => {
                  if (ajUploadLock.current || ajSaveLock.current || isSaving || isAJEditBlocked || ajSubmittedRecordId !== null) return;
                  ajUploadLock.current = true;
                  setAJUploadBusy(true);
                  toast.loading('上传中...', { id: 'upload' });
                  const uploadedUrls: string[] = [];
                  try {
                    for (const file of confirmedFiles) {
                      const { base64 } = await autoCompressImage(file, 'receipt');
                      const result = await uploadImageMutation.mutateAsync({ imageData: base64 });
                      if (!result.success || !result.imageUrl) throw new Error('服务器未返回有效图片');
                      uploadedUrls.push(result.imageUrl);
                    }
                    if (uploadedUrls.length > 0) toast.success(`成功上传 ${uploadedUrls.length} 张图片`, { id: 'upload' });
                    else toast.dismiss('upload');
                  } catch (error) {
                    console.error('图片上传失败:', error);
                    toast.error(`图片上传未完成，已保留 ${uploadedUrls.length} 张成功凭证；请补传未完成图片`, { id: 'upload' });
                  } finally {
                    if (uploadedUrls.length > 0) setUploadedImages(prev => [...prev, ...uploadedUrls]);
                    ajUploadLock.current = false;
                    setAJUploadBusy(false);
                  }
                });
                e.target.value = '';
              }} />
              <div className="flex flex-wrap gap-2">
                {uploadedImages.map((image, index) => (
                  <div key={index} className="relative flex-shrink-0" style={{ width: 72, height: 72 }}>
                    <img src={image} alt={`发票${index + 1}`} className="w-full h-full object-cover rounded-lg" />
                    <button className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-[#1A2B4A] text-white rounded-full flex items-center justify-center shadow" onClick={() => setUploadedImages(prev => prev.filter((_, i) => i !== index))}>
                      <X className="w-3 h-3" />
                    </button>
                    <button
                      className="absolute bottom-0.5 right-0.5 w-5 h-5 bg-black/50 text-white rounded flex items-center justify-center"
                      onClick={() => setPreviewImageUrl(image)}
                    >
                      <ZoomIn className="w-3 h-3" />
                    </button>
                  </div>
                ))}
                {uploadedImages.length === 0 ? (
                  /* 未上传时：正方形相机图标+文字 */
                  <button
                    className="flex-shrink-0 flex items-center justify-center rounded-xl text-[#1A2B4A] active:opacity-70"
                    style={{ width: 72, height: 72, background: '#F4F6F9', border: '2px dashed #C9A84C80' }}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
                  </button>
                ) : uploadedImages.length < 10 ? (
                  /* 已有图片：显示带加号的新增按钮 */
                  <button
                    className="flex-shrink-0 flex flex-col items-center justify-center rounded-xl text-[#C9A84C] active:opacity-70"
                    style={{ width: 72, height: 72, background: '#FFFBF0', border: '2px dashed #C9A84C80' }}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                  </button>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex-shrink-0 rounded-lg border border-slate-200 bg-white p-3">
            <label htmlFor="aj-actual-expense-purpose" className="mb-2 block text-sm font-semibold text-[#1A2B4A]">实际报销用途</label>
            <textarea id="aj-actual-expense-purpose" value={note} onChange={event => setNote(event.target.value)} placeholder="请填写真实的报销用途；未知可留空，不会自动编造" className="min-h-[88px] w-full rounded-md border border-slate-300 p-2 text-sm" />
            <p className="mt-1 text-xs text-slate-500">将作为原单用途 / 备注保存。下方人工确认的报销事由是另一字段，修改此处不会覆盖人工锁定事由；识别会同时参考两项已保存内容。</p>
          </div>
          </fieldset>
          {isEditMode && editTransactionId && (
            <div className="flex-shrink-0 space-y-2">
              <p role={ajHasUnsavedChanges ? 'alert' : undefined} className={`rounded-md border p-3 text-xs ${ajHasUnsavedChanges ? 'border-amber-300 bg-amber-50 font-semibold text-amber-900' : 'border-slate-200 bg-slate-50 text-slate-600'}`}>
                {ajHasUnsavedChanges ? '当前图片、金额、日期、用途或分类有未保存改动。下方只显示服务器已保存原单的缓存，不是当前草稿结果；请先保存，再识别或确认。' : '下方核对的是已保存服务器原单。更改图片或用途后，请先保存原单；保存本身不执行识别或审批。'}
              </p>
              <AJInvoiceAIPanel ledgerId={ledgerId} recordId={editTransactionId} readOnly={isAJEditBlocked || isSaving || ajHasUnsavedChanges} onChanged={handleAJAIChanged} />
            </div>
          )}

          {/* 容器三：费用报销明细单预览 */}
          {/* 填写预览，不冒充尚未发生的 AI 识别 */}
          <div className="px-3 py-1.5 rounded-xl flex-shrink-0" style={{ background: '#F0F4FF', border: '1px solid #D0DAF5' }}>
            <span className="text-[11px]" style={{ color: '#4A5A8A' }}>填写预览，保存原单后可识别核对；本预览不代表 AI 结果或审核通过</span>
          </div>
          <div className="mb-2 bg-white rounded-xl overflow-hidden flex-shrink-0" style={{ boxShadow: '0 1px 8px rgba(26,43,74,0.08)', border: '1px solid #E2E8F0', maxWidth: '100%', width: '100%' }}>

            {/* 顶部色条 */}
            <div style={{ height: 4, background: 'linear-gradient(90deg, #1A2B4A 0%, #C9A84C 100%)' }} />

            {/* 标题 */}
            <div className="py-1.5 text-center" style={{ background: '#1A3A5C', borderBottom: '1.5px solid #C9A84C' }}>
              <div className="text-[12px] font-bold text-white tracking-[0.15em]">费 用 报 销 明 细 单</div>
            </div>

            {/* 编制单位 + 填报日期 + 单位 */}
            <div className="px-2 py-0.5 flex items-center justify-between text-[9px] text-gray-500" style={{ borderBottom: '1px solid #E0E0E0', background: '#FAFAFA' }}>
              <span className="truncate max-w-[35%]">编制单位：<span className="text-gray-700">{selectedCompany?.name || '—'}</span></span>
              <span>填报日期：{selectedDate.getFullYear()}年 {String(selectedDate.getMonth()+1).padStart(2,'0')}月 {String(selectedDate.getDate()).padStart(2,'0')}日</span>
              <span>单位：元</span>
            </div>

            {/* 明细表格 - 用 table 确保列宽完全对齐 */}
            <table className="w-full text-[10px] border-collapse table-fixed" style={{ borderBottom: '2px solid #1A3A5C', maxWidth: '100%', tableLayout: 'fixed' }}>
              <colgroup>
                <col style={{ width: '2.5em' }} />
                <col style={{ width: '4em' }} />
                <col style={{ width: '5em' }} />
                <col />
                <col style={{ width: '4em' }} />
                <col style={{ width: '2.5em' }} />
              </colgroup>
              <thead>
                <tr style={{ background: '#1A3A5C', borderBottom: '1px solid #C9A84C' }}>
                  <th className="px-0.5 py-0.5 text-center font-bold text-white border-r border-white/20">序号</th>
                  <th className="px-0.5 py-0.5 text-center font-bold text-white border-r border-white/20">日期</th>
                  <th className="px-0.5 py-0.5 text-center font-bold text-white border-r border-white/20">报销事由</th>
                  <th className="px-0.5 py-0.5 text-center font-bold text-white border-r border-white/20">报销类目</th>
                  <th className="px-1 py-0.5 text-center font-bold text-white border-r border-white/20">金额</th>
                  <th className="px-1 py-0.5 text-center font-bold text-white">附件</th>
                </tr>
              </thead>
              <tbody>
                <tr style={{ background: '#fff' }}>
                  <td className="px-0.5 py-1 text-center border-r border-gray-200">1</td>
                  <td className="px-0.5 py-1 text-center border-r border-gray-200">{String(selectedDate.getMonth()+1).padStart(2,'0')}/{String(selectedDate.getDate()).padStart(2,'0')}</td>
                  <td className="px-0.5 py-1 text-center border-r border-gray-200 text-[#444] text-[9px] overflow-hidden" style={{ maxWidth: 0 }}><span className="block truncate" title={note}>{note || '未填写用途'}</span></td>
                  <td className="px-1 py-1 text-center border-r border-gray-200 text-[#444] text-[9px]">待原单核对 / 人工确认</td>
                  <td className="px-1 py-1 text-center border-r border-gray-200 font-bold text-[#1A3A5C]">¥{parseFloat(amount || '0').toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                  <td className="py-0.5 text-center" style={{ verticalAlign: 'middle' }}>
                    {uploadedImages.length > 0 ? (
                      <div className="flex items-center justify-center gap-0.5">
                        <img src={uploadedImages[0]} alt="附件" className="object-cover rounded" style={{ width: 20, height: 20 }} />
                        {uploadedImages.length > 1 && <span className="text-[8px] text-gray-500">+{uploadedImages.length - 1}</span>}
                      </div>
                    ) : null}
                  </td>
                </tr>
              </tbody>
              <tfoot>
                <tr style={{ background: '#EEF2F7' }}>
                  <td colSpan={3} className="px-1.5 py-1 text-center font-bold border-r border-gray-300">合计金额（大写）</td>
                  <td className="px-1.5 py-1.5 text-center font-bold text-[#1A3A5C] border-r border-gray-300">
                    {(() => {
                      const num = parseFloat(amount) || 0;
                      if (num <= 0) return '—';
                      const units = ['', '拾', '佰', '仟', '万', '拾万', '佰万', '仟万', '亿'];
                      const digits = ['零', '壹', '贰', '叁', '肆', '伍', '陆', '柒', '捌', '玖'];
                      const intPart = Math.floor(num);
                      const decPart = Math.round((num - intPart) * 100);
                      let result = '';
                      const intStr = intPart.toString();
                      for (let i = 0; i < intStr.length; i++) {
                        const d = parseInt(intStr[i]);
                        const u = units[intStr.length - 1 - i];
                        if (d === 0) { if (result && result[result.length-1] !== '零') result += '零'; }
                        else result += digits[d] + u;
                      }
                      result = result.replace(/零+$/, '');
                      if (decPart === 0) result += '元整';
                      else if (decPart % 10 === 0) result += '元' + digits[Math.floor(decPart/10)] + '角';
                      else result += '元' + digits[Math.floor(decPart/10)] + '角' + digits[decPart%10] + '分';
                      return result;
                    })()}
                  </td>
                  <td className="px-1 py-1 text-center font-bold text-[#1A3A5C] border-r border-gray-300">¥{parseFloat(amount || '0').toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                  <td className="px-1 py-1 text-center"></td>
                </tr>
              </tfoot>
            </table>

            {/* 审批栏：仅报销人 + 经手人（手写签字样式） */}
            <div className="grid text-[10px]" style={{ gridTemplateColumns: '1fr 1fr' }}>
              <div className="px-2 py-1.5 border-r border-gray-200">
                <span className="text-gray-400">报销人：</span>
                <span
                  className="ml-1"
                  style={{
                    color: '#1a237e',
                  }}
                >{applicantName}</span>
              </div>
              <div className="px-2 py-1.5">
                <span className="text-gray-400">经手人：</span>
                <span
                  className="ml-1"
                  style={{
                    color: '#1a237e',
                  }}
                >
                  未填写
                </span>
              </div>
            </div>

            {/* 底部色条 */}
            <div style={{ height: 4, background: 'linear-gradient(90deg, #C9A84C 0%, #1A2B4A 100%)' }} />

          </div>

          {/* 重复账目警告 */}
          {duplicateWarnings.length > 0 && (
            <div className="mx-3 mt-1.5">
              {duplicateWarnings.map((w, idx) => (
                <div
                  key={idx}
                  className="animate-warn-flash flex items-center gap-3 px-4 py-3 border-2 border-[#C9A84C40] rounded-2xl cursor-pointer bg-white"
                  onClick={() => setLocation(`/ledger/${ledgerId}/transaction/${w.id}`)}
                >
                  <div className="flex-shrink-0 flex items-center justify-center w-9 h-9 rounded-full bg-[#EEF2F8]">
                    <AlertTriangle className="animate-icon-pulse w-5 h-5 text-[#1A2B4A]" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-[#1A2B4A] leading-snug">{w.text}</p>
                    <p className="text-[11px] text-[#E57373] mt-0.5">点此查看，仍可继续提交</p>
                  </div>
                  <div className="flex-shrink-0 text-[#E57373] text-lg font-light">›</div>
                </div>
              ))}
            </div>
          )}

          </div>{/* 关闭固定内容区；AI 只读浏览不被禁用表单阻断 */}

          {/* 提交按鈕（固定在底部） */}
          <div className="flex-shrink-0 px-4 pt-3 pb-4 bg-white" style={{ borderTop: '1px solid #E2E8F0' }}>
            {ajSubmitError && <p role="alert" className="mb-2 whitespace-pre-wrap break-words rounded-md bg-red-50 p-2 text-xs text-red-800">{ajSubmitError}</p>}
            {ajSubmittedRecordId !== null ? (
              <div className="space-y-2">
                <p role="status" className="text-xs text-[#1A2B4A]">申请已保存。尚未执行 AI 识别或审批，不会自动消耗 AI 额度。</p>
                {ajSubmittedRecordId > 0 && <button type="button" onClick={() => setLocation(`/ledger/${ledgerId}/transaction/${ajSubmittedRecordId}`)} className="min-h-11 w-full rounded-lg bg-[#1A2B4A] px-3 py-3 text-sm font-semibold text-white">前往已保存原单 · AI 照片核对</button>}
                <button type="button" onClick={() => setLocation(`/ledger/${ledgerId}`)} className="min-h-10 w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-[#1A2B4A]">返回原单列表</button>
              </div>
            ) : <>
            {(() => {
              const isReady = !!(amount && Number.isFinite(Number(amount)) && Number(amount) > 0 && uploadedImages.length > 0);
              return (
                  <>
                    <div className="text-center text-xs text-gray-400 mb-2">
                      {isEditMode ? '保存只修改原单；再次提交成功才进入申请中' : isReady ? '信息已完整，提交后管理员将收到通知' : '请填写金额并上传发票/凭证后提交'}
                    </div>
                    <button
                      className="w-full text-white py-4 rounded-2xl text-base font-bold shadow-md tracking-wider transition-all duration-300"
                    style={{
                      background: isReady ? 'linear-gradient(135deg, #1A6B4A 0%, #2E9E6B 100%)' : '#B0B8C4',
                      opacity: 1,
                      cursor: isReady ? 'pointer' : 'not-allowed'
                    }}
                    disabled={!ledger || !isReady || isSaving || pendingFiles.length > 0 || isAJEditBlocked || (isEditMode && !editTransaction) || (!isEditMode && !selectedCompany)}
                    onClick={() => {
                      if (!isReady) {
                        if (!amount || parseFloat(amount) <= 0) {
                          alert('请先填写报销金额');
                        } else if (uploadedImages.length === 0) {
                          alert('请至少上传一张发票或凭证');
                        }
                        return;
                      }
                      handleSave();
                    }}
                  >
                    {isSaving ? (ajSaveAction === 'resubmit' ? '保存并再次提交中...' : '保存中...') : isEditMode ? '保存修改' : '提交申请'}
                  </button>
                  {canResubmitAJ && (
                    <button className="w-full mt-2 py-3 rounded-2xl border border-[#1A2B4A] text-[#1A2B4A] font-bold disabled:opacity-50" disabled={!isReady || isSaving || pendingFiles.length > 0} onClick={() => saveTransaction(true)}>
                      {isSaving && ajSaveAction === 'resubmit' ? '再次提交中...' : '再次提交'}
                    </button>
                  )}
                </>
              );
            })()}
            </>}
          </div>
        </div>
      ) : isCustomAA ? (
        <div className="flex-1 overflow-y-auto flex flex-col bg-[#F4F6F9]">
          {/* ===== 历史出入金折叠面板（独立于余额记录） ===== */}
          <div className="bg-white mx-3 mt-3 rounded-2xl overflow-hidden flex-shrink-0" style={{ boxShadow: '0 2px 12px rgba(0,0,0,0.07)', border: '1px solid #F0E8E0' }}>
            {/* 折叠头部 */}
            <button
              className="w-full px-5 py-4 flex items-center justify-between active:bg-gray-50 transition-colors"
              onClick={() => setTransferPanelOpen(!transferPanelOpen)}
            >
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-[#1A2B4A]">历史提现</span>
                <span className="text-xs text-gray-400">
                  {transferSummary.records.length > 0 ? `${transferSummary.records.length}笔` : '暂无记录'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {transferSummary.totalWithdraw > 0 && (
                  <span className="text-sm font-semibold text-[#1A2B4A]">
                    {transferSummary.totalWithdraw.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                )}
                <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform duration-300 ${transferPanelOpen ? 'rotate-180' : ''}`} />
              </div>
            </button>

            {/* 折叠内容 */}
            <div className={`overflow-hidden transition-all duration-300 ${transferPanelOpen ? 'max-h-[2000px] opacity-100' : 'max-h-0 opacity-0'}`}>
              <div style={{ borderTop: '1px solid #F5F5F5' }}>
                {/* 汇总信息 */}
                <div className="px-5 py-3 text-xs text-gray-500" style={{ borderBottom: '1px solid #F5F5F5' }}>
                  <span>累计提现: <span className="text-[#1A2B4A] font-semibold">{transferSummary.totalWithdraw.toLocaleString('zh-CN', { minimumFractionDigits: 2 })}</span></span>
                </div>

                {/* 历史记录列表 */}
                {transferSummary.records.length > 0 && (
                  <div className="max-h-[200px] overflow-y-auto">
                    {transferSummary.records.map((record: any) => {
                      const noteText = record.description?.includes(':') ? record.description.split(':').slice(1).join(':') : '';
                      return (
                        <div key={record.id} className="px-5 py-2.5 flex items-center gap-3" style={{ borderBottom: '1px solid #FAFAFA' }}>
                          <div className="w-1.5 h-1.5 rounded-full flex-shrink-0 bg-[#E53935]" />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1">
                              <span className="text-xs font-medium text-gray-700">提现</span>
                              {noteText && <span className="text-[11px] text-gray-400 truncate">- {noteText}</span>}
                            </div>
                            <span className="text-[11px] text-gray-400">{record.recordDate || ''}</span>
                          </div>
                          <span className="text-sm font-semibold text-[#1A2B4A]">
                            {Number(record.amount).toLocaleString('zh-CN', { minimumFractionDigits: 2 })}
                          </span>
                          {userRole === 'owner' && (
                            <button
                              className="w-6 h-6 flex items-center justify-center rounded-full bg-gray-100 text-gray-400 active:bg-red-50 active:text-red-500 flex-shrink-0"
                              onClick={(e) => { e.stopPropagation(); deleteTransferMutation.mutate({ recordId: record.id }); }}
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* 添加提现 - 仅 owner 可操作 */}
                {userRole === 'owner' && (
                <div className="px-5 py-4" style={{ borderTop: '1px solid #F5F5F5' }}>
                  <div className="text-xs text-gray-400 mb-3 font-medium">添加提现记录</div>
                  {ledgerId === 37 && (
                    <label className="block mb-2 text-xs text-gray-500">
                      提现日期
                      <input type="date" value={formatLedgerRecordDate(transferDate)}
                        max={getBeijingLedgerRecordToday()}
                        onChange={(event) => setTransferDate(new Date(`${event.target.value}T00:00:00`))}
                        className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" />
                    </label>
                  )}
                  {/* 金额输入 */}
                  <div className="flex gap-2 mb-2">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={transferAmount}
                      placeholder="输入提现金额"
                      onChange={(e) => {
                        const val = e.target.value;
                        if (/^\d*\.?\d{0,2}$/.test(val) || val === '') setTransferAmount(val);
                      }}
                      className="flex-1 text-sm bg-gray-50 rounded-xl px-3 py-2.5 outline-none text-gray-700 placeholder-gray-300"
                    />
                    <button
                      className="px-5 py-2.5 rounded-xl text-sm font-medium text-white active:opacity-80 bg-[#E53935]"
                      onClick={handleSaveTransfer}
                    >
                      确认提现
                    </button>
                  </div>
                  {/* 备注 */}
                  <input
                    type="text"
                    value={transferNote}
                    placeholder="备注（选填）"
                    onChange={(e) => setTransferNote(e.target.value)}
                    className="w-full text-xs bg-gray-50 rounded-xl px-3 py-2 outline-none text-gray-600 placeholder-gray-300"
                  />
                </div>
                )}
              </div>
            </div>
          </div>

          {/* ===== 增减本金折叠面板（独立于出入利润） ===== */}
          <div className="bg-white mx-3 mt-3 rounded-2xl overflow-hidden flex-shrink-0" style={{ boxShadow: '0 2px 12px rgba(0,0,0,0.07)', border: '1px solid #F0E8E0' }}>
            {/* 折叠头部 */}
            <button
              className="w-full px-5 py-4 flex items-center justify-between active:bg-gray-50 transition-colors"
              onClick={() => setCapitalPanelOpen(!capitalPanelOpen)}
            >
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-[#1A2B4A]">增减本金</span>
                <span className="text-xs text-gray-400">
                  {capitalSummary.records.length > 0 ? `${capitalSummary.records.length}笔` : '暂无记录'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {capitalSummary.net !== 0 && (
                  <span className={`text-sm font-semibold ${capitalSummary.net > 0 ? 'text-[#1976D2]' : 'text-[#F57C00]'}`}>
                    {capitalSummary.net > 0 ? '+' : ''}{capitalSummary.net.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                )}
                <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform duration-300 ${capitalPanelOpen ? 'rotate-180' : ''}`} />
              </div>
            </button>

            {/* 折叠内容 */}
            <div className={`overflow-hidden transition-all duration-300 ${capitalPanelOpen ? 'max-h-[2000px] opacity-100' : 'max-h-0 opacity-0'}`}>
              <div style={{ borderTop: '1px solid #F5F5F5' }}>
                {/* 汇总信息 */}
                <div className="px-5 py-3 flex gap-4 text-xs text-gray-500" style={{ borderBottom: '1px solid #F5F5F5' }}>
                  <span>增加: <span className="text-[#1976D2] font-semibold">+{capitalSummary.totalAdd.toLocaleString('zh-CN', { minimumFractionDigits: 2 })}</span></span>
                  <span>减少: <span className="text-[#F57C00] font-semibold">-{capitalSummary.totalReduce.toLocaleString('zh-CN', { minimumFractionDigits: 2 })}</span></span>
                </div>

                {/* 历史记录列表 */}
                {capitalSummary.records.length > 0 && (
                  <div className="max-h-[200px] overflow-y-auto">
                    {capitalSummary.records.map((record: any) => {
                      const isAdd = record.description?.startsWith('capital_add');
                      const noteText = record.description?.includes(':') ? record.description.split(':').slice(1).join(':') : '';
                      return (
                        <div key={record.id} className="px-5 py-2.5 flex items-center gap-3" style={{ borderBottom: '1px solid #FAFAFA' }}>
                          <div className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${isAdd ? 'bg-[#1976D2]' : 'bg-[#F57C00]'}`} />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1">
                              <span className="text-xs font-medium text-gray-700">{isAdd ? '增加本金' : '减少本金'}</span>
                              {noteText && <span className="text-[11px] text-gray-400 truncate">- {noteText}</span>}
                            </div>
                            <span className="text-[11px] text-gray-400">{record.recordDate || ''}</span>
                          </div>
                          <span className={`text-sm font-semibold ${isAdd ? 'text-[#1976D2]' : 'text-[#F57C00]'}`}>
                            {isAdd ? '+' : '-'}{Number(record.amount).toLocaleString('zh-CN', { minimumFractionDigits: 2 })}
                          </span>
                          {userRole === 'owner' && (
                            <button
                              className="w-6 h-6 flex items-center justify-center rounded-full bg-gray-100 text-gray-400 active:bg-orange-50 active:text-orange-500 flex-shrink-0"
                              onClick={(e) => { e.stopPropagation(); deleteCapitalMutation.mutate({ recordId: record.id }); }}
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* 添加新本金变动 - 仅 owner 可操作 */}
                {userRole === 'owner' && (
                <div className="px-5 py-4" style={{ borderTop: '1px solid #F5F5F5' }}>
                  <div className="text-xs text-gray-400 mb-3 font-medium">添加本金变动</div>
                  {ledgerId === 37 && (
                    <label className="block mb-2 text-xs text-gray-500">
                      本金变动日期
                      <input type="date" value={formatLedgerRecordDate(capitalDate)}
                        max={getBeijingLedgerRecordToday()}
                        onChange={(event) => setCapitalDate(new Date(`${event.target.value}T00:00:00`))}
                        className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" />
                    </label>
                  )}
                  {/* 类型切换 */}
                  <div className="flex gap-2 mb-3">
                    <button
                      className={`flex-1 py-2 rounded-lg text-xs font-medium transition-all ${
                        capitalSubType === 'capital_add' ? 'bg-[#1976D2] text-white' : 'bg-gray-100 text-gray-600'
                      }`}
                      onClick={() => setCapitalSubType('capital_add')}
                    >
                      增加本金
                    </button>
                    <button
                      className={`flex-1 py-2 rounded-lg text-xs font-medium transition-all ${
                        capitalSubType === 'capital_reduce' ? 'bg-[#F57C00] text-white' : 'bg-gray-100 text-gray-600'
                      }`}
                      onClick={() => setCapitalSubType('capital_reduce')}
                    >
                      减少本金
                    </button>
                  </div>
                  {/* 金额输入 */}
                  <div className="flex gap-2 mb-2">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={capitalAmount}
                      placeholder="输入金额"
                      onChange={(e) => {
                        const val = e.target.value;
                        if (/^\d*\.?\d{0,2}$/.test(val) || val === '') setCapitalAmount(val);
                      }}
                      className="flex-1 text-sm bg-gray-50 rounded-xl px-3 py-2.5 outline-none text-gray-700 placeholder-gray-300"
                    />
                    <button
                      className={`px-5 py-2.5 rounded-xl text-sm font-medium text-white active:opacity-80 ${
                        capitalSubType === 'capital_add' ? 'bg-[#1976D2]' : 'bg-[#F57C00]'
                      }`}
                      onClick={handleSaveCapital}
                    >
                      {capitalSubType === 'capital_add' ? '确认增加' : '确认减少'}
                    </button>
                  </div>
                  {/* 备注 */}
                  <input
                    type="text"
                    value={capitalNote}
                    placeholder="备注（选填）"
                    onChange={(e) => setCapitalNote(e.target.value)}
                    className="w-full text-xs bg-gray-50 rounded-xl px-3 py-2 outline-none text-gray-600 placeholder-gray-300"
                  />
                </div>
                )}
              </div>
            </div>
          </div>

          {/* ===== 余额记录区（独立） ===== */}
          <div className="bg-white mx-3 mt-3 rounded-2xl overflow-hidden flex-shrink-0" style={{ boxShadow: '0 2px 12px rgba(0,0,0,0.07)', border: '1px solid #F0E8E0' }}>

            {/* 金额输入区 */}
            <div className="px-5 pt-5 pb-4" style={{ borderBottom: '1px solid #F5F5F5' }}>
              <div className="text-xs text-gray-400 mb-2 font-medium tracking-widest uppercase">余额记录</div>
              <div className="inline-flex items-end w-full">
                <input
                  type="text"
                  inputMode="decimal"
                  value={amount || ""}
                  placeholder="0.00"
                  onChange={(e) => {
                    const val = e.target.value;
                    if (/^\d*\.?\d{0,2}$/.test(val) || val === "") {
                      setAmount(val);
                    }
                  }}
                  className="text-5xl font-light text-[#222222] bg-transparent border-none outline-none w-0 flex-1 placeholder-gray-200"
                  style={{ caretColor: '#1A2B4A' }}
                  autoComplete="off"
                />
                <div className="text-base font-medium text-gray-400 mb-1.5 ml-2 flex-shrink-0">
                  {(() => {
                    const currencyMap: Record<string, string> = { CNY: "元", USD: "USD", JPY: "JPY", EUR: "EUR", HKD: "HKD", GBP: "GBP", USDT: "USDT" };
                    const currency = (ledger as any)?.currency || "CNY";
                    return currencyMap[currency] || currency;
                  })()}
                </div>
              </div>
              {/* 客户前端显示余额预览提示（当有提现时显示） */}
              {(() => {
                if (!amount || parseFloat(amount) <= 0) return null;
                const withdrawAbs = Math.abs(transferSummary.totalWithdraw);
                const hasWithdraw = withdrawAbs > 0;
                if (!hasWithdraw) return null;
                // 客户前端显示余额 = 当前输入余额 + |历史提现|
                // 注意：本金变动不叠加，因为登记员录入的余额已经包含了本金变动后的实际账户数字
                const inputBalance = parseFloat(amount);
                const displayBalance = inputBalance + withdrawAbs;
                // 构建公式各项
                const parts: string[] = [`余额 ${inputBalance.toLocaleString('zh-CN', { minimumFractionDigits: 2 })}`];
                parts.push(`提现 ${withdrawAbs.toLocaleString('zh-CN', { minimumFractionDigits: 2 })}`);

                return (
                  <div className="mt-3 px-1 text-xs text-gray-400 space-y-1">
                    <div className="text-[10px] text-gray-300 mb-1">-- 客户前端显示预览 --</div>
                    <div>
                      <span>客户看到的余额: </span>
                      <span className="text-[#1A2B4A] font-semibold">
                        {displayBalance.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </div>
                    <div className="text-[10px] text-gray-300">
                      = {parts.join(' + ')}
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* 分类选择区 */}
            <div className="px-5 py-4" style={{ borderBottom: '1px solid #F5F5F5' }}>
              <div className="text-xs text-gray-400 mb-3 font-medium tracking-widest uppercase">分类</div>
              {legacyCategoryLabel && (
                <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5">
                  <div className="text-xs font-medium text-amber-800">历史分类：{legacyCategoryLabel}</div>
                  <div className="mt-1 text-[11px] leading-4 text-amber-700">
                    该账目创建于收支分类独立之前，保存时会保留原分类。
                  </div>
                </div>
              )}
              {categoryLevels.map((cats, level) => {
                // custom_aa管理员模式：URL中有categoryId时，只显示该单个标签（不显示其他用户标签）
                const urlCategoryId = urlParams.get('categoryId') ? parseInt(urlParams.get('categoryId')!) : null;
                const isAdminViewMode = isCustomAA && (userRole === 'admin' || userRole === 'owner') && !!urlCategoryId;
                const filteredCats = (isCustomAA && level === 0)
                  ? (isAdminViewMode
                    ? cats.filter((c: any) => c.id === urlCategoryId)
                    : cats.filter((c: any) => !c.isDefault && c.id > 10))
                  : cats;
                if (filteredCats.length === 0) return null;
                if (isCustomAA && level > 0) return null;
                return (
                  <div key={level} className="flex flex-wrap gap-2.5">
                    {filteredCats.map((category: any, index: number) => {
                      const isSelected = selectedCategoryPath[level] === category.id;
                      const colorClass = themeColors[index % themeColors.length];
                      return (
                        <button
                          key={category.id}
                          className={`px-4 py-2.5 rounded-xl text-sm font-medium transition-all ${
                            isSelected
                              ? `${colorClass} text-white shadow-sm scale-105`
                              : "bg-gray-100 text-gray-600"
                          }`}
                          style={{ minWidth: '56px' }}
                          onClick={() => handleCategorySelect(category.id, level)}
                        >
                          {category.name}
                        </button>
                      );
                    })}
                    {level === 0 && canManageCategories && (
                      <button
                        className="px-4 py-2.5 rounded-xl text-sm bg-white border border-dashed border-[#1A2B4A] text-[#1A2B4A] flex items-center gap-1"
                        onClick={() => setLocation(categoryManagePath)}
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                );
              })}
              {isCustomAA && canManageCategories && (categoryLevels[0] || []).filter((c: any) => !c.isDefault && c.id > 10).length === 0 && (
                <button
                  className="w-full mt-3 py-3 rounded-xl border border-dashed border-[#1A2B4A]/30 text-[#1A2B4A] flex items-center justify-center gap-2 text-sm active:bg-gray-50"
                  onClick={() => setLocation(categoryManagePath)}
                >
                  <Plus className="w-4 h-4" />
                  还没有分类，添加分类
                </button>
              )}
              {isLoadingTop && <div className="text-xs text-gray-400 mt-2">加载分类中...</div>}
            </div>

            {/* 日期选择区 */}
            <button
              className="w-full px-5 py-4 flex items-center justify-between active:bg-gray-50 transition-colors"
              onClick={() => setIsDateSheetOpen(true)}
            >
              <div className="flex items-center gap-2.5">
                <Calendar className="w-5 h-5 text-[#1A2B4A]" />
                <span className="text-sm font-medium text-gray-500">日期</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-base font-semibold text-[#222222]">
                  {selectedDate.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' })}
                </span>
                <ChevronRight className="w-4 h-4 text-gray-400" />
              </div>
            </button>
          </div>

          {/* 图片上传区域（custom_aa管理员可用） */}
          {isCustomAA && (userRole === 'admin' || userRole === 'owner') && (
            <div className="mx-3 mt-3 bg-white rounded-2xl" style={{ boxShadow: '0 2px 12px rgba(0,0,0,0.07)', border: '1px solid #F0E8E0' }}>
              <div className="px-5 py-4">
                <div className="text-xs text-gray-400 mb-3 font-medium tracking-widest uppercase">图片（选填）</div>
                {/* custom_aa 专用的隐藏 file input */}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={async (e) => {
                    const files = e.target.files;
                    if (!files || files.length === 0) return;
                    const MAX_IMAGES = 10;
                    const remaining = MAX_IMAGES - uploadedImages.length;
                    if (remaining <= 0) { toast.error('最多只能上传10张图片'); e.target.value = ''; return; }
                    const filesToProcess = Array.from(files).slice(0, remaining);
                    // 先生成预览，弹出确认弹窗
                    const previews = filesToProcess.map(f => ({ file: f, previewUrl: URL.createObjectURL(f) }));
                    setPendingPreviewIndex(0);
                    setPendingFiles(previews);
                    setPendingUploadCallback(() => async (confirmedFiles: File[]) => {
                      const toastId = toast.loading(`上传中...`);
                      try {
                        const uploadedUrls: string[] = [];
                        for (const file of confirmedFiles) {
                          const { base64 } = await autoCompressImage(file, 'receipt');
                          const result = await uploadImageMutation.mutateAsync({ imageData: base64 });
                          if (result.success && result.imageUrl) uploadedUrls.push(result.imageUrl);
                        }
                        if (uploadedUrls.length > 0) {
                          setUploadedImages(prev => [...prev, ...uploadedUrls].slice(0, MAX_IMAGES));
                          toast.success(`成功上传 ${uploadedUrls.length} 张图片`, { id: toastId });
                        } else {
                          toast.dismiss(toastId);
                        }
                      } catch (error) {
                        console.error('图片上传失败:', error);
                        toast.error('图片上传失败，请重试', { id: toastId });
                      }
                    });
                    e.target.value = '';
                  }}
                />
                <div className="flex flex-wrap gap-2">
                  {uploadedImages.map((image, index) => (
                    <div key={index} className="relative w-20 h-20">
                      <img
                        src={image}
                        alt={`图片${index + 1}`}
                        className="w-full h-full object-cover rounded-xl"
                      />
                      <button
                        className="absolute -top-2 -right-2 w-5 h-5 bg-[#D32F2F] text-white rounded-full flex items-center justify-center"
                        onClick={() => setUploadedImages(prev => prev.filter((_, i) => i !== index))}
                      >
                        <X className="w-3 h-3" />
                      </button>
                      <button
                        className="absolute bottom-0.5 right-0.5 w-5 h-5 bg-black/50 text-white rounded flex items-center justify-center"
                        onClick={() => setPreviewImageUrl(image)}
                      >
                        <ZoomIn className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                  {uploadedImages.length < 10 && (
                    <button
                      className="w-20 h-20 rounded-xl border-2 border-dashed border-gray-300 flex flex-col items-center justify-center gap-1 text-gray-400 active:bg-gray-50"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <ImageIcon className="w-6 h-6" />
                      <span className="text-xs">{uploadedImages.length > 0 ? `${uploadedImages.length}/10` : '添加图片'}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 股票代码输入区域（custom_aa管理员可用） */}
          {isCustomAA && (userRole === 'admin' || userRole === 'owner') && (
            <div className="mx-3 mt-3 bg-white rounded-2xl overflow-hidden" style={{ boxShadow: '0 2px 12px rgba(0,0,0,0.07)', border: '1px solid #F0E8E0' }}>
              <div className="px-5 py-4">
                <div className="text-xs text-gray-400 mb-3 font-medium tracking-widest uppercase">股票代码（选填）</div>
                <div className="space-y-2">
                  {stockInputs.map((stock, index) => (
                    <div key={index} className="flex items-center gap-2">
                      {/* 左半：输入框 */}
                      <div className="flex items-center bg-gray-50 rounded-xl px-3 py-2" style={{ width: '45%' }}>
                        <input
                          type="text"
                          placeholder={`代码 ${index + 1}`}
                          value={stock.code}
                          onChange={(e) => setStockInputs(prev => prev.map((s, i) => i === index ? { ...s, code: e.target.value.toUpperCase(), name: '' } : s))}
                          onBlur={(e) => handleQueryStock(index, e.target.value)}
                          className="w-full bg-transparent text-sm outline-none text-gray-800 placeholder-gray-300"
                          maxLength={10}
                        />
                      </div>
                      {/* 右半：股票名称 */}
                      <div className="flex-1 flex items-center px-2">
                        {stock.loading ? (
                          <span className="text-xs text-gray-400">查询中...</span>
                        ) : stock.name ? (
                          <span className={`text-sm font-medium truncate ${stock.name === '未找到' || stock.name === '查询失败' ? 'text-gray-400' : 'text-blue-600'}`}>{stock.name}</span>
                        ) : (
                          <span className="text-xs text-gray-300">失焦点自动查询</span>
                        )}
                      </div>
                      {stockInputs.length > 3 && (
                        <button
                          className="w-7 h-7 rounded-full bg-gray-100 flex items-center justify-center text-gray-400 flex-shrink-0"
                          onClick={() => setStockInputs(prev => prev.filter((_, i) => i !== index))}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                {stockInputs.length < 10 && (
                  <button
                    className="mt-2 flex items-center gap-1 text-xs text-blue-500 active:text-blue-700"
                    onClick={() => setStockInputs(prev => [...prev, { code: '', name: '', loading: false }])}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    添加股票
                  </button>
                )}
              </div>
            </div>
          )}

          {/* 重复账目警告 */}
          {duplicateWarnings.length > 0 && (
            <div className="mx-3 mt-3">
              {duplicateWarnings.map((w, idx) => (
                <div
                  key={idx}
                  className="animate-warn-flash flex items-center gap-3 px-4 py-3 border-2 border-[#C9A84C40] rounded-2xl cursor-pointer bg-white"
                  onClick={() => setLocation(`/ledger/${ledgerId}/transaction/${w.id}`)}
                >
                  <div className="flex-shrink-0 flex items-center justify-center w-9 h-9 rounded-full bg-[#EEF2F8]">
                    <AlertTriangle className="animate-icon-pulse w-5 h-5 text-[#1A2B4A]" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-[#1A2B4A] leading-snug">{w.text}</p>
                    <p className="text-[11px] text-[#E57373] mt-0.5">点此查看该账目，仍可继续保存</p>
                  </div>
                  <div className="flex-shrink-0 text-[#E57373] text-lg font-light">›</div>
                </div>
              ))}
            </div>
          )}
          <div className="flex-1" />
        </div>
      ) : (
      <>
      {/* 非custom_aa/custom_aj：原有金额输入 */}
      <div className="bg-white py-3 px-4 flex-shrink-0">
        <div className="inline-flex items-end w-full">
          <input
            type="text"
            inputMode="decimal"
            value={amount || ""}
            placeholder="0.00"
            onChange={(e) => {
              const val = e.target.value;
              // 只允许数字和小数点
              if (/^\d*\.?\d{0,2}$/.test(val) || val === "") {
                setAmount(val);
              }
            }}
            className="text-5xl font-light text-[#222222] bg-transparent border-none outline-none w-0 flex-1 placeholder-gray-300"
            style={{ caretColor: '#D32F2F' }}
            autoComplete="off"
          />
          <div className="text-sm font-medium text-gray-400 mb-1 ml-1 flex-shrink-0">
            {(() => {
              const currencyMap: Record<string, string> = {
                CNY: "元",
                USD: "USD",
                JPY: "JPY",
                EUR: "EUR",
                HKD: "HKD",
                GBP: "GBP",
                USDT: "USDT",
              };
              const currency = (ledger as any)?.currency || "CNY";
              return currencyMap[currency] || currency;
            })()}
          </div>
        </div>
      </div>

      {/* 可滚动内容区域（非custom_aa） */}
      <div className="flex-1 overflow-y-auto">
        {/* 多级分类选择 */}
        <div className="bg-white mt-1">
          {/* 一级分类标题 */}
          <div className="bg-[#FFF5F5] px-3 py-2 text-xs text-gray-500">选择分类</div>
          {legacyCategoryLabel && (
            <div className="mx-3 mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2">
              <div className="text-xs font-medium text-amber-800">历史分类：{legacyCategoryLabel}</div>
              <div className="mt-1 text-[11px] leading-4 text-amber-700">
                该账目创建于收支分类独立之前，保存时会保留原分类。
              </div>
            </div>
          )}

          {/* 渲染每一级分类 - 每级单独一行 */}
          {categoryLevels.map((cats, level) => {
            const filteredCats = (isCustomAA && level === 0)
              ? cats.filter((c: any) => !c.isDefault && c.id > 10)
              : cats;
            if (filteredCats.length === 0) return null;
            if (isCustomAA && level > 0) return null;
            
            return (
              <div key={level} className="border-t border-gray-100">
                <div className="p-3">
                  <div className="flex flex-wrap gap-2">
                    {filteredCats.map((category: any, index: number) => {
                      const isSelected = selectedCategoryPath[level] === category.id;
                      const colorClass = themeColors[index % themeColors.length];
                      
                      return (
                        <button
                          key={category.id}
                          className={`px-3 py-1.5 rounded text-xs transition-colors ${
                            isSelected
                              ? `${colorClass} text-white font-medium`
                              : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                          }`}
                          onClick={() => handleCategorySelect(category.id, level)}
                        >
                          {category.name}
                        </button>
                      );
                    })}
                    
                    {level === 0 && canManageCategories && (
                      <button
                        className="px-3 py-1.5 rounded text-xs bg-white border border-dashed border-[#D32F2F] text-[#D32F2F] flex items-center gap-1 hover:bg-red-50"
                        onClick={() => setLocation(categoryManagePath)}
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          {!isCustomAA && topCategories.length === 0 && !isLoadingTop && (
            <div className="p-4">
              <button
                className="w-full py-4 rounded-xl border border-dashed border-[#D32F2F]/30 text-[#D32F2F] flex flex-col items-center justify-center gap-2 active:bg-red-50"
                onClick={() => setLocation(categoryManagePath)}
              >
                <Plus className="w-5 h-5" />
                <span className="text-sm font-medium">
                  这个账本还没有{transactionType === "income" ? "收入" : "支出"}分类
                </span>
                <span className="text-xs text-gray-400">添加后即可继续记账</span>
              </button>
            </div>
          )}

          {isLoadingTop && (
            <div className="text-xs text-gray-400 p-3">加载分类中...</div>
          )}

        </div>



        {/* 账户选择 - custom_aa 不显示 */}
        {!isCustomAA && <div className="bg-white mt-1">
          <div className="bg-[#FFF5F5] px-3 py-2 text-xs text-gray-500">
            {transactionType === "expense" ? "付款方式" : "收款方式"}
          </div>
          <div className="p-3">
          <div className="flex flex-wrap gap-1.5">
            {accounts.map((account) => (
              <button
                key={account}
                className={`px-3 py-1.5 rounded text-xs ${
                  selectedAccounts.includes(account)
                    ? "bg-[#D32F2F] text-white"
                    : "bg-gray-100 text-gray-700"
                }`}
                onClick={() => {
                  if (selectedAccounts.includes(account)) {
                    // 取消选中
                    setSelectedAccounts(selectedAccounts.filter(a => a !== account));
                  } else {
                    // 添加选中
                    setSelectedAccounts([...selectedAccounts, account]);
                  }
                }}
              >
                {account}
              </button>
            ))}
          </div>
          </div>
        </div>}

        {/* 报销状态选择 - 根据功能开关显示 */}
        {ledger?.enableReimbursement === 1 && (
          <div className="bg-white mt-1">
            <div className="bg-[#FFF5F5] px-3 py-2 text-xs text-gray-500">
              报销状态
            </div>
            <div className="p-3">
              <button
                className={`px-3 py-1.5 rounded text-xs ${
                  reimbursementStatus === 'pending'
                    ? "bg-[#1976D2] text-white"
                    : "bg-gray-100 text-gray-700"
                }`}
                onClick={() => setReimbursementStatus(reimbursementStatus === 'pending' ? 'none' : 'pending')}
              >
                申请报销
              </button>
            </div>
          </div>
        )}

        {/* 待结功能 - 根据功能开关显示 */}
        {ledger?.enablePending === 1 && (
          <div className="bg-white mt-1">
            <div className="bg-[#FFF5F5] px-3 py-2 text-xs text-gray-500">
              待结状态
            </div>
            <div className="p-3 flex flex-col gap-3">
              <div className="flex gap-2">
                <button
                  className={`px-3 py-1.5 rounded text-xs ${
                    pendingType === 'receivable'
                      ? "bg-green-600 text-white"
                      : "bg-gray-100 text-gray-700"
                  }`}
                  onClick={() => {
                    setPendingType(pendingType === 'receivable' ? null : 'receivable');
                    if (pendingType === 'receivable') setPendingIncludeStats(1);
                  }}
                >
                  代收
                </button>
                <button
                  className={`px-3 py-1.5 rounded text-xs ${
                    pendingType === 'payable'
                      ? "bg-orange-600 text-white"
                      : "bg-gray-100 text-gray-700"
                  }`}
                  onClick={() => {
                    setPendingType(pendingType === 'payable' ? null : 'payable');
                    if (pendingType === 'payable') setPendingIncludeStats(1);
                  }}
                >
                  代付
                </button>
              </div>
              {/* 子选项：仅当选择了代收或代付时显示 */}
              {pendingType && (
                <div className="flex gap-2">
                  <button
                    className={`px-3 py-1.5 rounded text-xs border ${
                      pendingIncludeStats === 0
                        ? "bg-blue-600 text-white border-blue-600"
                        : "bg-white text-gray-700 border-gray-300"
                    }`}
                    onClick={() => setPendingIncludeStats(0)}
                  >
                    仅显示不计入
                  </button>
                  <button
                    className={`px-3 py-1.5 rounded text-xs border ${
                      pendingIncludeStats === 1
                        ? "bg-blue-600 text-white border-blue-600"
                        : "bg-white text-gray-700 border-gray-300"
                    }`}
                    onClick={() => setPendingIncludeStats(1)}
                  >
                    显示并计入
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* 共享账本：进货同时入库快捷衔接 */}
        {!isCustomAA && inventoryAvailable && !isEditMode && transactionType === "expense" && (
          <LedgerInventoryQuickLink
            ledgerId={ledgerId}
            amount={Math.abs(parseFloat(amount) || 0)}
            enabled={inventoryEnabled}
            onEnabledChange={setInventoryEnabled}
            lines={inventoryLines}
            onLinesChange={setInventoryLines}
          />
        )}

        {/* 备注输入 - custom_aa 不显示 */}
        {!isCustomAA && <div className="bg-white mt-1 flex items-stretch">
          <input
            type="text"
            placeholder="备注"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="flex-1 px-3 py-3 border-none outline-none text-sm text-gray-700"
          />
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={async (e) => {
              const files = e.target.files;
              if (!files || files.length === 0) return;

              const MAX_IMAGES = 5;
              const remaining = MAX_IMAGES - uploadedImages.length;
              if (remaining <= 0) {
                toast.error('最多只能上传5张图片');
                e.target.value = '';
                return;
              }

              const filesToUpload = Array.from(files).slice(0, remaining);
              // 先生成预览，弹出确认弹窗
              const previews = filesToUpload.map(f => ({ file: f, previewUrl: URL.createObjectURL(f) }));
              setPendingPreviewIndex(0);
              setPendingFiles(previews);
              setPendingUploadCallback(() => async (confirmedFiles: File[]) => {
                const toastId = toast.loading(`正在上传 ${confirmedFiles.length} 张图片...`);
                try {
                  const uploadedUrls: string[] = [];
                  for (const file of confirmedFiles) {
                    const { base64 } = await autoCompressImage(file, 'receipt');
                    const result = await uploadImageMutation.mutateAsync({ imageData: base64 });
                    if (result.success && result.imageUrl) {
                      uploadedUrls.push(result.imageUrl);
                    }
                  }
                  if (uploadedUrls.length > 0) {
                    setUploadedImages(prev => [...prev, ...uploadedUrls].slice(0, MAX_IMAGES));
                    toast.dismiss(toastId);
                    toast.success(`成功上传 ${uploadedUrls.length} 张图片`);
                  } else {
                    toast.dismiss(toastId);
                  }
              } catch (error) {
                toast.dismiss(toastId);
                console.error('图片上传失败:', error);
                toast.error('图片上传失败，请重试');
              }
              });
              e.target.value = '';
            }}
          />
          {!isCustomAA && <button 
            className="px-6 bg-[#D32F2F] text-white flex items-center gap-2"
            onClick={() => {
              if (uploadedImages.length >= 5) {
                toast.error('最多只能上传5张图片');
                return;
              }
              fileInputRef.current?.click();
            }}
          >
            <ImageIcon className="w-5 h-5" />
            <span className="text-sm font-medium">传图{uploadedImages.length > 0 ? `(${uploadedImages.length}/5)` : ''}</span>
          </button>}
        </div>}

        {/* 图片预览区域 */}
        {uploadedImages.length > 0 && (
          <div className="bg-white mt-1 p-3">
            <div className="flex flex-wrap gap-2">
              {uploadedImages.map((image, index) => (
                <div key={index} className="relative w-20 h-20">
                  <img
                    src={image}
                    alt={`上传图片${index + 1}`}
                    className="w-full h-full object-cover rounded"
                  />
                  <button
                    className="absolute -top-2 -right-2 w-5 h-5 bg-[#D32F2F] text-white rounded-full flex items-center justify-center text-xs"
                    onClick={() => {
                      setUploadedImages(prev => prev.filter((_, i) => i !== index));
                    }}
                  >
                    <X className="w-3 h-3" />
                  </button>
                  <button
                    className="absolute bottom-0.5 right-0.5 w-5 h-5 bg-black/50 text-white rounded flex items-center justify-center"
                    onClick={() => setPreviewImageUrl(image)}
                  >
                    <ZoomIn className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 底部工具栏 */}
        <div className="bg-white mt-1 p-3 mb-2">
          <div className="flex items-center justify-between text-xs">
            {!isCustomAA && <button className="flex items-center gap-1 text-[#757575]">
              <Link2 className="w-3.5 h-3.5" />
              <span>关联账户</span>
            </button>}
            <button 
              className="flex items-center gap-1 text-[#757575]"
              onClick={() => setIsDateSheetOpen(true)}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>{selectedDate.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' })}</span>
            </button>
            {!isCustomAA && <button 
              className="flex items-center gap-1 text-[#757575]"
              onClick={() => setIsPayerSheetOpen(true)}
            >
              <User className="w-3.5 h-3.5" />
              <span>{payer}</span>
            </button>}
          </div>
        </div>
      </div>

      {/* 重复账目警告提示 - 固定高度，不遗挡上方操作区 */}
      {duplicateWarnings.length > 0 && (
        <div className="flex-shrink-0 px-4 py-2 bg-white">
          {duplicateWarnings.map((w, idx) => (
            <div
              key={idx}
              className="animate-warn-flash flex items-center gap-3 px-4 py-3.5 border-2 border-[#FFCDD2] rounded-2xl cursor-pointer"
              onClick={() => setLocation(`/ledger/${ledgerId}/transaction/${w.id}`)}
            >
              {/* 闪动图标 */}
              <div className="flex-shrink-0 flex items-center justify-center w-10 h-10 rounded-full bg-[#FFEBEE]">
                <AlertTriangle className="animate-icon-pulse w-6 h-6 text-[#D32F2F]" />
              </div>
              {/* 文字区 */}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-[#D32F2F] leading-snug">{w.text}</p>
                <p className="text-[11px] text-[#E57373] mt-1">点此查看该账目，仍可继续保存</p>
              </div>
              {/* 右箭头 */}
              <div className="flex-shrink-0 text-[#E57373] text-lg font-light">›</div>
            </div>
          ))}
        </div>
      )}

      {/* 底部保存按鈕 */}
      <div className="flex-shrink-0 p-3 bg-white border-t">
        <button
          className="w-full bg-[#D32F2F] text-white py-3 rounded-lg text-base font-semibold active:bg-[#B71C1C] disabled:opacity-50"
          onClick={handleSave}
          disabled={addTransactionMutation.isPending || updateTransactionMutation.isPending}
        >
          {addTransactionMutation.isPending || updateTransactionMutation.isPending ? '保存中…' : '保存'}
        </button>
      </div>
      </>
      )}

      {/* 底部保存按鈕（custom_aa 专用，固定在底部，仅用于余额记录） */}
      {isCustomAA && (
        <div className="flex-shrink-0 p-4 bg-white" style={{ borderTop: '1px solid #F0E8E0' }}>
          <button
            className="w-full text-white py-4 rounded-2xl text-base font-semibold shadow-sm active:opacity-80 bg-[#D32F2F] disabled:opacity-50"
            onClick={handleSave}
            disabled={addTransactionMutation.isPending || updateTransactionMutation.isPending}
          >
            {addTransactionMutation.isPending || updateTransactionMutation.isPending ? '保存中…' : '保存'}
          </button>
        </div>
      )}
      {/* AJ企业选择弹窗 */}
      {isCustomAJ && showCompanyPicker && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-end" onClick={() => setShowCompanyPicker(false)}>
          <div className="bg-white w-full rounded-t-2xl max-h-[60vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between p-4 border-b border-gray-100">
              <div className="font-semibold text-gray-800">选择服务企业</div>
              <button onClick={() => setShowCompanyPicker(false)} className="w-8 h-8 flex items-center justify-center rounded-full bg-gray-100">
                <span className="text-gray-500 text-lg leading-none">×</span>
              </button>
            </div>
            <div className="p-4">
              {!ajCompanies || (ajCompanies as any[]).length === 0 ? (
                <div className="text-center py-8 text-gray-400 text-sm">
                  暂无可用企业
                  <div className="text-xs mt-1">请联系管理员为您开通企业访问权限</div>
                </div>
              ) : (
                <div className="space-y-2">
                  {(ajCompanies as any[]).map((company: any) => (
                    <div
                      key={company.id}
                      className={`w-full rounded-xl transition-colors ${
                        selectedCompanyId === company.id ? 'bg-[#1A2B4A]' : 'bg-gray-50'
                      }`}
                    >
                      <button
                        className="w-full text-left px-4 py-3"
                        onClick={() => { setSelectedCompanyId(company.id); setShowCompanyPicker(false); }}
                      >
                        <div className={`font-medium text-sm ${selectedCompanyId === company.id ? 'text-white' : 'text-gray-800'}`}>{company.name}</div>
                        {company.taxNo && (
                          <div className={`text-xs mt-0.5 ${selectedCompanyId === company.id ? 'text-white/70' : 'text-gray-400'}`}>税号：{company.taxNo}</div>
                        )}
                      </button>
                      {/* 开票信息展示与复制 */}
                      {(company.address || company.phone || company.bankName || company.bankAccount) && (
                        <div className={`px-4 pb-3 space-y-1 border-t ${selectedCompanyId === company.id ? 'border-white/20' : 'border-gray-200'}`}>
                          <div className={`text-xs font-medium mt-2 mb-1 ${selectedCompanyId === company.id ? 'text-white/80' : 'text-gray-500'}`}>开票信息</div>
                          {company.address && (
                            <div className="flex items-center justify-between gap-2">
                              <span className={`text-xs flex-1 ${selectedCompanyId === company.id ? 'text-white/70' : 'text-gray-500'}`}>地址：{company.address}</span>
                              <button
                                className={`text-xs px-2 py-0.5 rounded flex-shrink-0 ${selectedCompanyId === company.id ? 'bg-white/20 text-white' : 'bg-gray-200 text-gray-600'}`}
                                onClick={(e) => { e.stopPropagation(); navigator.clipboard.writeText(company.address); }}
                              >复制</button>
                            </div>
                          )}
                          {company.phone && (
                            <div className="flex items-center justify-between gap-2">
                              <span className={`text-xs flex-1 ${selectedCompanyId === company.id ? 'text-white/70' : 'text-gray-500'}`}>电话：{company.phone}</span>
                              <button
                                className={`text-xs px-2 py-0.5 rounded flex-shrink-0 ${selectedCompanyId === company.id ? 'bg-white/20 text-white' : 'bg-gray-200 text-gray-600'}`}
                                onClick={(e) => { e.stopPropagation(); navigator.clipboard.writeText(company.phone); }}
                              >复制</button>
                            </div>
                          )}
                          {company.bankName && (
                            <div className="flex items-center justify-between gap-2">
                              <span className={`text-xs flex-1 ${selectedCompanyId === company.id ? 'text-white/70' : 'text-gray-500'}`}>开户行：{company.bankName}</span>
                              <button
                                className={`text-xs px-2 py-0.5 rounded flex-shrink-0 ${selectedCompanyId === company.id ? 'bg-white/20 text-white' : 'bg-gray-200 text-gray-600'}`}
                                onClick={(e) => { e.stopPropagation(); navigator.clipboard.writeText(company.bankName); }}
                              >复制</button>
                            </div>
                          )}
                          {company.bankAccount && (
                            <div className="flex items-center justify-between gap-2">
                              <span className={`text-xs flex-1 ${selectedCompanyId === company.id ? 'text-white/70' : 'text-gray-500'}`}>账号：{company.bankAccount}</span>
                              <button
                                className={`text-xs px-2 py-0.5 rounded flex-shrink-0 ${selectedCompanyId === company.id ? 'bg-white/20 text-white' : 'bg-gray-200 text-gray-600'}`}
                                onClick={(e) => { e.stopPropagation(); navigator.clipboard.writeText(company.bankAccount); }}
                              >复制</button>
                            </div>
                          )}
                          {/* 一键复制全部开票信息 */}
                          <button
                            className={`w-full mt-2 text-xs py-1.5 rounded ${selectedCompanyId === company.id ? 'bg-white/20 text-white' : 'bg-[#1A2B4A]/10 text-[#1A2B4A]'}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              const info = [
                                company.name,
                                company.taxNo ? `税号：${company.taxNo}` : '',
                                company.address ? `地址：${company.address}` : '',
                                company.phone ? `电话：${company.phone}` : '',
                                company.bankName ? `开户行：${company.bankName}` : '',
                                company.bankAccount ? `账号：${company.bankAccount}` : '',
                              ].filter(Boolean).join('\n');
                              navigator.clipboard.writeText(info);
                            }}
                          >一键复制全部开票信息</button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {isCustomAJ && viewAsUserId && viewAsUserInfo && (
        <div className="flex-shrink-0 px-4 py-2" style={{ backgroundColor: '#F59E0B' }}>
          <div className="flex items-center justify-center gap-1.5 text-sm font-medium" style={{ color: '#1A2340' }}>
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
            <span>正在以 <strong>{viewAsUserInfo.name}</strong> 的视角提交申请</span>
          </div>
        </div>
      )}
      {/* isCustomAJ 提交按鈕已移入内容区内部 */}

      {/* 日期选择抽屉 */}
      <Sheet open={isDateSheetOpen} onOpenChange={setIsDateSheetOpen}>
        <SheetContent side="bottom" className="h-auto max-h-[90vh] overflow-y-auto">
          <div className="p-4 max-w-lg mx-auto">
            {ledgerId === 37 && <label className="block mb-3 text-sm text-gray-600">
              账目日期
              <input
                type="date"
                value={selectedDateStr}
                max={ledgerId === 37 ? getBeijingLedgerRecordToday() : undefined}
                onChange={(event) => {
                  if (!event.target.value) return;
                  handleDateSelect(new Date(`${event.target.value}T00:00:00`));
                }}
                className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
              />
            </label>}
            {recordDateError && <p role="alert" className="mb-3 text-sm text-red-600">{recordDateError}，请选择今天或历史日期后保存。</p>}
            {/* 日期导航 */}
            <div className="flex items-center mb-3 relative">
              {/* 外层箭头 - 控制年份 */}
              <button onClick={prevYear} className="p-1.5">
                <ChevronLeft className="w-5 h-5 text-gray-400" />
              </button>
              
              {/* 内层箭头 - 控制月份 */}
              <button onClick={prevMonth} className="p-1.5">
                <ChevronLeft className="w-5 h-5 text-[#D32F2F]" />
              </button>
              
              {/* 年月显示 */}
              <div className="text-base font-medium mx-3">
                {calendarMonth.getFullYear()}年{calendarMonth.getMonth() + 1}月
              </div>
              
              {/* 内层箭头 - 控制月份 */}
              <button onClick={nextMonth} className="p-1.5">
                <ChevronRight className="w-5 h-5 text-[#D32F2F]" />
              </button>
              
              {/* 外层箭头 - 控制年份 */}
              <button onClick={nextYear} className="p-1.5">
                <ChevronRight className="w-5 h-5 text-gray-400" />
              </button>
              
              {/* 今天按钮 */}
              <button
                onClick={goToToday}
                className="ml-auto px-3 py-1 text-sm text-[#D32F2F] border-2 border-[#D32F2F] rounded-full"
              >
                今天
              </button>
            </div>

            {/* 星期标题 */}
            <div className="grid grid-cols-7 gap-1 mb-1">
              {weekDays.map((day) => (
                <div key={day} className="text-center text-xs text-[#D32F2F] py-0.5">
                  {day}
                </div>
              ))}
            </div>

            {/* 日期网格 - 使用固定高度而非 aspect-square，确保电脑端完整显示 */}
            <div className="grid grid-cols-7 gap-1">
              {calendarDays.map((day, index) => {
                const isCurrentMonth = day.getMonth() === calendarMonth.getMonth();
                const isSelected = isSameDay(day, selectedDate);
                const isTodayDate = isToday(day);
                const nonTradingLabel = isCurrentMonth ? isNonTradingDay(day) : null;
                const dateError = getLedgerRecordDateError(ledgerId, formatLedgerRecordDate(day));
                const isDisabled = !!nonTradingLabel || !!dateError;

                return (
                  <button
                    key={index}
                    onClick={() => handleDateSelect(day)}
                    disabled={isDisabled}
                    title={dateError || undefined}
                    className={`
                      h-9 sm:h-10 flex flex-col items-center justify-center text-sm rounded
                      ${!isCurrentMonth ? "text-gray-300" : ""}
                      ${isDisabled ? "bg-gray-100 text-gray-400 cursor-not-allowed" : ""}
                      ${isSelected && !isDisabled ? "bg-[#D32F2F] text-white font-semibold" : ""}
                      ${isTodayDate && !isSelected && !isDisabled ? "border border-[#D32F2F]" : ""}
                      ${isCurrentMonth && !isSelected && !isDisabled ? "hover:bg-gray-100 text-[#222222]" : ""}
                    `}
                  >
                    <span className="leading-none">{day.getDate()}</span>
                    {nonTradingLabel && (
                      <span className="text-[9px] leading-none mt-0.5 text-gray-400">{nonTradingLabel}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {/* 37号账本：同一日期同一标签重复提交确认 */}
      <AlertDialog open={showDuplicateConfirm} onOpenChange={setShowDuplicateConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-center">该标签今天已经填写过</AlertDialogTitle>
            <AlertDialogDescription className="text-center leading-6">
              同一日期、同一标签只能保留一条数据。你可以取消本次提交，或用刚填写的内容覆盖原记录。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-row gap-2">
            <AlertDialogCancel
              className="flex-1"
              onClick={() => {
                setPendingDuplicatePayload(null);
                setPendingDuplicateMode('add');
              }}
              disabled={addTransactionMutation.isPending || updateTransactionMutation.isPending}
            >
              取消本次
            </AlertDialogCancel>
            <AlertDialogAction
              className="flex-1 bg-[#D32F2F] hover:bg-[#B71C1C]"
              onClick={handleConfirmOverwrite}
              disabled={addTransactionMutation.isPending || updateTransactionMutation.isPending}
            >
              {addTransactionMutation.isPending || updateTransactionMutation.isPending ? '覆盖中…' : '覆盖原记录'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* 日期确认对话框 */}
      <AlertDialog open={showDateConfirm} onOpenChange={setShowDateConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-center">
              {pendingDate && (() => {
                const year = pendingDate.getFullYear();
                const month = (pendingDate.getMonth() + 1).toString().padStart(2, '0');
                const day = pendingDate.getDate().toString().padStart(2, '0');
                const currentYear = new Date().getFullYear();
                const yearText = year !== currentYear ? `${year}年` : '';
                return `您选择的 ${year}-${month}-${day}, ${yearText}不是今天呀，确定吗？`;
              })()}
            </AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-row gap-2">
            <AlertDialogCancel onClick={cancelDateSelect} className="flex-1">
              取消
            </AlertDialogCancel>
            <AlertDialogAction onClick={confirmDateSelect} className="flex-1">
              确定
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* 支出人选择抽屉 */}
      <Sheet open={isPayerSheetOpen} onOpenChange={setIsPayerSheetOpen}>
        <SheetContent side="bottom" className="h-auto max-h-[40vh]">
          <SheetHeader>
            <SheetTitle className="flex items-center justify-between">
              <span className="text-sm">请选择支出人：</span>
              <button
                onClick={() => setIsPayerSheetOpen(false)}
                className="text-[#D32F2F] text-sm"
              >
                完成
              </button>
            </SheetTitle>
          </SheetHeader>
          <div className="mt-3 space-y-2">
            {members.map((member) => (
              <button
                key={member.id}
                className="w-full flex items-center justify-between p-2 hover:bg-[#F4F6F9] rounded"
                onClick={() => {
                  setPayer(member.name);
                  setIsPayerSheetOpen(false);
                }}
              >
                <div className="flex items-center gap-2">
                  <img
                    src={member.avatar}
                    alt={member.name}
                    className="w-5 h-5 rounded-full"
                  />
                  <span className="text-sm">{member.name}</span>
                </div>
                {payer === member.name && (
                  <CheckCircle2 className="w-4 h-4 text-[#4CAF50]" />
                )}
              </button>
            ))}
          </div>
        </SheetContent>
      </Sheet>

      {/* 选图后预览确认弹窗 */}
      {pendingFiles.length > 0 && (
        <div className="fixed inset-0 z-[10000] flex flex-col" style={{ background: 'rgba(0,0,0,0.95)' }}>
          {/* 顶部信息栏 */}
          <div className="flex items-center justify-between px-4 pt-10 pb-3 flex-shrink-0">
            <div className="text-white text-sm">{pendingPreviewIndex + 1} / {pendingFiles.length}</div>
            <div className="text-white text-base font-medium">确认图片</div>
            <button
              className="text-white/60 text-sm"
              onClick={() => {
                pendingFiles.forEach(f => URL.revokeObjectURL(f.previewUrl));
                setPendingFiles([]);
                setPendingUploadCallback(null);
              }}
            >取消</button>
          </div>
          {/* 图片展示区 */}
          <div className="flex-1 flex items-center justify-center px-4 relative overflow-hidden">
            <img
              src={pendingFiles[pendingPreviewIndex]?.previewUrl}
              alt="预览"
              className="max-w-full max-h-full object-contain rounded-lg"
              onContextMenu={(e) => e.preventDefault()}
              draggable={false}
            />
            {/* 左箭头 */}
            {pendingPreviewIndex > 0 && (
              <button
                className="absolute left-2 top-1/2 -translate-y-1/2 w-10 h-10 bg-white/20 text-white rounded-full flex items-center justify-center"
                onClick={() => setPendingPreviewIndex(i => i - 1)}
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="15 18 9 12 15 6"/></svg>
              </button>
            )}
            {/* 右箭头 */}
            {pendingPreviewIndex < pendingFiles.length - 1 && (
              <button
                className="absolute right-2 top-1/2 -translate-y-1/2 w-10 h-10 bg-white/20 text-white rounded-full flex items-center justify-center"
                onClick={() => setPendingPreviewIndex(i => i + 1)}
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="9 18 15 12 9 6"/></svg>
              </button>
            )}
          </div>
          {/* 底部圆点和按鈕 */}
          <div className="flex-shrink-0 pb-10">
            {pendingFiles.length > 1 && (
              <div className="flex justify-center gap-1.5 mb-4">
                {pendingFiles.map((_, i) => (
                  <button
                    key={i}
                    className={`w-1.5 h-1.5 rounded-full transition-all ${i === pendingPreviewIndex ? 'bg-white w-4' : 'bg-white/40'}`}
                    onClick={() => setPendingPreviewIndex(i)}
                  />
                ))}
              </div>
            )}
            <div className="flex gap-3 px-6">
              <button
                className="flex-1 py-3 rounded-2xl text-white font-medium"
                style={{ background: 'rgba(255,255,255,0.15)' }}
                onClick={() => {
                  pendingFiles.forEach(f => URL.revokeObjectURL(f.previewUrl));
                  setPendingFiles([]);
                  setPendingUploadCallback(null);
                }}
              >重新选图</button>
              <button
                className="flex-1 py-3 rounded-2xl text-white font-bold"
                style={{ background: '#D32F2F' }}
                onClick={() => {
                  if (pendingUploadCallback) {
                    pendingUploadCallback(pendingFiles.map(f => f.file));
                  }
                  pendingFiles.forEach(f => URL.revokeObjectURL(f.previewUrl));
                  setPendingFiles([]);
                  setPendingUploadCallback(null);
                }}
              >确认上传 ({pendingFiles.length}张)</button>
            </div>
          </div>
        </div>
      )}

      {/* 图片放大预览弹窗 */}
      {previewImageUrl && (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center"
          style={{ background: 'rgba(0,0,0,0.92)' }}
          onClick={() => setPreviewImageUrl(null)}
        >
          <img
            src={previewImageUrl}
            alt="预览"
            className="max-w-[95vw] max-h-[90vh] object-contain rounded-lg shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
          <button
            className="absolute top-4 right-4 w-9 h-9 bg-white/20 hover:bg-white/30 text-white rounded-full flex items-center justify-center"
            onClick={() => setPreviewImageUrl(null)}
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      )}
    </div>
  );
};

function Ledger37AddTransactionEntry() {
  const { user } = useAuth();
  const search = useSearch();
  const presentation = useLedger37PresentationContext({ ledgerId: 37, search, authUserId: user?.id });
  return <Ledger37PresentationGate ledgerId={37} presentation={presentation} onBack={() => window.history.back()}>
    {presentation.context?.canManage === true ? <AddTransaction /> : <div className="min-h-screen bg-[#FAF3ED] p-5">
      <p role="alert" className="mt-10 text-center text-sm text-[#757575]">此页面仅账本所有者可用{presentation.context?.canRecordCalendar ? '，请返回日历双击日期登记数字' : ''}</p>
      <button type="button" onClick={() => window.history.back()} className="mt-4 w-full text-sm text-[#D32F2F]">返回</button>
    </div>}
  </Ledger37PresentationGate>;
}

function AddTransactionPresentationEntry() {
  const { id } = useParams<{ id: string }>();
  return Number(id) === 37 ? <Ledger37AddTransactionEntry /> : <AddTransaction />;
}

export default AddTransactionPresentationEntry;
