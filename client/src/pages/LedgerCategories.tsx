import { useState, useEffect, useMemo, useRef } from "react";
import type { ReactNode } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { useLocation, useParams } from "wouter";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Plus } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type CategoryType = "expense" | "income";

interface Category {
  id: number;
  name: string;
  type: CategoryType;
  parentId: number | null;
  icon: string;
  color: string;
  sortOrder: number;
  isDefault: boolean;
  accountingMode?: 'manual_balance' | 'stock_portfolio';
  children?: Category[];
}

const CategoryBadge = ({ count, children }: { count: number; children?: ReactNode }) => (
  <span className="ml-auto flex items-center shrink-0 text-right tabular-nums">
    {count > 0 && <span className="text-xs text-gray-500">{count}条</span>}
    {children}
  </span>
);

const LevelTag = ({ level, isOpinionBook }: { level: 1 | 2 | 3; isOpinionBook: boolean }) => {
  void isOpinionBook;
  const text = level;
  const color = level === 1 ? 'bg-[#E91E63]' : level === 2 ? 'bg-[#1E88E5]' : 'bg-[#FF6D00]';
  return (
    <span className={`shrink-0 inline-flex items-center justify-center w-[18px] h-[18px] rounded-[4px] text-[11px] leading-none text-white font-bold tracking-wide shadow-sm ${color}`}>
      {text}
    </span>
  );
};

