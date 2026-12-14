import { useState, useEffect } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { useLocation, useParams } from "wouter";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Plus, Minus, ChevronRight, ChevronDown, Trash2, Store } from "lucide-react";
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

const LedgerCategories = () => {
  const [, setLocation] = useLocation();
  const { id } = useParams<{ id: string }>();
  const utils = trpc.useUtils();

  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategorySortOrder, setNewCategorySortOrder] = useState("1");
  const [selectedParentId, setSelectedParentId] = useState<number | null>(null);
  const [selectedType, setSelectedType] = useState<CategoryType>(() =>
    new URLSearchParams(window.location.search).get("type") === "income" ? "income" : "expense"
  );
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
  const [isDeleteMode, setIsDeleteMode] = useState(false);
  const [categoryToDelete, setCategoryToDelete] = useState<Category | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  
  // 批量替换状态
  const [showReplaceDialog, setShowReplaceDialog] = useState(false);
  const [categoryToReplace, setCategoryToReplace] = useState<Category | null>(null);
  const [targetCategoryId, setTargetCategoryId] = useState<number | null>(null);
  const [affectedCount, setAffectedCount] = useState<number>(0);

  // 强制删除状态
  const [forceDelete, setForceDelete] = useState(false);

  // 重命名状态
  const [showRenameDialog, setShowRenameDialog] = useState(false);
  const [categoryToRename, setCategoryToRename] = useState<Category | null>(null);
  const [renameValue, setRenameValue] = useState("");
  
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

  useEffect(() => {
    setExpandedCategories(new Set());
    setExpandedSubCategories(new Set());
  }, [selectedType]);

  // 添加分类的mutation
  const addCategoryMutation = trpc.ledger.addCategory.useMutation({
    onSuccess: () => {
      toast.success("分类添加成功");
      setCopyToOtherType(false);
      // 勾选复制时另一端也新增了分类，必须同时失效两端的查询缓存。
      void utils.ledger.getCategories.invalidate();
      refetchCategories();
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
      setShowDeleteConfirm(false);
      setCategoryToDelete(null);
    },
    onError: (error) => {
      toast.error(`删除失败: ${error.message}`);
    },
  });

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
  const replaceCategoryMutation = trpc.ledger.replaceCategory.useMutation({
    onSuccess: (data) => {
      toast.success(`替换成功，共修改${data.affectedCount}条记录`);
      refetchCategories();
      setShowReplaceDialog(false);
      setCategoryToReplace(null);
      setTargetCategoryId(null);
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

  return (
    <div className="min-h-screen bg-gray-50">
      {/* 顶部导航 */}
      <div className="bg-white p-4 flex items-center justify-center relative border-b sticky top-0 z-10">
        <button className="absolute left-4" onClick={() => setLocation(backPath)}>
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="text-lg font-semibold">{label.pageTitle}</h1>
        <button
          onClick={() => {
            setCurrentCategoryId(null);
            setSelectedAction('level1');
            setIsAddDialogOpen(true);
          }}
          className="absolute right-4 w-8 h-8 flex items-center justify-center border border-[#1976D2] text-[#1976D2] rounded active:bg-blue-50"
          aria-label={label.addLevel1}
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>

      {/* 收入/支出分类切换：两端的分类完全独立，新增时再询问是否复制 */}
      {usesIsolatedTypes && (
        <div className="px-4 pt-3">
          <div className="bg-white rounded-xl border border-gray-100 p-1 flex shadow-sm">
            {(["expense", "income"] as const).map((type) => (
              <button
                key={type}
                type="button"
                aria-pressed={selectedType === type}
                onClick={() => setSelectedType(type)}
                className={`flex-1 py-2 text-sm text-center rounded-lg transition-colors ${
                  selectedType === type
                    ? "bg-[#1976D2] text-white font-semibold"
                    : "text-gray-600 bg-white"
                }`}
              >
                {type === "expense" ? "支出分类" : "收入分类"}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-gray-400">
            收入与支出分类相互独立，新增时可选择是否复制到另一端。
          </p>
        </div>
      )}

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
        {categories.map((category) => (
          <div key={category.id}>
            <div>
              {/* 一级分类标题 */}
              <div className="bg-gray-100 px-3 py-1 text-xs text-gray-600">{label.level1}</div>
              
              {/* 一级分类 */}
              <div className="bg-white p-1">
                <div className="flex items-center justify-between">
                  <button
                    onClick={() => {
                      if (isDeleteMode) {
                        setCategoryToDelete(category);
                        setShowDeleteConfirm(true);
                      } else {
                        toggleCategory(category.id);
                      }
                    }}
                    className="relative px-4 py-2 bg-gray-50 rounded text-sm border border-gray-200 hover:bg-gray-100"
                  >
                    {isDeleteMode && (
                      <span className="absolute -top-1 -left-1 w-5 h-5 bg-[#D32F2F] text-white rounded-full flex items-center justify-center text-xs">
                        -
                      </span>
                    )}
                    {category.name}
                    {Number(id) === 37 && category.accountingMode === 'stock_portfolio' && (
                      <span className="ml-2 text-[10px] font-medium text-[#1565C0]">股票持仓</span>
                    )}
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        setCategoryToRename(category);
                        setRenameValue(category.name);
                        setShowRenameDialog(true);
                      }}
                      className="px-2 py-1 text-xs border border-[#4CAF50] text-[#4CAF50] rounded hover:bg-[#E8F5E9]"
                    >
                      改名
                    </button>
                    <button
                      onClick={() => {
                        setCategoryToReplace(category);
                        setShowReplaceDialog(true);
                      }}
                      className="px-2 py-1 text-xs border border-[#FF9800] text-[#FF9800] rounded hover:bg-[#FFF3E0]"
                    >
                      替换
                    </button>
                    {category.accountingMode !== 'stock_portfolio' && <button
                      onClick={() => {
                        setCurrentCategoryId(category.id);
                        setSelectedAction(null);
                        setIsAddDialogOpen(true);
                      }}
                      className="w-8 h-8 flex items-center justify-center border border-[#1976D2] text-[#1976D2] rounded hover:bg-[#F5F5F5]"
                    >
                      <Plus className="w-4 h-4" />
                    </button>}
                    <button
                      onClick={() => setIsDeleteMode(!isDeleteMode)}
                      className={`w-8 h-8 flex items-center justify-center border rounded hover:bg-[#F5F5F5] ${
                        isDeleteMode 
                          ? 'border-[#D32F2F] text-[#D32F2F] bg-[#FFEBEE]' 
                          : 'border-[#1976D2] text-[#1976D2]'
                      }`}
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* 二级分类 */}
            {expandedCategories.has(category.id) && category.children && category.children.length > 0 && (
              <div>
                <div>
                  {/* 二级分类标题 */}
                  <div className="bg-gray-100 px-3 py-1 text-xs text-gray-600">{label.level2}</div>
                </div>
                
                {category.children.map((child) => (
                  <div key={child.id}>
                    {/* 二级分类容器 */}
                    <div className="bg-white p-1">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          onClick={() => {
                            if (isDeleteMode) {
                              setCategoryToDelete(child);
                              setShowDeleteConfirm(true);
                            } else {
                              toggleSubCategory(child.id);
                            }
                          }}
                          className="relative px-4 py-2 bg-gray-50 rounded text-sm border border-gray-200 hover:bg-gray-100"
                        >
                          {isDeleteMode && (
                            <span className="absolute -top-1 -left-1 w-5 h-5 bg-[#D32F2F] text-white rounded-full flex items-center justify-center text-xs">
                              -
                            </span>
                          )}
                          {child.name}
                        </button>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => {
                              setCategoryToRename(child);
                              setRenameValue(child.name);
                              setShowRenameDialog(true);
                            }}
                            className="px-2 py-1 text-xs border border-[#4CAF50] text-[#4CAF50] rounded hover:bg-[#E8F5E9]"
                          >
                            改名
                          </button>
                          <button
                            onClick={() => {
                              setCategoryToReplace(child);
                              setShowReplaceDialog(true);
                            }}
                            className="px-2 py-1 text-xs border border-[#FF9800] text-[#FF9800] rounded hover:bg-[#FFF3E0]"
                          >
                            替换
                          </button>
                          <button
                            onClick={() => {
                              setCurrentCategoryId(category.id);
                              setSelectedParentId(child.id);
                              setSelectedAction('level3');
                              setShowSubCategorySelect(true);
                              setIsAddDialogOpen(true);
                            }}
                            className="w-8 h-8 flex items-center justify-center border border-[#1976D2] text-[#1976D2] rounded hover:bg-[#F5F5F5]"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* 三级分类 */}
                    {expandedSubCategories.has(child.id) && child.children && child.children.length > 0 && (
                      <div>
                        <div className="bg-gray-100 px-3 py-1 text-xs text-gray-600">{label.level3}</div>
                        {child.children.map((grandchild) => (
                          <div key={grandchild.id} className="bg-white p-1">
                            <div className="flex items-center justify-between">
                              <button
                                onClick={() => {
                                  if (isDeleteMode) {
                                    setCategoryToDelete(grandchild);
                                    setShowDeleteConfirm(true);
                                  }
                                }}
                                className="relative px-4 py-2 bg-gray-50 rounded text-sm border border-gray-200 hover:bg-gray-100"
                              >
                                {isDeleteMode && (
                                  <span className="absolute -top-1 -left-1 w-5 h-5 bg-[#D32F2F] text-white rounded-full flex items-center justify-center text-xs">
                                    -
                                  </span>
                                )}
                                {grandchild.name}
                              </button>
                              <button
                                onClick={() => {
                                  setCategoryToRename(grandchild);
                                  setRenameValue(grandchild.name);
                                  setShowRenameDialog(true);
                                }}
                                className="px-2 py-1 text-xs border border-[#4CAF50] text-[#4CAF50] rounded hover:bg-[#E8F5E9]"
                              >
                                改名
                              </button>
                              <button
                                onClick={() => {
                                  setCategoryToReplace(grandchild);
                                  setShowReplaceDialog(true);
                                }}
                                className="px-2 py-1 text-xs border border-[#FF9800] text-[#FF9800] rounded hover:bg-[#FFF3E0]"
                              >
                                替换
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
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
        <DialogContent className="top-[5%] translate-y-0">
          <DialogHeader>
            <DialogTitle>{label.addDialogTitle}</DialogTitle>
          </DialogHeader>
          
          {/* 选择分类级别 */}
          {!selectedAction && (
            <div className="py-2">
              <button
                onClick={() => setSelectedAction('level1')}
                className="w-full px-4 py-4 text-center text-lg hover:bg-gray-50"
              >
                {label.addLevel1}
              </button>
              <div className="border-t border-gray-200"></div>
              <button
                onClick={() => setSelectedAction('level2')}
                className="w-full px-4 py-4 text-center text-lg hover:bg-gray-50"
              >
                {label.addLevel2}
              </button>
              <div className="border-t border-gray-200"></div>
              <button
                onClick={() => setSelectedAction('level3')}
                className="w-full px-4 py-4 text-center text-lg hover:bg-gray-50"
              >
                {label.addLevel3}
              </button>
            </div>
          )}
          
          {/* 输入分类名称 (一级和二级) */}
          {(selectedAction === 'level1' || selectedAction === 'level2') && (
            <div className="py-4 space-y-4">
              <div>
                <Label htmlFor="categoryName">{label.inputLabel}</Label>
                <Input
                  id="categoryName"
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  placeholder={label.inputPlaceholder}
                />
              </div>
              {selectedAction === 'level1' && Number(id) === 37 && (
                <div className="rounded-lg border border-[#E0E0E0] overflow-hidden">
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
                <label className="flex items-start gap-3 rounded-lg border border-[#E0E0E0] bg-[#FAF3ED] px-3 py-3 cursor-pointer">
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
                  className="flex-1"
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
                  className="flex-1"
                  disabled={addCategoryMutation.isPending}
                >
                  {addCategoryMutation.isPending ? "正在添加..." : "确定"}
                </Button>
              </div>
            </div>
          )}
          
          {/* 选择二级分类 (三级) */}
          {selectedAction === 'level3' && !showSubCategorySelect && (
            <div className="py-4">
              {categories.find(c => c.id === currentCategoryId)?.children?.map((subCat) => (
                <div key={subCat.id}>
                  <button
                    onClick={() => {
                      setSelectedParentId(subCat.id);
                      setShowSubCategorySelect(true);
                    }}
                    className="w-full px-4 py-4 text-center text-lg hover:bg-gray-50"
                  >
                    {subCat.name}
                  </button>
                  <div className="border-t border-gray-200"></div>
                </div>
              )) || <div className="text-center text-gray-400 py-4">{isOpinionBook ? '暂无桌号' : '暂无二级分类'}</div>}
            </div>
          )}
          
          {/* 输入三级分类名称 */}
          {selectedAction === 'level3' && showSubCategorySelect && (
            <div className="py-4 space-y-4">
              <div>
                <Label htmlFor="categoryName">{label.inputLabel}</Label>
                <Input
                  id="categoryName"
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  placeholder={label.inputPlaceholder}
                />
              </div>
              {usesIsolatedTypes && (
                <label className="flex items-start gap-3 rounded-lg border border-[#E0E0E0] bg-[#FAF3ED] px-3 py-3 cursor-pointer">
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
                  className="flex-1"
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
                  className="flex-1"
                  disabled={addCategoryMutation.isPending}
                >
                  {addCategoryMutation.isPending ? "正在添加..." : "确定"}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* 删除确认对话框 */}
      <Dialog open={showDeleteConfirm} onOpenChange={(open) => { setShowDeleteConfirm(open); if (!open) setForceDelete(false); }}>
        <DialogContent className="top-[5%] translate-y-0">
          <DialogHeader>
            <DialogTitle>确认删除</DialogTitle>
          </DialogHeader>
          
          <div className="py-4 space-y-4">
            <p className="text-gray-700">
              {label.deleteMsg(categoryToDelete?.name || '')}
            </p>
            
            {/* 如果是一级或二级分类，显示级联删除提示 */}
            {categoryToDelete && (
              (categoryToDelete.parentId === null || 
               (categoryToDelete.children && categoryToDelete.children.length > 0))
            ) && (
              <div className="bg-[#FAF3ED] border border-yellow-200 rounded p-3">
                <p className="text-sm text-yellow-800">
                  {label.cascadeWarning}
                </p>
              </div>
            )}

            {/* 管理员专属：强制删除选项 */}
            {isAdmin && (
              <div className="bg-red-50 border border-red-200 rounded p-3">
                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={forceDelete}
                    onChange={(e) => setForceDelete(e.target.checked)}
                    className="mt-0.5 accent-red-600"
                  />
                  <div>
                    <p className="text-sm font-medium text-red-700">强制删除（仅管理员）</p>
                    <p className="text-xs text-red-500 mt-0.5">勾选后将同时删除该分类及子分类下的所有账目记录，此操作不可恢复</p>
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
                className="flex-1"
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
                  
                  setIsDeleteMode(false);
                }}
                className="flex-1 bg-[#D32F2F] hover:bg-[#D32F2F]"
                disabled={deleteCategoryMutation.isPending}
              >
                {deleteCategoryMutation.isPending ? "正在删除..." : "确认删除"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* 批量替换对话框 */}
      <Dialog open={showReplaceDialog} onOpenChange={setShowReplaceDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>批量替换分类</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="bg-[#FFF3E0] border border-[#FF9800] rounded p-3">
              <p className="text-sm text-[#E65100]">
                将所有使用 <strong>"{categoryToReplace ? getCategoryFullPath(categoryToReplace.id) : ''}"</strong> 分类的记账记录替换为其他分类
              </p>
            </div>
            
            <div>
              <Label>选择目标分类</Label>
              <select
                value={targetCategoryId || ""}
                onChange={(e) => setTargetCategoryId(Number(e.target.value))}
                className="w-full mt-1 p-2 border border-gray-300 rounded"
              >
                <option value="">请选择...</option>
                {categoriesData
                  ?.filter((cat: any) => cat.id !== categoryToReplace?.id)
                  .map((cat: any) => (
                    <option key={cat.id} value={cat.id}>
                      {getCategoryFullPath(cat.id)}
                    </option>
                  ))}
              </select>
            </div>
            
            {affectedCount > 0 && (
              <div className="bg-blue-50 border border-blue-200 rounded p-3">
                <p className="text-sm text-blue-800">
                  将影响 <strong>{affectedCount}</strong> 条记账记录
                </p>
              </div>
            )}
            
            <div className="flex gap-2">
              <Button
                onClick={() => {
                  setShowReplaceDialog(false);
                  setCategoryToReplace(null);
                  setTargetCategoryId(null);
                  setAffectedCount(0);
                }}
                variant="outline"
                className="flex-1"
              >
                取消
              </Button>
              <Button
                onClick={async () => {
                  if (!categoryToReplace || !targetCategoryId) return;
                  replaceCategoryMutation.mutate({
                    ledgerId: Number(id),
                    sourceCategoryId: categoryToReplace.id,
                    targetCategoryId: targetCategoryId,
                  });
                }}
                className="flex-1 bg-[#FF9800] hover:bg-[#F57C00]"
                disabled={!targetCategoryId || replaceCategoryMutation.isPending}
              >
                {replaceCategoryMutation.isPending ? "替换中..." : "确认替换"}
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
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>修改分类名称</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>当前名称</Label>
              <p className="text-sm text-gray-500 mt-1">{categoryToRename?.name}</p>
            </div>
            <div>
              <Label>新名称</Label>
              <Input
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                placeholder="请输入新的分类名称"
                className="mt-1"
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
                className="flex-1"
              >
                取消
              </Button>
              <Button
                onClick={() => {
                  if (!categoryToRename || !renameValue.trim()) return;
                  updateCategoryMutation.mutate({ categoryId: categoryToRename.id, name: renameValue.trim() });
                }}
                className="flex-1 bg-[#4CAF50] hover:bg-[#388E3C]"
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