const LedgerCategories = () => {
  const [, setLocation] = useLocation();
  const { id } = useParams<{ id: string }>();
  const utils = trpc.useUtils();

  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategorySortOrder, setNewCategorySortOrder] = useState("1");
  const [selectedParentId, setSelectedParentId] = useState<number | null>(null);
  // 标签位置固定为“收入、支出”。默认打开哪一端：链接 ?type= 优先，否则看这个账本最近一笔记账的类型。
  const lastTypeKey = `ledgerCategories.lastType.${id}`;
  const [selectedType, setSelectedType] = useState<CategoryType>(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("type");
    if (fromUrl === "income" || fromUrl === "expense") return fromUrl;
    try {
      const saved = localStorage.getItem(lastTypeKey);
      if (saved === "income" || saved === "expense") return saved;
    } catch {}
    return "expense";
  });
  const typeTabOrder: readonly CategoryType[] = ["income", "expense"] as const;
  // 新增分类时默认不复制到另一端，必须由用户主动勾选确认。
  const [copyToOtherType, setCopyToOtherType] = useState(false);
  // 仅37号账本的一级标签在创建时可选择，保存后没有切换入口。
  const [newAccountingMode, setNewAccountingMode] = useState<'manual_balance' | 'stock_portfolio'>('manual_balance');
  
  // 记录当前操作的一级分类ID和选择的操作类型
  const [currentCategoryId, setCurrentCategoryId] = useState<number | null>(null);
  const [selectedAction, setSelectedAction] = useState<'level1' | 'level2' | 'level3' | null>(null);
  const [showSubCategorySelect, setShowSubCategorySelect] = useState(false);
  
  // 展开/收起状态
  const [expandedCategories, setExpandedCategories] = useState<Set<number>>(new Set());
  const [expandedSubCategories, setExpandedSubCategories] = useState<Set<number>>(new Set());
  
  // 删除模式状态
  const [categoryToDelete, setCategoryToDelete] = useState<Category | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteMigrate, setDeleteMigrate] = useState<{ cat: Category; sources: { id: number; name: string; path: string; count: number }[]; total: number } | null>(null);
  const [migrateMoves, setMigrateMoves] = useState<Record<number, number | undefined>>({});
  const [migrateBatch, setMigrateBatch] = useState<number | undefined>(undefined);
  const [deleteImpactLoading, setDeleteImpactLoading] = useState(false);
  
  // 批量替换状态
  const [showReplaceDialog, setShowReplaceDialog] = useState(false);
  const [categoryToReplace, setCategoryToReplace] = useState<Category | null>(null);
  const [targetCategoryId, setTargetCategoryId] = useState<number | null | undefined>(undefined); // undefined=未选，null=移到一级
  const [affectedCount, setAffectedCount] = useState<number>(0);

  // 强制删除状态
  const [forceDelete, setForceDelete] = useState(false);

  // 重命名状态
  const [showRenameDialog, setShowRenameDialog] = useState(false);
  const [categoryToRename, setCategoryToRename] = useState<Category | null>(null);
  const [renameValue, setRenameValue] = useState("");
  
  // 统一操作栏：先点操作（改名/替换/新增/删除），再点分类进入对应编辑；保存或取消后自动退出。
  const [actionMode, setActionMode] = useState<null | 'rename' | 'move' | 'add' | 'delete'>(null);
  const anyDialogOpen = showRenameDialog || showReplaceDialog || showDeleteConfirm || isAddDialogOpen;
  const prevDialogOpen = useRef(false);
  useEffect(() => {
    if (prevDialogOpen.current && !anyDialogOpen) setActionMode(null);
    prevDialogOpen.current = anyDialogOpen;
  }, [anyDialogOpen]);
  useEffect(() => {
    if (actionMode !== 'add') { setAddTarget(null); setAddName(""); }
  }, [actionMode]);

  // 替换（标签级移动）可选的目标父标签：层级不超过三级、不能是自己或子标签、不能同名
  // 移动（标签级平移）可选的目标上级：只能选和原上级同级的标签，保证移动后层级不变

  const handleCategoryTap = (cat: Category, level: 1 | 2 | 3, parent?: Category) => {
    if (actionMode === 'rename') {
      // 改名模式下直接在输入框里编辑，不弹对话框
      return;
    }
    if (actionMode === 'move') {
      if (level === 1) { toast("一级标签不能移动"); return; }
      setCategoryToReplace(cat);
      setShowReplaceDialog(true);
      return;
    }
    if (actionMode === 'delete') {
      void openDeleteFlow(cat);
      return;
    }
    if (actionMode === 'add') {
      if (level === 1) {
        setAddTarget({ parentId: cat.id, level: 2 });
      } else if (level === 2) {
        setAddTarget({ parentId: cat.id, level: 3 });
      } else {
        toast("三级分类下不能再添加子分类");
      }
      setAddName("");
      return;
    }
    // 默认状态：全部分类始终展开，不提供收起。
  };

  const actionModes = [
    { key: 'add', label: '新增', hint: '点一级或二级分类，在其下直接新增；点底部按钮新增一级', color: 'bg-[#C9A227] text-white', active: 'bg-[#8C6D0F] text-white ring-1 ring-[#8C6D0F]' },
    { key: 'rename', label: '改名', hint: '点击要改名的分类', color: 'bg-[#4CAF50] text-white', active: 'bg-[#2E7D32] text-white ring-1 ring-[#1B5E20]' },
    { key: 'move', label: '移动', hint: '点要移动的标签：它会连同下面的子标签和所有账目一起，移到同级的另一个位置', color: 'bg-[#FF9800] text-white', active: 'bg-[#E65100] text-white ring-1 ring-[#BF360C]' },
    { key: 'delete', label: '删除', hint: '点击要删除的分类', color: 'bg-[#D32F2F] text-white', active: 'bg-[#B71C1C] text-white ring-1 ring-[#7F0000]' },
  ] as const;

  // 列表内直接新增：在目标分类下方插入输入框
  const [addTarget, setAddTarget] = useState<{ parentId: number | null; level: 1 | 2 | 3 } | null>(null);
  const [addName, setAddName] = useState("");
  const submitInlineAdd = async () => {
    if (!addTarget) return;
    const name = addName.trim();
    if (!name) { setAddTarget(null); setActionMode(null); return; }
    try {
      await addCategoryMutation.mutateAsync({
        ledgerId: Number(id),
        name,
        type: selectedType,
        ...(addTarget.parentId !== null ? { parentId: addTarget.parentId } : {}),
        ...(addTarget.level === 1 ? { ...(Number(id) === 37 ? { accountingMode: newAccountingMode } : {}), icon: "📝", color: selectedType === "income" ? "#10b981" : "#ef4444" } : {}),
      } as any);
      setAddName("");
      setAddTarget(null);
    } catch {
      // 错误提示已由 mutation onError 统一弹出，保留输入框便于修改
    }
  };
  const renderAddRow = (level: 1 | 2 | 3) => (
    <div className="w-full flex items-center gap-2 bg-white border border-dashed border-[#C9A227] rounded-[4px] pl-3 pr-2 py-1.5">
      <LevelTag level={level} isOpinionBook={isOpinionBook} />
      <input
        autoFocus
        value={addName}
        onChange={(e) => setAddName(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') void submitInlineAdd(); }}
        maxLength={50}
        placeholder={level === 1 ? '输入一级分类名称' : level === 2 ? '输入二级分类名称' : '输入三级分类名称'}
        className="flex-1 min-w-0 h-7 px-2 border border-gray-300 rounded-[4px] text-[13px] bg-white focus:outline-none focus:border-[#C9A227]"
      />
      <button
        onClick={() => { setAddTarget(null); setAddName(""); }}
        className="shrink-0 h-7 px-2 text-xs border border-gray-300 text-gray-600 rounded-[4px] bg-white"
      >取消</button>
      <button
        onClick={() => void submitInlineAdd()}
        disabled={addCategoryMutation.isPending}
        className="shrink-0 h-7 px-2 text-xs rounded-[4px] bg-[#C9A227] text-white disabled:opacity-50"
      >{addCategoryMutation.isPending ? '...' : '保存'}</button>
    </div>
  );

  // 列表内直接改名：点「改名」后各分类名变为输入框，点「保存」一次性提交
  const [renameDrafts, setRenameDrafts] = useState<Record<number, string>>({});
  const [renameSaving, setRenameSaving] = useState(false);
  const isRenaming = actionMode === 'rename';
  const startRename = () => {
    const drafts: Record<number, string> = {};
    (categoriesData || []).forEach((c: any) => { drafts[Number(c.id)] = c.name; });
    setRenameDrafts(drafts);
    setActionMode('rename');
  };
  const renderRenameInput = (cat: Category) => (
    <input
      value={renameDrafts[cat.id] ?? cat.name}
      onChange={(e) => setRenameDrafts((prev) => ({ ...prev, [cat.id]: e.target.value }))}
      maxLength={50}
      className="flex-1 min-w-0 h-7 px-2 border border-[#4CAF50] rounded-[4px] text-[13px] text-[#222222] bg-white focus:outline-none focus:border-[#2E7D32]"
    />
  );
  const saveInlineRenames = async () => {
    const changed = (categoriesData || []).filter((c: any) => {
      const v = String(renameDrafts[Number(c.id)] ?? c.name).trim();
      return v !== c.name;
    });
    if (changed.length === 0) {
      setActionMode(null);
      setRenameDrafts({});
      return;
    }
    setRenameSaving(true);
    let ok = 0;
    const errs: string[] = [];
    for (const c of changed) {
      const v = String(renameDrafts[Number(c.id)] ?? c.name).trim();
      if (!v) { errs.push(`${c.name}: 名称不能为空`); continue; }
      try {
        await updateCategoryMutation.mutateAsync({ categoryId: Number(c.id), name: v });
        ok += 1;
      } catch (e: any) {
        errs.push(`${c.name}: ${e?.message || '保存失败'}`);
      }
    }
    setRenameSaving(false);
    setRenameDrafts({});
    setActionMode(null);
    if (ok > 0) toast.success(`已保存 ${ok} 个分类名称`);
    if (errs.length > 0) toast.error(`有 ${errs.length} 个未保存，第一个：${errs[0]}`);
  };

  const toggleCategory = (categoryId: number) => {
    setExpandedCategories(prev => {
      const newSet = new Set(prev);
      if (newSet.has(categoryId)) {
        newSet.delete(categoryId);
      } else {
        newSet.add(categoryId);
      }
      return newSet;
    });
  };
  
  const toggleSubCategory = (subCategoryId: number) => {
    setExpandedSubCategories(prev => {
      const newSet = new Set(prev);
      if (newSet.has(subCategoryId)) {
        newSet.delete(subCategoryId);
      } else {
        newSet.add(subCategoryId);
      }
      return newSet;
    });
  };

  // 获取当前用户信息，判断是否是管理员
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin' || user?.role === 'super_admin';

  // ─── 获取账本信息，判断是否是 opinion_book ─────────────────────────────────
  const { data: ledgerInfo } = trpc.ledger.getLedger.useQuery(
    { id: Number(id) },
    { enabled: Number(id) > 0 }
  );
  const isOpinionBook = (ledgerInfo as any)?.type === 'opinion_book';
  const ledgerType = (ledgerInfo as any)?.type;
  // 普通账本才区分收入/支出分类；分店账本和 AA/AJ 等特殊账本沿用原有分类体系。
  const usesIsolatedTypes = ledgerType !== 'opinion_book' && ledgerType !== 'custom_aa' && ledgerType !== 'custom_aj';

  // 从后端API获取当前收支类型的分类数据
  const { data: categoriesData, isLoading: categoriesLoading, refetch: refetchCategories } = trpc.ledger.getCategories.useQuery({
    ledgerId: Number(id),
    ...(usesIsolatedTypes ? { type: selectedType } : {}),
  });

  const srcMoveLevel = useMemo(() => {
    const src: any = categoryToReplace;
    if (!src || !categoriesData) return 2;
    if (!src.parentId) return 1;
    const par = (categoriesData as any[]).find(c => Number(c.id) === Number(src.parentId));
    return par && par.parentId ? 3 : 2;
  }, [categoryToReplace, categoriesData]);

  // 删除前迁移：可选目标 = 同账本、同类型、且不在被删子树里的其他标签
  const migrateTargetOptions = useMemo(() => {
    if (!deleteMigrate || !categoriesData) return [] as { id: number; label: string; level: number }[];
    const all = categoriesData as any[];
    const byId = new Map<number, any>(all.map(c => [Number(c.id), c]));
    const del = new Set<number>();
    const collect = (cid: number) => { del.add(cid); all.forEach(c => { if (c.parentId !== null && Number(c.parentId) === cid && !del.has(Number(c.id))) collect(Number(c.id)); }); };
    collect(Number(deleteMigrate.cat.id));
    const levelOf = (c: any): number => { let d = 1; let cur = c; const seen = new Set<number>(); while (cur && cur.parentId !== null && byId.has(Number(cur.parentId)) && !seen.has(Number(cur.id))) { seen.add(Number(cur.id)); d += 1; cur = byId.get(Number(cur.parentId)); } return d; };
    const pathOf = (c: any): string => { const parts: string[] = []; let cur = c; const seen = new Set<number>(); while (cur && !seen.has(Number(cur.id))) { seen.add(Number(cur.id)); parts.unshift(cur.name); cur = cur.parentId !== null ? byId.get(Number(cur.parentId)) : undefined; } return parts.join(' / '); };
    return all
      .filter(c => !del.has(Number(c.id)) && c.type === deleteMigrate.cat.type)
      .map(c => ({ id: Number(c.id), label: pathOf(c), level: levelOf(c) }))
      .sort((a, b) => a.label.localeCompare(b.label, 'zh-CN'));
  }, [deleteMigrate, categoriesData]);

  const replaceTargetOptions = useMemo(() => {
    const src: any = categoryToReplace;
    if (!src || !categoriesData) return [] as { value: number; label: string }[];
    const all = categoriesData as any[];
    const kids = new Map<number, number[]>();
    all.forEach((c) => {
      if (c.parentId !== null && c.parentId !== undefined) {
        const arr = kids.get(Number(c.parentId)) || [];
        arr.push(Number(c.id));
        kids.set(Number(c.parentId), arr);
      }
    });
    const subtree = new Set<number>();
    const collect = (id: number) => { subtree.add(id); (kids.get(id) || []).forEach(collect); };
    collect(Number(src.id));
    const depthOf = (c: any): number => (c.parentId === null || c.parentId === undefined ? 1 : 2);
    const srcDepth = src.parentId === null || src.parentId === undefined ? 1 : 2;
    const parentDepth = srcDepth - 1; // 二级标签找一级上级；三级标签找二级上级
    const srcParent = src.parentId === null || src.parentId === undefined ? null : Number(src.parentId);
    const opts: { value: number; label: string }[] = [];
    all.forEach((c) => {
      const id = Number(c.id);
      if (subtree.has(id) || depthOf(c) !== parentDepth || c.type !== src.type) return;
      if (id === srcParent) return;
      if (all.some(o => o.id !== src.id && o.parentId === c.id && o.type === src.type && o.name === src.name)) return;
      opts.push({ value: id, label: c.name });
    });
    return opts;
  }, [categoryToReplace, categoriesData]);

  // 读取最近一笔记账类型；仅在用户尚未主动切换、且链接未指定时应用。
  const urlType = new URLSearchParams(window.location.search).get("type");
  const appliedLastTypeRef = useRef<string | null>(null);
  const { data: lastRecordType } = trpc.ledger.getLastRecordType.useQuery(
    { ledgerId: Number(id) },
    { enabled: Number(id) > 0 && !urlType }
  );
  useEffect(() => {
    if (!lastRecordType) return;
    const key = `${id}:${lastRecordType}`;
    if (appliedLastTypeRef.current === key) return;
    appliedLastTypeRef.current = key;
    setSelectedType(lastRecordType);
    try { localStorage.setItem(lastTypeKey, lastRecordType); } catch {}
  }, [lastRecordType, id, lastTypeKey]);

  // 分类角标：每个分类直接挂载的账目数，汇总时包含其下所有子分类。
  const { data: recordCountsData } = trpc.ledger.getCategoryRecordCounts.useQuery(
    { ledgerId: Number(id) },
    { enabled: Number(id) > 0 }
  );
  const directCountMap = useMemo(() => {
    const map: Record<number, number> = {};
    (recordCountsData || []).forEach((row: { categoryId: number; count: number }) => {
      map[Number(row.categoryId)] = Number(row.count) || 0;
    });
    return map;
  }, [recordCountsData]);
  const countSubtree = (node: any): number => {
    const own = directCountMap[Number(node?.id)] || 0;
    const children = Array.isArray(node?.children) ? node.children : [];
    return own + children.reduce((sum: number, child: any) => sum + countSubtree(child), 0);
  };

  useEffect(() => {
    setExpandedCategories(new Set());
    setExpandedSubCategories(new Set());
  }, [selectedType]);
  // 进入页面默认全部展开：分类数据加载后，展开所有有子级的分类。
  useEffect(() => {
    if (!categoriesData) return;
    const l1 = new Set<number>();
    const l2 = new Set<number>();
    (categoriesData as any[]).forEach((c) => {
      if (c.parentId === null || c.parentId === undefined) l1.add(Number(c.id));
    });
    (categoriesData as any[]).forEach((c) => {
      if (c.parentId !== null && c.parentId !== undefined) l2.add(Number(c.parentId));
    });
    setExpandedCategories(l1);
    setExpandedSubCategories(l2);
  }, [categoriesData]);

  // 添加分类的mutation
  const addCategoryMutation = trpc.ledger.addCategory.useMutation({
    onSuccess: () => {
      toast.success("分类添加成功");
      setCopyToOtherType(false);
      // 勾选复制时另一端也新增了分类，必须同时失效两端的查询缓存。
      void utils.ledger.getCategories.invalidate();
      refetchCategories();
      void utils.ledger.getCategoryRecordCounts.invalidate({ ledgerId: Number(id) });
    },
    onError: (error) => {
      toast.error(`添加失败: ${error.message}`);
    },
  });

  // 删除分类的mutation
  const deleteCategoryMutation = trpc.ledger.deleteCategory.useMutation({
    onSuccess: (data) => {
      toast.success(`删除成功，共删除${data.deletedCount}个分类`);
      refetchCategories();
      void utils.ledger.getCategoryRecordCounts.invalidate({ ledgerId: Number(id) });
      setShowDeleteConfirm(false);
      setCategoryToDelete(null);
    },
    onError: (error) => {
      toast.error(`删除失败: ${error.message}`);
    },
  });

  const migrateDeleteMutation = trpc.ledger.migrateAndDeleteCategory.useMutation({
    onSuccess: (data) => {
      toast.success(`已迁移 ${data.movedRecords} 条账目，并删除 ${data.deletedCount} 个标签`);
      setDeleteMigrate(null);
      setMigrateMoves({});
      setMigrateBatch(undefined);
      setShowDeleteConfirm(false);
      setCategoryToDelete(null);
      void utils.invalidate(undefined, {
        predicate: query => {
          const input = query.queryKey[1] as { input?: { ledgerId?: number } } | undefined;
          return Number(input?.input?.ledgerId) === Number(id);
        },
        refetchType: 'active',
      });
    },
    onError: (error) => {
      toast.error(`删除失败: ${error.message}`);
    },
  });

  // 删除前先统计账目：没有账目直接走确认删除；有账目必须先逐条迁移才能删
  const openDeleteFlow = async (cat: Category) => {
    if (deleteImpactLoading) return;
    setDeleteImpactLoading(true);
    try {
      const impact = await utils.ledger.categoryDeleteImpact.fetch({ categoryId: cat.id });
      if (!impact.sources.length) {
        setCategoryToDelete(cat);
        setShowDeleteConfirm(true);
      } else {
        setMigrateMoves({});
        setMigrateBatch(undefined);
        setDeleteMigrate({ cat, sources: impact.sources, total: impact.total });
      }
    } catch (e: any) {
      toast.error(`无法删除: ${e.message}`);
    } finally {
      setDeleteImpactLoading(false);
    }
  };

  // 重命名分类的mutation
  const updateCategoryMutation = trpc.ledger.updateCategory.useMutation({
    onSuccess: () => {
      toast.success("分类重命名成功");
      // 名称关联已由后端原子保留；回到配置/报表页必须读取同一版本，不能复用旧名缓存。
      void utils.invalidate(undefined, {
        predicate: query => {
          const input = query.queryKey[1] as { input?: { ledgerId?: number } } | undefined;
          return Number(input?.input?.ledgerId) === Number(id);
        },
        refetchType: 'active',
      });
      setShowRenameDialog(false);
      setCategoryToRename(null);
      setRenameValue("");
    },
    onError: (error) => {
      toast.error(`重命名失败: ${error.message}`);
    },
  });

  // 批量替换分类的mutation
  const replaceCategoryMutation = trpc.ledger.moveCategory.useMutation({
    onSuccess: (data) => {
      toast.success(`移动成功，${data.childCount > 0 ? `连同 ${data.childCount} 个子标签和账目` : '账目'}已一起移动`);
      refetchCategories();
      void utils.ledger.getCategoryRecordCounts.invalidate({ ledgerId: Number(id) });
      setShowReplaceDialog(false);
      setCategoryToReplace(null);
      setTargetCategoryId(undefined);
      setAffectedCount(0);
    },
    onError: (error) => {
      toast.error(`替换失败: ${error.message}`);
    },
  });

  // 获取分类使用数量
  const { data: usageCountData } = trpc.ledger.getCategoryUsageCount.useQuery(
    {
      ledgerId: Number(id),
      categoryId: categoryToReplace?.id || 0,
    },
    {
      enabled: !!categoryToReplace?.id,
    }
  );

  // 当使用数量数据返回时更新affectedCount
  useEffect(() => {
    if (usageCountData) {
      setAffectedCount(usageCountData.count);
    }
  }, [usageCountData]);

  // 构建分类树结构
  const buildCategoryTree = (flatCategories: any[]): Category[] => {
    const categoryMap = new Map<number, Category>();
    const rootCategories: Category[] = [];

    // 初始化所有分类
    flatCategories.forEach(cat => {
      categoryMap.set(cat.id, { ...cat, children: [] });
    });

    // 构建树结构
    flatCategories.forEach(cat => {
      const category = categoryMap.get(cat.id)!;
      if (cat.parentId === null) {
        rootCategories.push(category);
      } else {
        const parent = categoryMap.get(cat.parentId);
        if (parent) {
          parent.children = parent.children || [];
          parent.children.push(category);
        }
      }
    });

    return rootCategories;
  };

  const categories = categoriesData ? buildCategoryTree(categoriesData) : [];

  // 构建分类ID到完整路径的映射，用于替换对话框中显示层级
  const getCategoryFullPath = (categoryId: number): string => {
    if (!categoriesData) return '';
    const catMap = new Map<number, any>();
    categoriesData.forEach((cat: any) => catMap.set(cat.id, cat));
    
    const parts: string[] = [];
    let current = catMap.get(categoryId);
    while (current) {
      parts.unshift(current.name);
      current = current.parentId ? catMap.get(current.parentId) : null;
    }
    return parts.join(' > ');
  };

  const handleAddCategory = () => {
    if (!newCategoryName.trim()) {
      toast.error("请输入分类名称");
      return;
    }

    // TODO: 调用API添加分类
    toast.success("分类添加成功");
    setIsAddDialogOpen(false);
    setNewCategoryName("");
    setNewCategorySortOrder("1");
    setSelectedParentId(null);
  };

  const handleAddSubCategory = (parentId: number, parentName: string) => {
    setSelectedParentId(parentId);
    setIsAddDialogOpen(true);
  };

  // ─── 文字标签映射：opinion_book 时用分店/桌号替代分类 ─────────────────────
  const label = {
    pageTitle: isOpinionBook ? '分店管理' : '账本分类管理',
    level1: isOpinionBook ? '分店' : '一级分类',
    level2: isOpinionBook ? '桌号' : '二级分类',
    level3: isOpinionBook ? '三级分类' : '三级分类',
    addLevel1: isOpinionBook ? '添加分店' : '增加一级分类',
    addLevel2: isOpinionBook ? '添加桌号' : '增加二级分类',
    addLevel3: isOpinionBook ? '增加三级分类' : '增加三级分类',
    inputLabel: isOpinionBook ? '名称' : '分类名称',
    inputPlaceholder: isOpinionBook ? '请输入名称' : '请输入分类名称',
    deleteTitle: isOpinionBook ? '确认删除' : '确认删除',
    deleteMsg: (name: string) => isOpinionBook ? `确认要删除 "${name}" 吗？` : `确认要删除分类 "${name}" 吗？`,
    cascadeWarning: isOpinionBook ? '⚠️ 一旦删除，下面的桌号将全部被删除' : '⚠️ 一旦删除，下面的子分类将全部被删除',
    addDialogTitle: isOpinionBook ? '添加' : '添加分类',
  };

  // opinion_book 返回设置页，普通账本返回账本详情
  const backPath = isOpinionBook ? `/ledger/${id}/settings` : `/ledger/${id}`;

  // 弹窗统一风格：偏直角 4px 圆角，实色按钮
  const btnBase = "flex-1 h-10 rounded-[4px] text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed";
  const btnCancel = `${btnBase} border border-gray-300 text-gray-600 bg-white hover:bg-gray-50`;
  const btnGold = `${btnBase} bg-[#C9A227] hover:bg-[#B08D1F] text-white`;
  const btnRed = `${btnBase} bg-[#D32F2F] hover:bg-[#C62828] text-white`;
  const btnOrange = `${btnBase} bg-[#FF9800] hover:bg-[#F57C00] text-white`;
  const btnGreen = `${btnBase} bg-[#4CAF50] hover:bg-[#43A047] text-white`;
  const choiceRow = "w-full flex items-center gap-2 border border-gray-200 rounded-[4px] px-3 py-3 text-[14px] text-[#222222] bg-white hover:border-[#1976D2]";
  const inputCls = "mt-1 h-10 rounded-[4px] border-gray-300";
  const dlgTitleCls = "flex items-center gap-2 text-[16px] font-semibold text-[#222222]";

  return (
    <div className="min-h-screen bg-gray-50">
      {/* 顶部导航 */}
      <div className="bg-white p-4 flex items-center justify-center relative border-b sticky top-0 z-10">
        <button className="absolute left-4" onClick={() => setLocation(backPath)}>
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="text-lg font-semibold">{label.pageTitle}</h1>
      </div>

      {/* 收入/支出分类切换：两端的分类完全独立，新增时再询问是否复制 */}
      {usesIsolatedTypes && (
        <div className="px-4 pt-3">
          <div className="bg-white rounded-[6px] border border-gray-100 p-1 flex shadow-sm">
            {typeTabOrder.map((type) => (
              <button
                key={type}
                type="button"
                aria-pressed={selectedType === type}
                onClick={() => setSelectedType(type)}
                className={`flex-1 py-2 text-sm text-center rounded-[4px] transition-colors ${
                  selectedType === type
                    ? "bg-[#1976D2] text-white font-semibold"
                    : "text-gray-600 bg-white"
                }`}
              >
                {type === "expense" ? "支出分类" : "收入分类"}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 统一操作栏：改名 / 替换 / 新增 / 删除（独立按钮，各自配色） */}
      <div className="px-4 pt-3">
        <div className="flex items-center gap-2">
          {actionModes.map((m) => (
            <button
              key={m.key}
              type="button"
              onClick={() => {
                if (m.key === 'rename') {
                  if (actionMode === 'rename') { void saveInlineRenames(); } else { startRename(); }
                  return;
                }
                if (m.key === 'add') {
                  if (actionMode === 'add') {
                    if (addTarget) { void submitInlineAdd(); } else { setActionMode(null); }
                  } else { setActionMode('add'); }
                  return;
                }
                setActionMode(actionMode === m.key ? null : m.key);
              }}
              disabled={(!!actionMode && actionMode !== m.key) || (m.key === 'rename' && renameSaving) || (m.key === 'add' && addCategoryMutation.isPending)}
              className={`flex-1 h-9 text-sm rounded-[4px] transition-colors ${
                actionMode === m.key ? `${m.active} font-semibold` : m.color
              } ${!!actionMode && actionMode !== m.key ? 'opacity-40 cursor-not-allowed' : ''}`}
            >
              {m.key === 'rename' && actionMode === 'rename' ? (renameSaving ? '保存中...' : '保存') : m.key === 'add' && actionMode === 'add' ? (addCategoryMutation.isPending ? '保存中...' : '保存') : m.label}
            </button>
          ))}
        </div>
        {actionMode && (
          <p className="mt-2 text-xs text-gray-500">
            {actionMode === 'rename' ? '直接点击下方名称进行编辑，点「保存」一次性生效' : `${actionModes.find((m) => m.key === actionMode)!.hint}；再点一次可退出`}
          </p>
        )}
      </div>

      {/* 分类列表 */}
      <div className="p-4 space-y-4">
        {categoriesLoading && (
          <div className="py-10 text-center text-sm text-gray-400">加载分类中...</div>
        )}
        {!categoriesLoading && categories.length === 0 && (
          <div className="bg-white rounded-xl border border-dashed border-gray-200 px-6 py-10 flex flex-col items-center text-center">
            <div className="w-12 h-12 rounded-full bg-blue-50 text-[#1976D2] flex items-center justify-center mb-3">
              <Plus className="w-6 h-6" />
            </div>
            <p className="text-base font-medium text-gray-800">
              {isOpinionBook
                ? '还没有分店'
                : usesIsolatedTypes
                  ? `这个账本还没有${selectedType === 'income' ? '收入' : '支出'}分类`
                  : '这个账本还没有分类'}
            </p>
            <p className="text-sm text-gray-500 mt-1 mb-5">{isOpinionBook ? '添加第一个分店后，就可以继续设置桌号。' : '先添加一级分类，记账时就能直接选择。'}</p>
            <Button
              onClick={() => {
                setCurrentCategoryId(null);
                setSelectedAction('level1');
                setIsAddDialogOpen(true);
              }}
              className="bg-[#1976D2] hover:bg-[#1565C0]"
            >
              <Plus className="w-4 h-4 mr-1" />
              {label.addLevel1}
            </Button>
          </div>
        )}
        {categories.map((category) => {
          const hasChildren = !!(category.children && category.children.length > 0);
          const rowCls1 = "relative w-full text-left bg-white border border-gray-200 rounded-[4px] pl-3 pr-3 py-2 text-[14px] font-medium text-[#222222] flex items-center gap-1";
          const rowCls2 = "relative w-full text-left bg-white border border-gray-200 rounded-[4px] pl-3 pr-3 py-1.5 text-[13px] text-[#333333] flex items-center gap-1";
          const rowCls3 = "relative w-full text-left bg-gray-50 border border-gray-200 rounded-[4px] pl-3 pr-3 py-1.5 text-[13px] text-[#555555] flex items-center gap-1";
          return (
          <div key={category.id}>
            {/* 一级分类 */}
            {isRenaming ? (
              <div className={rowCls1}>
                <LevelTag level={1} isOpinionBook={isOpinionBook} />
                {renderRenameInput(category)}
                <CategoryBadge count={countSubtree(category)} />
              </div>
            ) : actionMode === 'add' ? (
              <div role="button" onClick={() => handleCategoryTap(category, 1)} className={`${rowCls1} cursor-pointer`}>
                <LevelTag level={1} isOpinionBook={isOpinionBook} />
                <span className="truncate">{category.name}</span>
                <span className="shrink-0 w-[18px] h-[18px] flex items-center justify-center rounded-[4px] bg-[#C9A227] text-white"><Plus className="w-3 h-3" /></span>
                <CategoryBadge count={countSubtree(category)} />
              </div>
            ) : (
              <button onClick={() => handleCategoryTap(category, 1)} className={rowCls1}>
                <LevelTag level={1} isOpinionBook={isOpinionBook} />
                <span className="truncate">{category.name}</span>
                <CategoryBadge count={countSubtree(category)} />
                {Number(id) === 37 && category.accountingMode === 'stock_portfolio' && (
                  <span className="ml-1 text-[10px] font-medium text-[#1565C0]">股票持仓</span>
                )}
              </button>
            )}

            {/* 二级分类 */}
            {hasChildren && (
              <div className="ml-3 pl-3 border-l-2 border-[#EEEEEE] mt-1 space-y-1">
                {category.children!.map((child) => {
                  const hasGrand = !!(child.children && child.children.length > 0);
                  return (
                  <div key={child.id}>
                    {isRenaming ? (
                      <div className={rowCls2}>
                        <LevelTag level={2} isOpinionBook={isOpinionBook} />
                        {renderRenameInput(child)}
                        <CategoryBadge count={countSubtree(child)} />
                      </div>
                    ) : actionMode === 'add' ? (
                      <div role="button" onClick={() => handleCategoryTap(child, 2)} className={`${rowCls2} cursor-pointer`}>
                        <LevelTag level={2} isOpinionBook={isOpinionBook} />
                        <span className="truncate">{child.name}</span>
                        <span className="shrink-0 w-[18px] h-[18px] flex items-center justify-center rounded-[4px] bg-[#C9A227] text-white"><Plus className="w-3 h-3" /></span>
                        <CategoryBadge count={countSubtree(child)} />
                      </div>
                    ) : (
                      <button onClick={() => handleCategoryTap(child, 2, category)} className={rowCls2}>
                        <LevelTag level={2} isOpinionBook={isOpinionBook} />
                        <span className="truncate">{child.name}</span>
                        <CategoryBadge count={countSubtree(child)} />
                      </button>
                    )}

                    {/* 三级分类 */}
                    {(hasGrand || (addTarget && addTarget.parentId === child.id && addTarget.level === 3)) && (
                      <div className="ml-3 pl-3 border-l-2 border-[#EEEEEE] mt-1 space-y-1">
                        {child.children!.map((grandchild) => (
                          isRenaming ? (
                            <div key={grandchild.id} className={rowCls3}>
                              <LevelTag level={3} isOpinionBook={isOpinionBook} />
                              {renderRenameInput(grandchild)}
                              <CategoryBadge count={countSubtree(grandchild)} />
                            </div>
                          ) : (
                            <button key={grandchild.id} onClick={() => handleCategoryTap(grandchild, 3)} className={rowCls3}>
                              <LevelTag level={3} isOpinionBook={isOpinionBook} />
                              <span className="truncate">{grandchild.name}</span>
                              <CategoryBadge count={countSubtree(grandchild)} />
                            </button>
                          )
                        ))}
                        {addTarget && addTarget.parentId === child.id && addTarget.level === 3 && renderAddRow(3)}
                      </div>
                    )}
                  </div>
                );})}
                {addTarget && addTarget.parentId === category.id && addTarget.level === 2 && renderAddRow(2)}
              </div>
            )}
            {addTarget && addTarget.parentId === category.id && addTarget.level === 2 && !hasChildren && (
              <div className="ml-3 pl-3 border-l-2 border-[#EEEEEE] mt-1">{renderAddRow(2)}</div>
            )}
          </div>
        );})}
        {actionMode === 'add' && (
          <div>
            {addTarget && addTarget.parentId === null ? renderAddRow(1) : (
              <button
                onClick={() => { setAddTarget({ parentId: null, level: 1 }); setAddName(""); }}
                className="w-full h-9 border border-dashed border-[#C9A227] text-[#8C6D0F] rounded-[4px] text-sm bg-white"
              >+ {label.addLevel1}</button>
            )}
          </div>
        )}
      </div>

      {/* 添加分类对话框 */}
      <Dialog open={isAddDialogOpen} onOpenChange={(open) => {
        if (!open) {
          setIsAddDialogOpen(false);
          setSelectedAction(null);
          setNewCategoryName("");
          setNewAccountingMode('manual_balance');
          setCopyToOtherType(false);
          setShowSubCategorySelect(false);
          setSelectedParentId(null);
        }
      }}>
        <DialogContent className="rounded-[6px] top-[5%] translate-y-0">
          <DialogHeader>
            <DialogTitle className={dlgTitleCls}>
              <LevelTag level={(selectedAction === 'level3' ? 3 : selectedAction === 'level2' ? 2 : 1)} isOpinionBook={isOpinionBook} />
              新增分类
            </DialogTitle>
          </DialogHeader>

          {/* 选择分类级别 */}
          {!selectedAction && (
            <div className="py-1 space-y-2">
              <button onClick={() => setSelectedAction('level1')} className={choiceRow}>
                <LevelTag level={1} isOpinionBook={isOpinionBook} />
                {label.addLevel1}
              </button>
              <button onClick={() => setSelectedAction('level2')} className={choiceRow}>
                <LevelTag level={2} isOpinionBook={isOpinionBook} />
                {label.addLevel2}
              </button>
              <button onClick={() => setSelectedAction('level3')} className={choiceRow}>
                <LevelTag level={3} isOpinionBook={isOpinionBook} />
                {label.addLevel3}
              </button>
            </div>
          )}

          {/* 输入分类名称 (一级和二级) */}
          {(selectedAction === 'level1' || selectedAction === 'level2') && (
            <div className="py-2 space-y-4">
              <div>
                <Label htmlFor="categoryName">{label.inputLabel}</Label>
                <Input
                  id="categoryName"
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  placeholder={label.inputPlaceholder}
                  className={inputCls}
                />
              </div>
              {selectedAction === 'level1' && Number(id) === 37 && (
                <div className="rounded-[4px] border border-[#E0E0E0] overflow-hidden">
                  <div className="px-3 py-2 bg-[#FAF3ED] text-sm font-medium text-[#222222]">核算方式（创建后不可切换）</div>
                  <label className={`flex items-start gap-3 px-3 py-3 cursor-pointer border-t ${newAccountingMode === 'manual_balance' ? 'bg-white' : 'bg-gray-50'}`}>
                    <input type="radio" name="accountingMode" value="manual_balance" checked={newAccountingMode === 'manual_balance'} onChange={() => setNewAccountingMode('manual_balance')} className="mt-1 accent-[#D32F2F]" />
                    <span><span className="block text-sm font-medium">手工余额</span><span className="block text-xs text-gray-500 mt-0.5">沿用日历余额、图片、提现和本金增减记录。</span></span>
                  </label>
                  <label className={`flex items-start gap-3 px-3 py-3 cursor-pointer border-t ${newAccountingMode === 'stock_portfolio' ? 'bg-[#F4F8FF]' : 'bg-gray-50'}`}>
                    <input type="radio" name="accountingMode" value="stock_portfolio" checked={newAccountingMode === 'stock_portfolio'} onChange={() => setNewAccountingMode('stock_portfolio')} className="mt-1 accent-[#1565C0]" />
                    <span><span className="block text-sm font-medium text-[#1565C0]">股票持仓</span><span className="block text-xs text-gray-500 mt-0.5">逐笔成交、盘尾估值与完整审计历史；不使用余额和图片。</span></span>
                  </label>
                </div>
              )}
              {usesIsolatedTypes && !(selectedAction === 'level1' && Number(id) === 37 && newAccountingMode === 'stock_portfolio') && (
                <label className="flex items-start gap-3 rounded-[4px] border border-[#E0E0E0] bg-[#FAF3ED] px-3 py-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={copyToOtherType}
                    onChange={(event) => setCopyToOtherType(event.target.checked)}
                    className="mt-1 accent-[#D32F2F]"
                  />
                  <span>
                    <span className="block text-sm font-medium text-[#222222]">
                      同时复制到{selectedType === "expense" ? "收入" : "支出"}端
                    </span>
                    <span className="block text-xs text-gray-500 mt-0.5">
                      不勾选时只在当前端新增，另一端不会出现这个分类。
                    </span>
                  </span>
                </label>
              )}
              <div className="flex gap-2">
                <Button
                  onClick={() => {
                    setIsAddDialogOpen(false);
                    setSelectedAction(null);
                    setNewCategoryName("");
                    setCopyToOtherType(false);
                  }}
                  variant="outline"
                  className={btnCancel}
                >
                  取消
                </Button>
                <Button
                  onClick={async () => {
                    if (!newCategoryName.trim()) {
                      toast.error("请输入分类名称");
                      return;
                    }

                    // 添加新分类
                    if (selectedAction === 'level1') {
                      // 添加一级分类
                      await addCategoryMutation.mutateAsync({
                        ledgerId: Number(id),
                        name: newCategoryName.trim(),
                        type: selectedType,
                        ...(usesIsolatedTypes && copyToOtherType ? { copyToOtherType: true } : {}),
                        ...(Number(id) === 37 ? { accountingMode: newAccountingMode } : {}),
                        icon: "📝",
                        color: selectedType === "income" ? "#10b981" : "#ef4444",
                      });
                    } else if (selectedAction === 'level2') {
                      // 添加二级分类
                      await addCategoryMutation.mutateAsync({
                        ledgerId: Number(id),
                        name: newCategoryName.trim(),
                        type: selectedType,
                        ...(usesIsolatedTypes && copyToOtherType ? { copyToOtherType: true } : {}),
                        parentId: currentCategoryId!,
                        icon: "📝",
                        color: selectedType === "income" ? "#10b981" : "#ef4444",
                      });
                    } else if (selectedAction === 'level3') {
                      // 添加三级分类
                      await addCategoryMutation.mutateAsync({
                        ledgerId: Number(id),
                        name: newCategoryName.trim(),
                        type: selectedType,
                        ...(usesIsolatedTypes && copyToOtherType ? { copyToOtherType: true } : {}),
                        parentId: selectedParentId!,
                        icon: "📝",
                        color: selectedType === "income" ? "#10b981" : "#ef4444",
                      });
                    }

                    setIsAddDialogOpen(false);
                    setSelectedAction(null);
                    setNewCategoryName("");
                    setNewAccountingMode('manual_balance');
                    setCopyToOtherType(false);
                    setShowSubCategorySelect(false);
                    setSelectedParentId(null);
                  }}
                  className={btnGold}
                  disabled={addCategoryMutation.isPending}
                >
                  {addCategoryMutation.isPending ? "正在添加..." : "确定新增"}
                </Button>
              </div>
            </div>
          )}

          {/* 选择二级分类 (三级) */}
          {selectedAction === 'level3' && !showSubCategorySelect && (
            <div className="py-1 space-y-2 max-h-[55vh] overflow-y-auto">
              {categories.find(c => c.id === currentCategoryId)?.children?.map((subCat) => (
                <button
                  key={subCat.id}
                  onClick={() => {
                    setSelectedParentId(subCat.id);
                    setShowSubCategorySelect(true);
                  }}
                  className={choiceRow}
                >
                  <LevelTag level={2} isOpinionBook={isOpinionBook} />
                  {subCat.name}
                </button>
              )) || <div className="text-center text-gray-400 py-4">{isOpinionBook ? '暂无桌号' : '暂无二级分类'}</div>}
            </div>
          )}

          {/* 输入三级分类名称 */}
          {selectedAction === 'level3' && showSubCategorySelect && (
            <div className="py-2 space-y-4">
              <div>
                <Label htmlFor="categoryName">{label.inputLabel}</Label>
                <Input
                  id="categoryName"
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  placeholder={label.inputPlaceholder}
                  className={inputCls}
                />
              </div>
              {usesIsolatedTypes && (
                <label className="flex items-start gap-3 rounded-[4px] border border-[#E0E0E0] bg-[#FAF3ED] px-3 py-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={copyToOtherType}
                    onChange={(event) => setCopyToOtherType(event.target.checked)}
                    className="mt-1 accent-[#D32F2F]"
                  />
                  <span>
                    <span className="block text-sm font-medium text-[#222222]">
                      同时复制到{selectedType === "expense" ? "收入" : "支出"}端
                    </span>
                    <span className="block text-xs text-gray-500 mt-0.5">
                      不勾选时只在当前端新增，另一端不会出现这个分类。
                    </span>
                  </span>
                </label>
              )}
              <div className="flex gap-2">
                <Button
                  onClick={() => {
                    setIsAddDialogOpen(false);
                    setSelectedAction(null);
                    setShowSubCategorySelect(false);
                    setNewCategoryName("");
                    setCopyToOtherType(false);
                  }}
                  variant="outline"
                  className={btnCancel}
                >
                  取消
                </Button>
                <Button
                  onClick={async () => {
                    if (!newCategoryName.trim()) {
                      toast.error("请输入分类名称");
                      return;
                    }

                    // 调用API添加三级分类
                    await addCategoryMutation.mutateAsync({
                      ledgerId: Number(id),
                      name: newCategoryName.trim(),
                      type: selectedType,
                      ...(usesIsolatedTypes && copyToOtherType ? { copyToOtherType: true } : {}),
                      parentId: selectedParentId!,
                      sortOrder: Number(newCategorySortOrder),
                    });

                    setIsAddDialogOpen(false);
                    setSelectedAction(null);
                    setShowSubCategorySelect(false);
                    setNewCategoryName("");
                    setCopyToOtherType(false);
                    setSelectedParentId(null);
                  }}
                  className={btnGold}
                  disabled={addCategoryMutation.isPending}
                >
                  {addCategoryMutation.isPending ? "正在添加..." : "确定新增"}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* 删除确认对话框 */}
      <Dialog open={showDeleteConfirm} onOpenChange={(open) => { setShowDeleteConfirm(open); if (!open) setForceDelete(false); }}>
        <DialogContent className="rounded-[6px]">
          <DialogHeader>
            <DialogTitle className={dlgTitleCls}>
              <span className="w-[18px] h-[18px] rounded-[4px] bg-[#D32F2F] text-white text-[11px] font-bold flex items-center justify-center">删</span>
              确认删除
            </DialogTitle>
          </DialogHeader>

          <div className="py-2 space-y-4">
            <div className="border border-gray-200 rounded-[4px] px-3 py-2.5 flex items-center gap-2 bg-gray-50">
              {categoryToDelete && <LevelTag level={(categoryToDelete.parentId === null ? 1 : categoryToDelete.children && categoryToDelete.children.length > 0 ? 2 : 3)} isOpinionBook={isOpinionBook} />}
              <span className="text-[14px] text-[#222222] truncate">{categoryToDelete?.name || ''}</span>
            </div>

            {/* 如果是一级或二级分类，显示级联删除提示 */}
            {categoryToDelete && (
              (categoryToDelete.parentId === null ||
               (categoryToDelete.children && categoryToDelete.children.length > 0))
            ) && (
              <div className="bg-[#FAF3ED] border border-[#E0D3C0] rounded-[4px] p-3">
                <p className="text-sm text-[#8D6E63]">
                  {label.cascadeWarning}
                </p>
              </div>
            )}

            {/* 管理员专属：强制删除选项 */}
            {isAdmin && (
              <div className="bg-[#FFEBEE] border border-[#FFCDD2] rounded-[4px] p-3">
                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={forceDelete}
                    onChange={(e) => setForceDelete(e.target.checked)}
                    className="mt-0.5 accent-[#D32F2F]"
                  />
                  <div>
                    <p className="text-sm font-medium text-[#C62828]">强制删除（仅管理员）</p>
                    <p className="text-xs text-[#E57373] mt-0.5">勾选后将同时删除该分类及子分类下的所有账目记录，此操作不可恢复</p>
                  </div>
                </label>
              </div>
            )}

            <div className="flex gap-2">
              <Button
                onClick={() => {
                  setShowDeleteConfirm(false);
                  setCategoryToDelete(null);
                }}
                variant="outline"
                className={btnCancel}
              >
                取消
              </Button>
              <Button
                onClick={async () => {
                  if (!categoryToDelete) return;

                  // 判断是否需要级联删除
                  const needsCascade = categoryToDelete.parentId === null ||
                                      (categoryToDelete.children && categoryToDelete.children.length > 0);

                  await deleteCategoryMutation.mutateAsync({
                    categoryId: categoryToDelete.id,
                    cascade: needsCascade || forceDelete,
                    force: forceDelete,
                  });
                }}
                className={btnRed}
                disabled={deleteCategoryMutation.isPending}
              >
                {deleteCategoryMutation.isPending ? "正在删除..." : "确认删除"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* 删除前迁移账目 */}
      <Dialog open={!!deleteMigrate} onOpenChange={(open) => { if (!open) { setDeleteMigrate(null); setMigrateMoves({}); setMigrateBatch(undefined); } }}>
        <DialogContent className="rounded-[6px] max-w-md p-0 gap-0 overflow-hidden">
          <div className="px-4 pt-4 pb-3 border-b border-gray-200">
            <DialogTitle className="text-[16px] font-bold text-[#222222] flex items-center gap-2">
              <span className="w-[18px] h-[18px] rounded-[4px] bg-[#D32F2F] text-white text-[11px] font-bold flex items-center justify-center">删</span>
              删除前先迁移账目
            </DialogTitle>
            <p className="mt-1.5 text-[13px] leading-5 text-[#666666]">
              「{deleteMigrate?.cat.name}」及下面 {deleteMigrate ? Math.max(deleteMigrate.sources.length - 1, 0) : 0} 个子标签还有 <strong className="text-[#D32F2F]">{deleteMigrate?.total || 0}</strong> 条账目，逐条选好迁到哪个标签后才能删除。
            </p>
          </div>
          <div className="px-4 py-3 border-b border-gray-200 flex items-center gap-2">
            <span className="text-[13px] text-[#555555] shrink-0">全部迁到</span>
            <select
              value={migrateBatch === undefined ? "" : String(migrateBatch)}
              onChange={(e) => {
                if (e.target.value === "") return;
                const v = Number(e.target.value);
                setMigrateBatch(v);
                const next: Record<number, number | undefined> = {};
                (deleteMigrate?.sources || []).forEach(sr => { next[sr.id] = v; });
                setMigrateMoves(next);
              }}
              className="flex-1 h-9 px-2 border border-gray-300 rounded-[4px] text-[13px] bg-white min-w-0"
            >
              <option value="">一键设置（可选）</option>
              {migrateTargetOptions.map(o => (
                <option key={o.id} value={String(o.id)}>{o.label}</option>
              ))}
            </select>
          </div>
          <div className="px-4 py-2 max-h-[46vh] overflow-y-auto divide-y divide-gray-100">
            {migrateTargetOptions.length === 0 && (
              <p className="py-4 text-[13px] text-[#D32F2F]">没有可迁移的目标标签，请先新增一个同类型的标签。</p>
            )}
            {(deleteMigrate?.sources || []).map(sr => (
              <div key={sr.id} className="py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] text-[#222222] truncate">{sr.id === Number(deleteMigrate?.cat.id) ? sr.name : `${deleteMigrate?.cat.name} / ${sr.path}`}</span>
                  <span className="shrink-0 text-[11px] px-1.5 h-[18px] leading-[18px] rounded-[3px] bg-[#D32F2F] text-white font-bold">{sr.count}条</span>
                </div>
                <select
                  value={migrateMoves[sr.id] === undefined ? "" : String(migrateMoves[sr.id])}
                  onChange={(e) => setMigrateMoves(prev => ({ ...prev, [sr.id]: e.target.value === "" ? undefined : Number(e.target.value) }))}
                  className={`mt-1.5 w-full h-9 px-2 border rounded-[4px] text-[13px] bg-white ${migrateMoves[sr.id] === undefined ? 'border-[#FF9800]' : 'border-gray-300'}`}
                >
                  <option value="">迁到...</option>
                  {migrateTargetOptions.map(o => (
                    <option key={o.id} value={String(o.id)}>{o.label}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>
          <div className="px-4 py-3 flex gap-2 border-t border-gray-200 bg-[#FAFAFA]">
            <Button variant="outline" className={`flex-1 h-10 rounded-[4px] ${btnCancel}`} onClick={() => { setDeleteMigrate(null); setMigrateMoves({}); setMigrateBatch(undefined); }}>
              取消
            </Button>
            <Button
              className={`flex-1 h-10 rounded-[4px] ${btnRed}`}
              disabled={migrateDeleteMutation.isPending || migrateTargetOptions.length === 0 || !deleteMigrate || deleteMigrate.sources.some(sr => migrateMoves[sr.id] === undefined)}
              onClick={async () => {
                if (!deleteMigrate) return;
                await migrateDeleteMutation.mutateAsync({
                  categoryId: deleteMigrate.cat.id,
                  moves: deleteMigrate.sources.map(sr => ({ fromCategoryId: sr.id, toCategoryId: migrateMoves[sr.id]! })),
                });
              }}
            >
              {migrateDeleteMutation.isPending ? "迁移删除中..." : "迁移并删除"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* 批量替换对话框 */}
      <Dialog open={showReplaceDialog} onOpenChange={setShowReplaceDialog}>
        <DialogContent className="rounded-[6px] max-w-sm">
          <DialogHeader>
            <DialogTitle className={dlgTitleCls}>
              <span className="w-[18px] h-[18px] rounded-[4px] bg-[#FF9800] text-white text-[11px] font-bold flex items-center justify-center">移</span>
              移动标签
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="rounded-[4px] bg-[#FFF3E0] border border-[#FFCC80] px-3 py-2.5 text-[13px] leading-5 text-[#BF360C]">
              移动后，该标签下面的<strong>子标签</strong>和该标签下的<strong>所有账目</strong>会一起跟着走，层级保持不变（二级仍是二级、三级仍是三级）。
            </div>
            <div>
              <Label>要移动的标签</Label>
              <div className="mt-1 border border-gray-200 rounded-[4px] px-3 py-2.5 bg-gray-50 flex items-center gap-2">
                {categoryToReplace && <LevelTag level={(categoryToReplace.parentId === null ? 1 : categoryToReplace.children && categoryToReplace.children.length > 0 ? 2 : 3)} isOpinionBook={isOpinionBook} />}
                <span className="text-[14px] text-[#222222] truncate">{categoryToReplace ? getCategoryFullPath(categoryToReplace.id) : ''}</span>
                {categoryToReplace && <span className="ml-auto shrink-0 text-xs text-gray-500">{countSubtree(categoryToReplace)}条</span>}
              </div>
              <p className="mt-1.5 text-xs text-gray-500">该标签下面的所有子标签和账目会一起跟着移动。</p>
            </div>

            <div>
              <Label>{srcMoveLevel === 2 ? '移到另一个一级标签下（仍是二级）' : '移到另一个二级标签下（仍是三级）'}</Label>
              <select
                value={targetCategoryId === undefined || targetCategoryId === null ? "" : String(targetCategoryId)}
                onChange={(e) => setTargetCategoryId(e.target.value === "" ? undefined : Number(e.target.value))}
                className="w-full mt-1 h-10 px-3 border border-gray-300 rounded-[4px] text-sm bg-white"
              >
                <option value="">请选择目标位置...</option>
                {replaceTargetOptions.map(o => (
                  <option key={o.value} value={String(o.value)}>{o.label}</option>
                ))}
              </select>
              {replaceTargetOptions.length === 0 && (
                <p className="mt-1.5 text-xs text-[#E65100]">没有可移动的位置：目标上级不能重名，也没有其他同级位置。</p>
              )}
            </div>

            {affectedCount > 0 && (
              <div className="bg-[#E3F2FD] border border-[#BBDEFB] rounded-[4px] p-3">
                <p className="text-sm text-[#1565C0]">
                  将影响 <strong>{affectedCount}</strong> 条记账记录
                </p>
              </div>
            )}

            <div className="flex gap-2">
              <Button
                onClick={() => {
                  setShowReplaceDialog(false);
                  setCategoryToReplace(null);
                  setTargetCategoryId(undefined);
                  setAffectedCount(0);
                }}
                variant="outline"
                className={btnCancel}
              >
                取消
              </Button>
              <Button
                onClick={async () => {
                  if (!categoryToReplace || targetCategoryId === undefined || targetCategoryId === null) return;
                  replaceCategoryMutation.mutate({
                    ledgerId: Number(id),
                    categoryId: categoryToReplace.id,
                    newParentId: targetCategoryId,
                  });
                }}
                className={btnOrange}
                disabled={targetCategoryId === undefined || targetCategoryId === null || replaceCategoryMutation.isPending}
              >
                {replaceCategoryMutation.isPending ? "移动中..." : "确认移动"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* 重命名弹窗 */}
      <Dialog open={showRenameDialog} onOpenChange={(open) => {
        if (!open) {
          setShowRenameDialog(false);
          setCategoryToRename(null);
          setRenameValue("");
        }
      }}>
        <DialogContent className="rounded-[6px] max-w-sm">
          <DialogHeader>
            <DialogTitle className={dlgTitleCls}>
              <span className="w-[18px] h-[18px] rounded-[4px] bg-[#4CAF50] text-white text-[11px] font-bold flex items-center justify-center">改</span>
              修改分类名称
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>当前名称</Label>
              <div className="mt-1 border border-gray-200 rounded-[4px] px-3 py-2.5 bg-gray-50 flex items-center gap-2">
                {categoryToRename && <LevelTag level={(categoryToRename.parentId === null ? 1 : categoryToRename.children && categoryToRename.children.length > 0 ? 2 : 3)} isOpinionBook={isOpinionBook} />}
                <span className="text-[14px] text-[#222222] truncate">{categoryToRename?.name}</span>
              </div>
            </div>
            <div>
              <Label>新名称</Label>
              <Input
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                placeholder="请输入新的分类名称"
                className={inputCls}
                maxLength={50}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && renameValue.trim() && !updateCategoryMutation.isPending) {
                    updateCategoryMutation.mutate({ categoryId: categoryToRename!.id, name: renameValue.trim() });
                  }
                }}
              />
            </div>
            <div className="flex gap-2">
              <Button
                onClick={() => {
                  setShowRenameDialog(false);
                  setCategoryToRename(null);
                  setRenameValue("");
                }}
                variant="outline"
                className={btnCancel}
              >
                取消
              </Button>
              <Button
                onClick={() => {
                  if (!categoryToRename || !renameValue.trim()) return;
                  updateCategoryMutation.mutate({ categoryId: categoryToRename.id, name: renameValue.trim() });
                }}
                className={btnGreen}
                disabled={!renameValue.trim() || renameValue.trim() === categoryToRename?.name || updateCategoryMutation.isPending}
              >
                {updateCategoryMutation.isPending ? "修改中..." : "确认改名"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default LedgerCategories;
