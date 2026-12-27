import { D07SupportSessionBanner } from "@/components/miban-architecture-d07-session-security";
import { lazy, Suspense, useEffect } from "react";
// App v2.1 - 强制重新构建
import { Toaster } from "@/components/ui/sonner";
import { CenterToastProvider } from "@/components/ui/center-toast";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Route, Switch, Redirect, useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import ErrorBoundary from "./components/ErrorBoundary";
import VersionGuard from "./components/VersionGuard";
import { ThemeProvider } from "./contexts/ThemeContext";
import { ColorThemeProvider } from "./contexts/ColorThemeContext";
import { Loader2 } from "lucide-react";
import { useVersionCheck } from "@/hooks/useVersionCheck";
import { useTokenPersistence } from "@/hooks/useTokenPersistence";
import { useNavSourceTracker } from "@/hooks/useSmartBack";
import { SuperViewBanner } from "@/components/SuperViewBanner";
import { InformationCollectionTracker } from "@/hooks/useInformationCollection";
import { isAdminRechargeManagementPage } from "@/lib/adminWalletRequests";
import Ledger37ManagementRouteGate from "@/components/Ledger37ManagementRouteGate";


// HMR 热更新提示音模块
let hmrAudioContext: AudioContext | null = null;
let hmrAudioUnlocked = false;

const initHmrAudio = () => {
  if (!hmrAudioContext) {
    hmrAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
  }
  if (hmrAudioContext.state === 'suspended') {
    hmrAudioContext.resume();
  }
  hmrAudioUnlocked = true;
};

const playHmrSound = () => {
  if (!hmrAudioUnlocked || !hmrAudioContext) return;
  try {
    if (hmrAudioContext.state === 'suspended') {
      hmrAudioContext.resume();
    }
    const now = hmrAudioContext.currentTime;
    // 清脆的叮咚声
    [880, 1100].forEach((freq, i) => {
      const osc = hmrAudioContext!.createOscillator();
      const gain = hmrAudioContext!.createGain();
      osc.connect(gain);
      gain.connect(hmrAudioContext!.destination);
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.2, now + i * 0.1);
      gain.gain.exponentialRampToValueAtTime(0.01, now + i * 0.1 + 0.12);
      osc.start(now + i * 0.1);
      osc.stop(now + i * 0.1 + 0.12);
    });
    console.log('[HMR] 提示音已播放');
  } catch (e) {
    console.error('[HMR] 音频播放失败', e);
  }
};

// 监听 Vite HMR 事件
if (import.meta.hot) {
  import.meta.hot.on('vite:afterUpdate', () => {
    console.log('[HMR] 代码更新完成');
    playHmrSound();
  });
}

// 登录页直接加载
import Login from "./pages/Login";
import PetPlatform from "@/pages/PetPlatform";
import NbaFinals from "@/pages/NbaFinals";
import NbaOddsAdmin from "@/pages/NbaOddsAdmin";

// 首页Dashboard改为懒加载，避免在其他页面执行不必要的查询
// const ContactsManagement = lazy(() => import("./pages/ContactsManagement")); - 已废弃

// 其他页面懒加载
// 这些页面此前为避免路由闪烁被打进入口；在弱网 iPhone 上会显著放大首次白屏概率。
// 全局 Suspense 已有完整加载态，恢复按需加载能让首页先可用。
const YabanProfile = lazy(() => import("./pages/yaban/YabanProfile"));
const YabanWallet = lazy(() => import("./pages/yaban/YabanWallet"));
const WalletTransactions = lazy(() => import("./pages/WalletTransactions"));
const WalletCnyTransactions = lazy(() => import("./pages/WalletCnyTransactions"));
const MultiAssetWalletTransactions = lazy(() => import("./pages/MultiAssetWalletTransactions"));
const CryptoWalletTransactions = lazy(() => import("./pages/CryptoWalletTransactions"));
const YabanSettings = lazy(() => import("./pages/yaban/YabanSettings"));
const YabanDataManage = lazy(() => import("./pages/yaban/YabanDataManage"));
const YabanBindEmail = lazy(() => import("./pages/yaban/YabanBindEmail"));
const YabanRoles = lazy(() => import("./pages/yaban/YabanRoles"));
const YabanChargeProducts = lazy(() => import("./pages/yaban/YabanChargeProducts"));
const YabanChargeAdd = lazy(() => import("./pages/yaban/YabanChargeAdd"));
const YabanVerifyRecords = lazy(() => import("./pages/yaban/YabanVerifyRecords"));
const YabanHome = lazy(() => import("./pages/yaban/YabanHome"));
const YabanPatientCreate = lazy(() => import("./pages/yaban/YabanPatientCreate"));
const YabanPatientList = lazy(() => import("./pages/yaban/YabanPatientList"));
const YabanPatientDetail = lazy(() => import("./pages/yaban/YabanPatientDetail"));
const YabanMessages = lazy(() => import("./pages/yaban/YabanMessages"));
const YabanShop = lazy(() => import("./pages/yaban/YabanShop"));
const YabanShopAdmin = lazy(() => import("./pages/yaban/YabanShopAdmin"));
const Admin = lazy(() => import("./pages/Admin"));
const ContactsList = lazy(() => import("./pages/ContactsList"));
const RegionMap = lazy(() => import("./pages/RegionMap"));
const TagSearch = lazy(() => import("./pages/TagSearch"));
const DataComparison = lazy(() => import("./pages/DataComparison"));
const ContactDetail = lazy(() => import("./pages/ContactDetail"));
const AddContact = lazy(() => import("./pages/AddContact"));
const ExportContacts = lazy(() => import("./pages/ExportContacts"));
const ReferralChainVisualization = lazy(() => import("./pages/ReferralChainVisualization"));
const ReferralList = lazy(() => import("./pages/ReferralList"));
const TagsManagement = lazy(() => import("./pages/TagsManagement"));
const TagAnalytics = lazy(() => import("./pages/TagAnalytics"));
const SharingSettings = lazy(() => import("./pages/parent/contacts/SharingSettings"));
const ThemeSettings = lazy(() => import("./pages/parent/ThemeSettings"));
const Profile = lazy(() => import("./pages/Profile"));
const ProfileEdit = lazy(() => import("./pages/ProfileEdit"));
const ManusChat = lazy(() => import("./pages/ManusChat"));
const PointsDetail = lazy(() => import("./pages/PointsDetail"));
const InviteCode = lazy(() => import("./pages/InviteCode"));
const InvitedFriendsList = lazy(() => import("./pages/InvitedFriendsList"));
const Academy = lazy(() => import("./pages/Academy"));
const AIManagement = lazy(() => import("./pages/AIManagement"));
const InvoiceManagement = lazy(() => import("./pages/InvoiceManagement"));
const Moments = lazy(() => import("./pages/Moments"));
const AIChat = lazy(() => import("./pages/AIChat"));
const Ledger = lazy(() => import("./pages/Ledger"));
const LedgerCampaigns = lazy(() => import("./pages/LedgerCampaigns"));
const LedgerMenu = lazy(() => import("./pages/LedgerMenu"));
const LedgerAddress = lazy(() => import("./pages/LedgerAddress"));
const LedgerGallery = lazy(() => import("./pages/LedgerGallery"));
const LedgerOverview = lazy(() => import("./pages/LedgerOverview"));
const LedgerDetail = lazy(() => import("./pages/LedgerDetail"));
const AddTransaction = lazy(() => import("./pages/AddTransaction"));
const LedgerInventory = lazy(() => import("./pages/LedgerInventory"));
const LedgerCategories = lazy(() => import("./pages/LedgerCategories"));
const LedgerFeatures = lazy(() => import("./pages/LedgerFeatures"));
const LedgerGuide = lazy(() => import("./pages/LedgerGuide"));
const DeletedRecords = lazy(() => import("./pages/DeletedRecords"));
const PendingOverview = lazy(() => import("./pages/PendingOverview"));
const CreateLedgerType = lazy(() => import("./pages/CreateLedgerType"));
const CreateLedger = lazy(() => import("./pages/CreateLedger"));
const LedgerSettings = lazy(() => import("./pages/LedgerSettings"));
const LedgerMembersManage = lazy(() => import("./pages/LedgerMembersManage"));
const ForcedLiquidationSettings = lazy(() => import("./pages/ForcedLiquidationSettings"));
const EmailTemplateManage = lazy(() => import("./pages/EmailTemplateManage"));
const ShortcutButtonsManage = lazy(() => import("./pages/ShortcutButtonsManage"));
const PptGuide = lazy(() => import("./pages/PptGuide"));
const PptPromptLibrary = lazy(() => import("./pages/PptPromptLibrary"));
const AgDataSources = lazy(() => import("./pages/AgDataSources"));
const AfRechargeManage = lazy(() => import("./pages/AfRechargeManage"));
const AfInviteTreePage = lazy(() => import("./pages/AfInviteTreePage"));
const AfRatioEditPage = lazy(() => import("./pages/AfRatioEditPage"));
const AfWaveTreePage = lazy(() => import("./pages/AfWaveTreePage"));
const AfMarketPermissionPage = lazy(() => import("./pages/AfMarketPermissionPage"));
const AfPredictionStats = lazy(() => import("./pages/AfPredictionStats"));
const AfWithdrawPage = lazy(() => import("./pages/AfWithdrawPage"));
const AfWithdrawManage = lazy(() => import("./pages/AfWithdrawManage"));
const AfOrderManage = lazy(() => import("./pages/AfOrderManage"));
const AJCompanyManager = lazy(() => import("./pages/AJCompanyManager"));
const AJOwnerCompanies = lazy(() => import("./pages/AJOwnerCompanies"));
const AJMarketTeam = lazy(() => import("./pages/AJMarketTeam"));
const AJContract = lazy(() => import("./pages/AJContract"));

const AfFeeDetail = lazy(() => import("./pages/AfFeeDetail"));
const AfProfitForecast = lazy(() => import("./pages/AfProfitForecast"));
const GridTradeSimulator = lazy(() => import("./pages/GridTradeSimulator"));
const GridTpSimulator = lazy(() => import("./pages/GridTpSimulator"));
const AfPayoutManage = lazy(() => import("./pages/AfPayoutManage"));
const Af525SwitchPage = lazy(() => import("./pages/Af525SwitchPage"));
const WaveRatioManage = lazy(() => import("./pages/WaveRatioManage"));
const InterestManagePage = lazy(() => import("./pages/InterestManagePage"));
const BeDataPage = lazy(() => import("./pages/BeDataPage"));
const WorkLogPage = lazy(() => import("./pages/WorkLogPage"));
const OtherCoinsPage = lazy(() => import("./pages/OtherCoinsPage"));
const LedgerEquityManage = lazy(() => import("./pages/LedgerEquityManage"));
const LedgerMemberManage = lazy(() => import("./pages/LedgerMemberManage"));
const EquityWeightManage = lazy(() => import("./pages/EquityWeightManage"));
const FinanceManagement = lazy(() => import("./pages/FinanceManagement"));
const FinanceUnified = lazy(() => import("./pages/FinanceUnified"));
const LivePriceAdmin = lazy(() => import("./pages/LivePriceAdmin"));
const AhCompanyWorkspace = lazy(() => import("./pages/AhCompanyWorkspace"));
const AiCompanyWorkspace = lazy(() => import("./pages/AiCompanyWorkspace"));
const MarketEvalSettings = lazy(() => import("./pages/MarketEvalSettings"));
const QQOnlinePage = lazy(() => import("./pages/QQOnlinePage"));
const QQOnlineHistory = lazy(() => import("./pages/QQOnlineHistory"));
const QQTradeRecords = lazy(() => import("./pages/QQTradeRecords"));
const QQSettings = lazy(() => import("./pages/QQSettings"));
// 石油业务页面
const OilBusinessPage = lazy(() => import("./pages/OilBusinessPage"));
// 黄金行情页面
const GoldTrackerPage = lazy(() => import("./pages/GoldTrackerPage"));
// 美元指数 DXY 详情页
const DXYDetailPage = lazy(() => import("./pages/DXYDetailPage"));
// 石油详情页（WTI / Brent）
const OilDetailPage = lazy(() => import("./pages/OilDetailPage"));
// 人民币汇率详情页（在岸CNY + 离岸CNH）
const CNYDetailPage = lazy(() => import("./pages/CNYDetailPage"));
// 宏观数据页面
const MacroDataPage = lazy(() => import("./pages/MacroDataPage"));
// AI 旅行页面
const AiTravel = lazy(() => import("./pages/AiTravel"));
// 房产×AI 页面
const RealEstatePage = lazy(() => import("./pages/RealEstatePage"));
// 智能财务汇总入口页
const SmartFinancePage = lazy(() => import("./pages/SmartFinancePage"));
// 社保×AI 页面
const SocialSecurityPage = lazy(() => import("./pages/SocialSecurityPage"));
// 医疗×AI 页面
const HealthcarePage = lazy(() => import("./pages/HealthcarePage"));
// 存款×AI 页面
const BankRatePage = lazy(() => import("./pages/BankRatePage"));
// 商业×AI 页面
const CommercePage = lazy(() => import("./pages/CommercePage"));
const InsurancePage = lazy(() => import("./pages/InsurancePage"));
const TaxDataPage = lazy(() => import("./pages/TaxDataPage"));
const GoldAIPage = lazy(() => import("./pages/GoldAIPage"));
const FundingHistoryPage = lazy(() => import("./pages/FundingHistoryPage"));
const CryptoFundingHistoryPage = lazy(() => import("./pages/CryptoFundingHistoryPage"));
const OilPricesPage = lazy(() => import("./pages/OilPricesPage"));
const OilTradesPage = lazy(() => import("./pages/OilTradesPage"));
const LedgerAAInitialBalance = lazy(() => import("./pages/LedgerAAInitialBalance"));
const Ledger37DataManagement = lazy(() => import("./pages/Ledger37DataManagement"));
const DepositManage = lazy(() => import("./pages/DepositManage"));
const LedgerAADividendManage = lazy(() => import("./pages/LedgerAADividendManage"));
const LedgerAIDatabase = lazy(() => import("./pages/LedgerAIDatabase"));
const StockTrackerHome = lazy(() => import("./pages/LedgerAIDatabase").then(m => ({ default: m.StockTrackerHome })));
const RetailInvestor = lazy(() => import("./pages/RetailInvestor"));
const StockLifecycle = lazy(() => import("./pages/StockLifecycle"));
const StockTrackerLifecycle = lazy(() => import("./pages/StockLifecycle").then(m => ({ default: m.StockTrackerLifecycle })));
const StockComparison = lazy(() => import("./pages/StockComparison"));
const StockTrackerComparison = lazy(() => import("./pages/StockComparison").then(m => ({ default: m.StockTrackerComparison })));
const StockMAMonitor = lazy(() => import("./pages/StockMAMonitor"));
const StockTrackerMonitor = lazy(() => import("./pages/StockMAMonitor").then(m => ({ default: m.StockTrackerMonitor })));
const HKStockTracker = lazy(() => import("./pages/HKStockTracker"));
const USStockTracker = lazy(() => import("./pages/USStockTracker"));
const USStockLifecycle = lazy(() => import("./pages/USStockLifecycle"));
const USStockDetail = lazy(() => import("./pages/USStockDetail"));
const StockDetail = lazy(() => import("./pages/StockDetail"));
const AdminTransactionList = lazy(() => import("./pages/AdminTransactionList"));
const LedgerImport = lazy(() => import("./pages/LedgerImport"));
const EditLedgerName = lazy(() => import("./pages/EditLedgerName"));
const EditNickname = lazy(() => import("./pages/EditNickname"));
const LedgerInvite = lazy(() => import("./pages/LedgerInvite"));
const AfLedgerInvite = lazy(() => import("./pages/AfLedgerInvite"));
const JoinLedger = lazy(() => import("./pages/JoinLedger"));
const TransactionDetail = lazy(() => import("./pages/TransactionDetail"));
const RecordLogs = lazy(() => import("./pages/RecordLogs"));
const LedgerFilter = lazy(() => import("./pages/LedgerFilter"));
const LedgerPermissions = lazy(() => import("./pages/LedgerPermissions"));
const LedgerApprovalSettings = lazy(() => import("./pages/LedgerApprovalSettings"));
const LedgerPendingApprovals = lazy(() => import("./pages/LedgerPendingApprovals"));
const LedgerAIEmployees = lazy(() => import("./pages/LedgerAIEmployees"));
const LedgerAdminManagement = lazy(() => import("./pages/LedgerAdminManagement"));
const LedgerReport = lazy(() => import("./pages/LedgerReport"));
const LedgerCalendar = lazy(() => import("./pages/LedgerCalendar"));
const LedgerImages = lazy(() => import("./pages/LedgerImages"));
const DietAdd = lazy(() => import("./pages/DietAdd"));
const DietConfig = lazy(() => import("./pages/DietConfig"));
const DietMeal = lazy(() => import("./pages/DietMeal"));
const DietMembers = lazy(() => import("./pages/DietMembers"));
const DietCheckIn = lazy(() => import("./pages/DietCheckIn"));
const DietPlanNew = lazy(() => import("./pages/DietPlanNew"));
const DietPlanDetail = lazy(() => import("./pages/DietPlanDetail"));
const DietPkSettings = lazy(() => import("./pages/DietPkSettings"));
const DietAchievements = lazy(() => import("./pages/DietAchievements"));
const MemberInfoSettings = lazy(() => import("./pages/MemberInfoSettings"));

const BannerConfig = lazy(() => import("./pages/admin/BannerConfig"));
const PointsManagement = lazy(() => import("./pages/admin/PointsManagement"));
const PointRulesManagement = lazy(() => import("./pages/PointRulesManagement"));
const MyEquity = lazy(() => import("./pages/MyEquity"));
const MyEquityRedWhite = lazy(() => import("./pages/MyEquity_RedWhite"));
const EquityHistoryArchive = lazy(() => import("./pages/EquityHistoryArchive"));
const EquityHistoryPage = lazy(() => import("./pages/EquityHistoryPage"));
const WeeklyReportDetail = lazy(() => import("./pages/WeeklyReportDetail"));
const EquityManagement = lazy(() => import("./pages/admin/EquityManagement"));
const ValuationManagement = lazy(() => import("./pages/admin/ValuationManagement"));
const RechargeMonitor = lazy(() => import("./pages/admin/RechargeMonitor"));
const WalletAddressManager = lazy(() => import("./pages/admin/WalletAddressManager"));
const RechargeManualConfirm = lazy(() => import("./pages/admin/RechargeManualConfirm"));
const RechargeUnmatched = lazy(() => import("./pages/admin/RechargeUnmatched"));
const RechargeOrders = lazy(() => import("./pages/admin/RechargeOrders"));
const SuperViewUserList = lazy(() => import("./pages/admin/SuperViewUserList"));
const SuperViewContacts = lazy(() => import("./pages/admin/SuperViewContacts"));
const AssetReport = lazy(() => import("./pages/AssetReport"));
const ArticleDetail = lazy(() => import("./pages/ArticleDetail"));
const PromotionRules = lazy(() => import("./pages/PromotionRules"));
const BusinessPlan = lazy(() => import("./pages/BusinessPlan"));
const CapitalMultiplierTable = lazy(() => import("./pages/CapitalMultiplierTable"));
const PosterFavorites = lazy(() => import("./pages/PosterFavorites"));
const WorkGroupList = lazy(() => import("./pages/WorkGroupList"));
const WorkGroupDetail = lazy(() => import("./pages/WorkGroupDetail"));
const WorkGroupMembers = lazy(() => import("./pages/WorkGroupMembers"));
const WorkGroupMemberDetail = lazy(() => import("./pages/WorkGroupMemberDetail"));
const WorkGroupActivityDetail = lazy(() => import("./pages/WorkGroupActivityDetail"));
const AddWorkGroupActivity = lazy(() => import("./pages/AddWorkGroupActivity"));
const NodeGrowthGuide = lazy(() => import("./pages/NodeGrowthGuide"));
const PartnershipDashboardManage = lazy(() => import("./pages/PartnershipDashboardManage"));
const NotFound = lazy(() => import("@/pages/NotFound"));
const PrivacyPolicy = lazy(() => import("./pages/PrivacyPolicy"));
const MibanArchitectureD40RightsPage = lazy(() => import("./pages/miban/MibanArchitectureD40RightsPanel").then(m => ({ default: m.MibanArchitectureD40RightsPage })));
const UserAgreement = lazy(() => import("./pages/UserAgreement"));
const ProductStore = lazy(() => import("./pages/ProductStore"));
const ProductDetail = lazy(() => import("./pages/ProductDetail"));
const MerchantProductDetail = lazy(() => import("./pages/MerchantProductDetail"));
const MyRedeemOrders = lazy(() => import("./pages/MyRedeemOrders"));
const AdminRedeemOrders = lazy(() => import("./pages/admin/AdminRedeemOrders"));
const ProductPublish = lazy(() => import("./pages/admin/ProductPublish"));
const PaymentResult = lazy(() => import("./pages/PaymentResult"));
// AE 共享抽奖
const LotteryCreate = lazy(() => import("./pages/LotteryCreate"));
// AF 加密货币竞猜
const CryptoPrediction = lazy(() => import("./pages/CryptoPrediction"));
// ETH 时间认领（52号账本）
const EthClaim = lazy(() => import("./pages/EthClaim"));
// ETH 持仓计算
const PositionCalc = lazy(() => import("./pages/PositionCalc"));
const OrderFlowPage = lazy(() => import("./pages/OrderFlowPage"));
const OptionAnalysisPage = lazy(() => import("./pages/OptionAnalysisPage"));
const AfOptionSellSettings = lazy(() => import("./pages/AfOptionSellSettings"));
const PositionLevelEdit = lazy(() => import("./pages/PositionLevelEdit"));
// 谷间优筹
const GujianPage = lazy(() => import("./pages/GujianPage"));
// 谷底增筹产品演示
const GutdiProductDemo = lazy(() => import("./pages/GutdiProductDemo"));
// GTO 德州扑克
const GtoPoker = lazy(() => import("./pages/GtoPoker"));
// 52号账本 T+0 速记账本
const T0Journal = lazy(() => import("./pages/T0Journal"));
const LotteryEdit = lazy(() => import("./pages/LotteryEdit"));
const LotteryActivity = lazy(() => import("./pages/LotteryActivity"));
const LotteryList = lazy(() => import("./pages/LotteryList"));
const LotteryDrawScreen = lazy(() => import("./pages/LotteryDraw").then(m => ({ default: m.LotteryDrawScreen })));
const LotteryResults = lazy(() => import("./pages/LotteryDraw").then(m => ({ default: m.LotteryResults })));
// 脉动工具
const Tools = lazy(() => import("./pages/Tools"));
const ContractTool = lazy(() => import("./pages/ContractTool"));
const ExchangeRate = lazy(() => import("./pages/ExchangeRate"));
// 奢贝美容院
const BeautyHome = lazy(() => import("./pages/beauty/BeautyHome"));
const BeautyServices = lazy(() => import("./pages/beauty/BeautyServices"));
const BeautyBooking = lazy(() => import("./pages/beauty/BeautyBooking"));
const BeautyAppointments = lazy(() => import("./pages/beauty/BeautyAppointments"));
const BeautyShop = lazy(() => import("./pages/beauty/BeautyShop"));
const BeautyCart = lazy(() => import("./pages/beauty/BeautyCart"));
const BeautyProductDetail = lazy(() => import("./pages/beauty/BeautyProductDetail"));
const BeautyProductShare = lazy(() => import("./pages/beauty/BeautyProductShare"));
const BeautyHealth = lazy(() => import("./pages/beauty/BeautyHealth"));
const BeautyAiDiet = lazy(() => import("./pages/beauty/BeautyAiDiet"));
const BeautyProfile = lazy(() => import("./pages/beauty/BeautyProfile"));
const BeautyClients = lazy(() => import("./pages/beauty/BeautyClients"));
const BeautySettings = lazy(() => import("./pages/beauty/BeautySettings"));
const BeautyShowcase = lazy(() => import("./pages/beauty/BeautyShowcase"));
const BeautyShowcaseShare = lazy(() => import("./pages/beauty/BeautyShowcaseShare"));
const BeautyMaterial = lazy(() => import("./pages/beauty/BeautyMaterial"));
const BeautyMaterialShare = lazy(() => import("./pages/beauty/BeautyMaterialShare"));
const BeautyLaundry = lazy(() => import("./pages/beauty/BeautyLaundry"));
const BeautyLaundryOrder = lazy(() => import("./pages/beauty/BeautyLaundryOrder"));
// 红酒文化商会（cx8618）
const WineHome = lazy(() => import("./pages/wine/WineHome"));
const WineNews = lazy(() => import("./pages/wine/WineNews"));
const WineBrands = lazy(() => import("./pages/wine/WineBrands"));
const WineProfile = lazy(() => import("./pages/wine/WineProfile"));
const WineAdmin = lazy(() => import("./pages/wine/WineAdmin"));
const WineSettings = lazy(() => import("./pages/wine/WineSettings"));
const WineProductFidencio = lazy(() => import("./pages/wine/products/WineProductFidencio"));
const WineProductMarthu = lazy(() => import("./pages/wine/products/WineProductMarthu"));
const WineProductRomanico = lazy(() => import("./pages/wine/products/WineProductRomanico"));
const WineProductRomanicoShare = lazy(() => import("./pages/wine/products/WineProductRomanicoShare"));
// IDEALIGHT 红颜派（STEVEN_HUANG）
const IdeaLightHome = lazy(() => import("./pages/idealight/IdeaLightHome"));
// 汉明专属产品页面
const HanmingHome = lazy(() => import("./pages/hanming/HanmingHome"));
// 润仪算力研发中心（jiang）
const JiangHome = lazy(() => import("./pages/jiang/JiangHome"));
const JiangServices = lazy(() => import("./pages/jiang/JiangServices"));
const JiangShop = lazy(() => import("./pages/jiang/JiangShop"));
const JiangAbout = lazy(() => import("./pages/jiang/JiangAbout"));
const JiangProfile = lazy(() => import("./pages/jiang/JiangProfile"));
const JiangBuildRules = lazy(() => import("./pages/jiang/JiangBuildRules"));
const JiangShare = lazy(() => import("./pages/jiang/JiangShare"));
const JiangSettings = lazy(() => import("./pages/jiang/JiangSettings"));
const JiangMerchants = lazy(() => import("./pages/jiang/JiangMerchants"));
const JiangOKXTrader = lazy(() => import("./pages/jiang/JiangOKXTrader"));
const JiangSmsManage = lazy(() => import("./pages/jiang/JiangSmsManage"));
// 米伴所有子页面必须复用同一个应用实例。过去为每个嵌套地址分别创建 inline lazy
// 组件，会在“限时 → 康宝莱系列”等站内跳转时卸载整个米伴应用，重复发起顶栏鉴权查询。
const MibanApp = lazy(() => import("./pages/miban/MibanApp"));
const WangkaApp = lazy(() => import("./pages/wangka/WangkaApp"));
const AmwayApp = lazy(() => import("./pages/amway/AmwayApp"));
const AmwayProductDetail = lazy(() => import("./pages/amway/AmwayProductDetail"));
const AmwayMe = lazy(() => import("./pages/amway/AmwayMe"));
const AmwayProfileEdit = lazy(() => import("./pages/amway/AmwayProfileEdit"));
const AmwayWallet = lazy(() => import("./pages/amway/AmwayWallet"));
const AmwayCheckout = lazy(() => import("./pages/amway/AmwayCheckout"));
const AmwayOrders = lazy(() => import("./pages/amway/AmwayOrders"));
const AmwayFavorites = lazy(() => import("./pages/amway/AmwayFavorites"));
const AmwayAddress = lazy(() => import("./pages/amway/AmwayAddress"));
// AB 共享意见本 - 游客扫码页面
const FeedbackPage = lazy(() => import("./pages/FeedbackPage"));
// AB 意见本 - 管理者查看页面
const OpinionBookDetail = lazy(() => import("./pages/OpinionBookDetail"));
// AB 意见本 - 二维码管理
const QrCodeManager = lazy(() => import("./pages/QrCodeManager"));
// AB 意见本 - 多角色演示页（无需登录）
const DemoOpinionBook = lazy(() => import("./pages/DemoOpinionBook"));
// AB 意见本 - 正式模板页（无演示按钮，无需登录）
const ABOpinionBook = lazy(() => import("./pages/ABOpinionBook"));
// 私人定制展示页
const CustomShowcase = lazy(() => import("./pages/CustomShowcase"));
const CustomShowcaseShare = lazy(() => import("./pages/CustomShowcase").then(m => ({ default: m.CustomShowcaseShare })));

// 加载中组件
function LoadingFallback() {
  // 牙伴(yaban)及钱包链路使用蓝白底加载态,避免进入/返回/刷新时白屏闪烁
  const path = typeof window !== "undefined" ? window.location.pathname : "";
  const search = typeof window !== "undefined" ? window.location.search : "";
  const isYabanArea = path.startsWith("/yaban") || path === "/wallet" || path.startsWith("/wallet/") || search.includes("from=yaban");
  if (isYabanArea) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: "#F2F6FA" }}>
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="w-9 h-9 animate-spin" style={{ color: "#1E88D6" }} />
          <p className="text-sm" style={{ color: "#1E88D6" }}>加载中...</p>
        </div>
      </div>
    );
  }
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="flex flex-col items-center gap-4">
        <Loader2 className="w-10 h-10 text-primary animate-spin" />
        <p className="text-muted-foreground text-sm">加载中...</p>
      </div>
    </div>
  );
}

// 仅补拉当前账本正在展示的查询；行情仍由各页面原有推送/定时器实时更新。
// 避免两秒全量失效不断取消弱网重读，也不失效另一个账本的历史缓存。
const ACTIVE_LEDGER_PAGE_REFRESH_INTERVAL_MS = 15_000;

function ActiveLedgerPagePolling() {
  const [location] = useLocation();
  const trpcUtils = trpc.useUtils();
  const pathname = location.split("?")[0];
  const ledgerRoute = pathname.match(/^\/ledger\/(37|52)(?:\/|$)/);
  const activeLedgerId = ledgerRoute ? Number(ledgerRoute[1]) : null;
  // 分红管理属于人工核对、回填操作页，不展示实时行情；若也按两秒轮询会不断重拉
  // 全部成员和分红汇总，移动网络下反而可能让首屏长期停在加载状态。
  const isDividendManagementPage = /^\/ledger\/(?:37|52)\/aa-dividend-manage$/.test(pathname);
  // 融资复息管理页会读取完整订单、参与者、付款与担保台账；其自身已按15秒定向刷新，
  // 不应再被这里的两秒全量 invalidate 打断首屏或编辑器内的并行读取。
  const isFunderManagementPage = /^\/ledger\/(?:37|52)\/(?:finance-unified|funder-management)$/.test(pathname);
  const isRealtimeLedgerPage = activeLedgerId !== null
    && !isDividendManagementPage
    && !isFunderManagementPage
    && !isAdminRechargeManagementPage(pathname);

  useEffect(() => {
    if (!isRealtimeLedgerPage || typeof document === "undefined") return;

    const refreshActiveLedgerPage = () => {
      if (document.visibilityState !== "visible") return;
      // 分配计划自行续期签名；日历登记只在打开/提交时读取，避免干扰未提交编辑。
      // 先跳过在途读取，再用 cancelRefetch:false 防止匹配与发起之间的竞态取消。
      void trpcUtils.ledger.invalidate(undefined, {
        type: "active",
        refetchType: "active",
        predicate: (query) => {
          const path = query.queryKey[0];
          if (!Array.isArray(path) || path[0] !== "ledger") return false;
          const procedure = path.join(".");
          if (procedure === "ledger.t0PreviewSharedIncomeAllocation"
            || procedure === "ledger.getCalendarEntry"
            || procedure === "ledger.getCalendarNumber") return false;
          const key = query.queryKey[1] as { input?: { ledgerId?: unknown; id?: unknown } } | undefined;
          const queryLedgerId = key?.input?.ledgerId
            ?? (procedure === "ledger.getById" ? key?.input?.id : undefined);
          return queryLedgerId === activeLedgerId && query.state.fetchStatus === "idle";
        },
      }, { cancelRefetch: false }).catch(() => undefined);
    };

    // 进入37号或52号账本页面、以及从后台回到前台时均立即补拉，轮询仅覆盖前台页面。
    refreshActiveLedgerPage();
    const timer = window.setInterval(refreshActiveLedgerPage, ACTIVE_LEDGER_PAGE_REFRESH_INTERVAL_MS);
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") refreshActiveLedgerPage();
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [isRealtimeLedgerPage, activeLedgerId, trpcUtils]);

  return null;
}

function Router() {
  const { isLoading, data: currentUser } = trpc.auth.me.useQuery();
  const [pathname] = useLocation();
  const isMibanEntry = pathname === "/p/proj_hzxm2t" || pathname.startsWith("/p/proj_hzxm2t/");
  // 规则003：全局记录页面访问轨迹，供返回按钮精确「从哪来回哪去」
  useNavSourceTracker();

  // 认证状态加载中时直接显示Loading，避免Switch提前命中NotFound导致刷新页面闪现404
  // 米伴有独立本人身份守卫和失败重试；父级不能在无缓存重试时反复卸载它。
  if (isLoading && !isMibanEntry) {
    return <LoadingFallback />;
  }

  return (
    <>
      <ActiveLedgerPagePolling />
      <InformationCollectionTracker user={currentUser} />
      <Suspense fallback={<LoadingFallback />}>
        <Ledger37ManagementRouteGate>
        <Switch>
        {/* 首页 - / 路由永远是人脉页面 */}
        <Route path="/" component={lazy(() => import("./pages/HomeEntry"))} />
        {/* 脉动Dashboard */}        <Route path="/login" component={Login} />
        <Route path="/privacy-policy" component={PrivacyPolicy} />
        <Route path="/miban/privacy-rights" component={MibanArchitectureD40RightsPage} />
        <Route path="/user-agreement" component={UserAgreement} />
        
        {/* 后台管理 */}
        <Route path="/admin/information-collection" component={lazy(() => import("./pages/admin/InformationCollection"))} />
        <Route path="/admin" component={Admin} />
        <Route path="/admin/banner" component={BannerConfig} />
        <Route path="/admin/points" component={PointsManagement} />
        <Route path="/admin/point-rules" component={PointRulesManagement} />
        <Route path="/admin/equity" component={EquityManagement} />
        <Route path="/admin/valuation-management" component={ValuationManagement} />
        <Route path="/admin/recharge-monitor" component={RechargeMonitor} />
        <Route path="/admin/wallet-addresses" component={WalletAddressManager} />
        <Route path="/admin/recharge/manual-confirm" component={RechargeManualConfirm} />
        <Route path="/admin/recharge/unmatched" component={RechargeUnmatched} />
        <Route path="/admin/recharge/orders" component={RechargeOrders} />
        <Route path="/admin/cny-manage" component={lazy(() => import("./pages/admin/AdminCnyManage"))} />
        <Route path="/admin/wallet-adjust" component={lazy(() => import("./pages/admin/WalletAdjustPage"))} />
        <Route path="/admin/ai-wallet" component={lazy(() => import("./pages/admin/AiWalletManager"))} />
        <Route path="/admin/migration" component={lazy(() => import("./pages/AdminMigration"))} />
        <Route path="/admin/super-view" component={SuperViewUserList} />
        <Route path="/admin/super-view/contacts" component={SuperViewContacts} />

        {/* 信用卡与保单贷款管理 */}
        <Route path="/credit-cards" component={lazy(() => import('./pages/CreditCardManagement'))} />
        <Route path="/policy-loans"><Redirect to="/credit-cards" /></Route>

        {/* 商品商店 */}
        <Route path="/products" component={ProductStore} />
        <Route path="/products/favorites" component={lazy(() => import("./pages/ProductFavorites"))} />
        <Route path="/products/:id" component={ProductDetail} />
        <Route path="/merchant-product/:id" component={MerchantProductDetail} />
        <Route path="/my-redeem-orders" component={MyRedeemOrders} />
        <Route path="/admin/redeem-orders" component={AdminRedeemOrders} />
        <Route path="/admin/product/new" component={ProductPublish} />
        <Route path="/admin/product/:id/edit" component={ProductPublish} />
        <Route path="/admin/ai-monitor"><Redirect to="/parent/ai-management" /></Route>
        <Route path="/admin/wecom" component={lazy(() => import("./pages/admin/WecomAdmin"))} />
        <Route path="/admin/projects" component={lazy(() => import("./pages/admin/ProjectConsole"))} />
        <Route path="/admin/rules" component={lazy(() => import("./pages/admin/RulesList"))} />
        <Route path="/admin/rules/:id" component={lazy(() => import("./pages/admin/RuleDetail"))} />
        {/* 米伴独立应用：必须在 /p/:slug 通配路由之前注册，否则会被 ProjectLanding 拦截 */}
        {/* 所有路径均复用模块级 MibanApp，不在 Router 渲染时重新创建 lazy 组件类型。 */}
        <Route path="/p/proj_hzxm2t/pear/tiangui" component={MibanApp} />
        <Route path="/p/proj_hzxm2t/limited/official/:productKey" component={MibanApp} />
        <Route path="/p/proj_hzxm2t/limited/midaniang/:selectionKey" component={MibanApp} />
        <Route path="/p/proj_hzxm2t/limited/:productKey/buy" component={MibanApp} />
        <Route path="/p/proj_hzxm2t/limited/:slug/feature" component={MibanApp} />
        <Route path="/p/proj_hzxm2t/limited/herbalife-red-ginseng" component={MibanApp} />
        <Route path="/p/proj_hzxm2t/limited/herbalife" component={MibanApp} />
        <Route path="/p/proj_hzxm2t/limited/fruits" component={MibanApp} />
        <Route path="/p/proj_hzxm2t/limited/midaniang" component={MibanApp} />
        <Route path="/p/proj_hzxm2t/limited/nutrition/:nutrientKey" component={MibanApp} />
        <Route path="/p/proj_hzxm2t/limited/nutrition" component={MibanApp} />
        <Route path="/p/proj_hzxm2t/limited/:productKey" component={MibanApp} />
        <Route path="/p/proj_hzxm2t/pear/:id" component={MibanApp} />
        <Route path="/p/proj_hzxm2t/admin/logistics" component={MibanApp} />
        <Route path="/p/proj_hzxm2t/admin/panel" component={MibanApp} />
        <Route path="/p/proj_hzxm2t/admin/benefits" component={MibanApp} />
        <Route path="/p/proj_hzxm2t/admin/classification-preview" component={MibanApp} />
        <Route path="/p/proj_hzxm2t/:rest*" component={MibanApp} />
        <Route path="/p/proj_hzxm2t" component={MibanApp} />
        {/* 紫金商业联盟：项目级商城，后台入口由项目角色控制 */}
        <Route path="/p/proj_stn4q7/:rest*" component={lazy(() => import("./pages/ziding/ZidingApp"))} />
        <Route path="/p/proj_stn4q7" component={lazy(() => import("./pages/ziding/ZidingApp"))} />
        {/* 旺咔宠物食品商城：与米伴共享商品目录和库存，后台入口由旺咔会员角色控制 */}
        <Route path="/p/proj_cg22u3/product/:key" component={WangkaApp} />
        <Route path="/p/proj_cg22u3/orders/:id" component={WangkaApp} />
        <Route path="/p/proj_cg22u3/pets/new" component={WangkaApp} />
        <Route path="/p/proj_cg22u3/pets/:id/profile" component={WangkaApp} />
        <Route path="/p/proj_cg22u3/pets/:id/edit" component={WangkaApp} />
        <Route path="/p/proj_cg22u3/pets/:id" component={WangkaApp} />
        <Route path="/p/proj_cg22u3/cart" component={WangkaApp} />
        <Route path="/p/proj_cg22u3/checkout" component={WangkaApp} />
        <Route path="/p/proj_cg22u3/orders" component={WangkaApp} />
        <Route path="/p/proj_cg22u3/pets" component={WangkaApp} />
        <Route path="/p/proj_cg22u3/addresses" component={WangkaApp} />
        <Route path="/p/proj_cg22u3/me" component={WangkaApp} />
        <Route path="/p/proj_cg22u3/wallet" component={WangkaApp} />
        <Route path="/p/proj_cg22u3/admin/barcodes/:key" component={WangkaApp} />
        <Route path="/p/proj_cg22u3/admin/barcodes" component={WangkaApp} />
        <Route path="/p/proj_cg22u3/admin" component={WangkaApp} />
        {/* wouter 3 的 :rest* 仅匹配一级路径，使用 * 才能覆盖 /ledger/new 等多级页面 */}
        <Route path="/p/proj_cg22u3/*" component={WangkaApp} />
        <Route path="/p/proj_cg22u3" component={WangkaApp} />
        {/* 链上安利：独立门面，后续接米伴商品、库存与 D03 支付 */}
        <Route path="/p/proj_6nbd4c/product/:skuCode" component={AmwayProductDetail} />
        <Route path="/p/proj_6nbd4c/me/edit" component={AmwayProfileEdit} />
        <Route path="/p/proj_6nbd4c/me" component={AmwayMe} />
        <Route path="/p/proj_6nbd4c/wallet" component={AmwayWallet} />
        <Route path="/p/proj_6nbd4c/wallet/receive" component={lazy(() => import("./pages/WalletReceive"))} />
        <Route path="/p/proj_6nbd4c/wallet/transactions" component={WalletTransactions} />
        <Route path="/p/proj_6nbd4c/wallet/cny-transactions" component={WalletCnyTransactions} />
        <Route path="/p/proj_6nbd4c/wallet/crypto-transactions" component={CryptoWalletTransactions} />
        <Route path="/p/proj_6nbd4c/wallet/asset-transactions" component={MultiAssetWalletTransactions} />
        <Route path="/p/proj_6nbd4c/checkout" component={AmwayCheckout} />
        <Route path="/p/proj_6nbd4c/orders" component={AmwayOrders} />
        <Route path="/p/proj_6nbd4c/favorites" component={AmwayFavorites} />
        <Route path="/p/proj_6nbd4c/address" component={AmwayAddress} />
        <Route path="/p/proj_6nbd4c/*" component={AmwayApp} />
        <Route path="/p/proj_6nbd4c" component={AmwayApp} />
        <Route path="/p/:slug" component={lazy(() => import("./pages/admin/ProjectLanding"))} />
        <Route path="/payment/result" component={PaymentResult} />

        {/* 卡券相关页面 */}
        <Route path="/coupons" component={lazy(() => import("./pages/MyCoupons"))} />
        <Route path="/longxia/theme" component={lazy(() => import("./pages/longxia/LongxiaThemeManager"))} />
        <Route path="/coupons/create" component={lazy(() => import("./pages/CreateCoupon"))} />
        <Route path="/coupons/:id" component={lazy(() => import("./pages/CouponDetail"))} />
        <Route path="/membership" component={lazy(() => import("./pages/MemberShip"))} />

        {/* 钱包相关页面 */}
        <Route path="/wallet/receive" component={lazy(() => import("./pages/WalletReceive"))} />
        <Route path="/wallet" component={lazy(() => import("./pages/Wallet"))} />
        <Route path="/wallet/transactions" component={WalletTransactions} />
        <Route path="/wallet/cny-transactions" component={WalletCnyTransactions} />
        <Route path="/wallet/asset-transactions" component={MultiAssetWalletTransactions} />
        <Route path="/wallet/crypto-transactions" component={CryptoWalletTransactions} />
        <Route path="/payment-accounts" component={lazy(() => import("./pages/PaymentAccounts"))} />
        <Route path="/recharge" component={lazy(() => import("./pages/Recharge"))} />
        <Route path="/recharge/history" component={lazy(() => import("./pages/RechargeHistory"))} />
        <Route path="/withdraw" component={lazy(() => import("./pages/Withdraw"))} />

        {/* 好友记相关页面 */}
        <Route path="/parent/contacts/list" component={ContactsList} />
        <Route path="/parent/contacts/map" component={RegionMap} />
        <Route path="/parent/contacts/tag-search" component={TagSearch} />
        <Route path="/parent/contacts/data-comparison" component={DataComparison} />
        <Route path="/parent/contacts/add" component={AddContact} />
        <Route path="/parent/contacts/export" component={ExportContacts} />
        <Route path="/parent/contacts/tags" component={TagsManagement} />
        <Route path="/parent/contacts/tag-analytics" component={TagAnalytics} />
        <Route path="/parent/contacts/interaction-stats" component={lazy(() => import("./pages/InteractionStats"))} />
        <Route path="/parent/contacts/tag-stats" component={lazy(() => import("./pages/TagStats"))} />
        <Route path="/parent/contacts/sharing" component={SharingSettings} />
        <Route path="/parent/init-categories" component={lazy(() => import("./pages/InitCategories"))} />
        <Route path="/parent/profile" component={Profile} />
        <Route path="/parent/profile/edit" component={ProfileEdit} />
        <Route path="/parent/topology" component={lazy(() => import("./pages/TopologyStats"))} />
        <Route path="/parent/topology/links" component={lazy(() => import("./pages/TopologyLinkDetail"))} />
        <Route path="/parent/theme-settings" component={ThemeSettings} />
        <Route path="/parent/academy" component={Academy} />
        <Route path="/tools" component={Tools} />
        <Route path="/tools/contract" component={ContractTool} />
        <Route path="/exchange-rate" component={ExchangeRate} />
        <Route path="/custom-showcase" component={CustomShowcase} />
        <Route path="/custom-showcase/share" component={CustomShowcaseShare} />
        <Route path="/parent/ai-management" component={AIManagement} />
        <Route path="/parent/invoice-management" component={InvoiceManagement} />
        <Route path="/parent/points" component={PointsDetail} />
        <Route path="/parent/my-equity" component={MyEquityRedWhite} />
        <Route path="/parent/my-equity-old" component={MyEquity} />
        <Route path="/parent/equity-history" component={EquityHistoryArchive} />
        <Route path="/parent/equity-history/:weekNumber" component={WeeklyReportDetail} />
        <Route path="/parent/asset-report" component={AssetReport} />
        <Route path="/article/:id" component={ArticleDetail} />
        <Route path="/parent/promotion-rules" component={PromotionRules} />
        <Route path="/parent/business-plan" component={BusinessPlan} />
        <Route path="/parent/capital-multiplier-table" component={CapitalMultiplierTable} />
        <Route path="/parent/profile/invite" component={InviteCode} />
        <Route path="/parent/poster-favorites" component={PosterFavorites} />
        <Route path="/invited-friends" component={InvitedFriendsList} />

        <Route path="/parent/contacts/:id" component={ContactDetail} />
        <Route path="/parent/contacts/:contactId/referral-chain" component={ReferralChainVisualization} />
        <Route path="/parent/contacts/:contactId/referrals/:type" component={ReferralList} />
        
        {/* 底部导航栏页面 */}
        <Route path="/moments" component={Moments} />
        <Route path="/ai" component={AIChat} />
        <Route path="/ledger" component={LedgerOverview} />
        <Route path="/ledger/list" component={Ledger} />
        <Route path="/ledger/guide" component={LedgerGuide} />
        <Route path="/ledger/campaigns" component={LedgerCampaigns} />
        <Route path="/ledger/:id/menu" component={LedgerMenu} />
        <Route path="/ledger/:id/address" component={LedgerAddress} />
        <Route path="/ledger/:id/gallery" component={LedgerGallery} />
        <Route path="/pending-overview" component={PendingOverview} />
        <Route path="/ledger/create-type" component={CreateLedgerType} />
        <Route path="/ledger/create" component={CreateLedger} />
        <Route path="/ledger/join/:token" component={JoinLedger} />
        <Route path="/ledger/:id/settings" component={LedgerSettings} />
        <Route path="/ledger/:id/members-manage">{(params) => <LedgerMembersManage ledgerId={Number(params.id)} />}</Route>
        <Route path="/ledger/:id/forced-liquidation-settings" component={ForcedLiquidationSettings} />
        <Route path="/admin/email-templates" component={EmailTemplateManage} />
        <Route path="/ledger/:id/ag-data-sources" component={AgDataSources} />
        <Route path="/ledger/:ledgerId/equity-history" component={EquityHistoryPage} />
        <Route path="/ledger/:id/equity-manage" component={LedgerEquityManage} />
        <Route path="/ledger/:id/equity-weight-manage" component={EquityWeightManage} />
        <Route path="/ledger/:id/member-manage">{(params) => <LedgerMemberManage ledgerId={Number(params.id)} />}</Route>
        <Route path="/ledger/:id/shortcut-buttons" component={ShortcutButtonsManage} />
        <Route path="/ledger/:id/af-invite-tree" component={AfInviteTreePage} />
        <Route path="/ledger/:id/af-ratio/:userId" component={AfRatioEditPage} />
        <Route path="/ledger/:id/af-wave-tree" component={AfWaveTreePage} />
        <Route path="/ledger/:id/af-market-permission" component={AfMarketPermissionPage} />
        <Route path="/ledger/:id/af-prediction-stats" component={AfPredictionStats} />
        <Route path="/ledger/:id/af-withdraw" component={AfWithdrawPage} />
        <Route path="/ledger/:id/af-withdraw-manage" component={AfWithdrawManage} />
        <Route path="/ledger/:id/af-recharge-manage" component={AfRechargeManage} />
        <Route path="/ledger/:id/af-order-manage" component={AfOrderManage} />
        <Route path="/ledger/:id/af-fee-detail" component={AfFeeDetail} />
        <Route path="/ledger/:id/af-profit-forecast" component={AfProfitForecast} />
        <Route path="/ledger/:id/grid-simulator" component={GridTradeSimulator} />
        <Route path="/ledger/:id/grid-simulator/log/:logId" component={lazy(() => import("./pages/GridSimLogDetail"))} />
        <Route path="/ledger/:id/grid-tp-simulator" component={GridTpSimulator} />
        <Route path="/ledger/:id/af-payout-manage" component={AfPayoutManage} />
        <Route path="/ledger/:id/af-525-switch" component={Af525SwitchPage} />
        <Route path="/ledger/:id/wave-ratio-manage" component={WaveRatioManage} />
        <Route path="/ledger/:id/interest-manage" component={InterestManagePage} />
        {/* 资方直达页与融资付息统一页共用同一套移动端蓝色页头；默认进入左侧资方。 */}
        <Route path="/ledger/:id/funder-management" component={FinanceUnified} />
        <Route path="/ledger/:id/finance-management" component={FinanceManagement} />
        <Route path="/ledger/:id/finance-unified" component={FinanceUnified} />
        <Route path="/ledger/:id/live-price-admin" component={LivePriceAdmin} />
        <Route path="/ledger/:id/company/:companyId" component={AhCompanyWorkspace} />
        <Route path="/ledger/:id/ai-company/:companyId" component={AiCompanyWorkspace} />
        <Route path="/ledger/:ledgerId/aj-companies" component={AJCompanyManager} />
        <Route path="/ledger/:ledgerId/aj-owner-companies" component={AJOwnerCompanies} />
        <Route path="/ledger/:ledgerId/aj-market-team" component={AJMarketTeam} />
        <Route path="/ledger/:ledgerId/aj-contract" component={AJContract} />
        <Route path="/ledger/:id/market-eval-settings" component={MarketEvalSettings} />
        <Route path="/ledger/:id/be-data" component={BeDataPage} />
        <Route path="/ledger/:id/other-coins" component={OtherCoinsPage} />
        <Route path="/work-log" component={WorkLogPage} />
        <Route path="/ledger/:id/aa-initial-balance" component={LedgerAAInitialBalance} />
        <Route path="/ledger/:id/data-management" component={Ledger37DataManagement} />
        <Route path="/ledger/:id/deposit-manage" component={DepositManage} />
        <Route path="/ledger/:id/aa-dividend-manage" component={LedgerAADividendManage} />
        <Route path="/ledger/:id/ai-database" component={LedgerAIDatabase} />
        <Route path="/ledger/:id/stock-compare" component={StockComparison} />
        <Route path="/ledger/:id/stock-monitor" component={StockMAMonitor} />
        <Route path="/stock-tracker" component={StockTrackerHome} />
        <Route path="/stock-tracker/stock-lifecycle" component={StockTrackerLifecycle} />
        <Route path="/stock-tracker/stock-compare" component={StockTrackerComparison} />
        <Route path="/stock-tracker/stock-monitor" component={StockTrackerMonitor} />
        <Route path="/hk-stock-tracker" component={HKStockTracker} />
        <Route path="/us-stock-tracker" component={USStockTracker} />
        <Route path="/us-stock-tracker/stock-lifecycle" component={USStockLifecycle} />
        <Route path="/us-stock/:tsCode" component={USStockDetail} />
        <Route path="/ledger/:id/retail-investor" component={RetailInvestor} />
        <Route path="/ledger/:id/admin-transactions" component={AdminTransactionList} />
        <Route path="/ledger/:id/import" component={LedgerImport} />
        <Route path="/ledger/:id/edit-name" component={EditLedgerName} />
        <Route path="/ledger/:id/edit-nickname" component={EditNickname} />
        <Route path="/ledger/:id/invite" component={LedgerInvite} />
        <Route path="/ledger/:id/af-invite" component={AfLedgerInvite} />
        <Route path="/ledger/:id/filter" component={LedgerFilter} />
        <Route path="/ledger/:id/permissions" component={LedgerPermissions} />
        <Route path="/ledger/:id/approval-settings" component={LedgerApprovalSettings} />
        <Route path="/ledger/:id/member-info" component={MemberInfoSettings} />
        <Route path="/ledger/:id/pending-approvals" component={LedgerPendingApprovals} />
        <Route path="/ledger/:id/ai-employees" component={LedgerAIEmployees} />
        <Route path="/ledger/:id/admin-management" component={LedgerAdminManagement} />
        <Route path="/ledger/:id/report" component={LedgerReport} />
        <Route path="/ledger/:id/calendar" component={LedgerCalendar} />
        <Route path="/ledger/:id/images" component={LedgerImages} />
        <Route path="/ledger/:id/add" component={AddTransaction} />
        <Route path="/ledger/:id/inventory" component={LedgerInventory} />
        <Route path="/ledger/:id/categories" component={LedgerCategories} />
        <Route path="/ledger/:id/features" component={LedgerFeatures} />
        <Route path="/ledger/:id/deleted-records" component={DeletedRecords} />
        <Route path="/ledger/:ledgerId/transaction/:transactionId" component={TransactionDetail} />
        <Route path="/ledger/:ledgerId/transaction/:transactionId/logs" component={RecordLogs} />
        <Route path="/ledger/:id/diet-add" component={DietAdd} />
        <Route path="/ledger/:id/diet-config" component={DietConfig} />
        <Route path="/ledger/:id/diet-meal" component={DietMeal} />
        <Route path="/ledger/:id/diet-members" component={DietMembers} />
        <Route path="/ledger/:id/diet-checkin" component={DietCheckIn} />
        <Route path="/ledger/:id/diet-plan-new" component={DietPlanNew} />
        <Route path="/ledger/:id/diet-plan/:planId" component={DietPlanDetail} />
        <Route path="/ledger/:id/diet-pk-settings" component={DietPkSettings} />
        <Route path="/ledger/:id/diet-achievements" component={DietAchievements} />
        <Route path="/ledger/:id/ppt-guide" component={PptGuide} />
        <Route path="/ledger/:id/ppt-prompt-library" component={PptPromptLibrary} />
        <Route path="/ledger/:id" component={LedgerDetail} />
        <Route path="/profile" component={Profile} />
        <Route path="/profile/edit" component={ProfileEdit} />
        <Route path="/manus" component={ManusChat} />
        
        {/* 脉动节点合作平台 */}
        <Route path="/work-groups" component={WorkGroupList} />
        <Route path="/work-group/:groupId/members" component={WorkGroupMembers} />
        <Route path="/work-group-member/:memberId/add-activity" component={AddWorkGroupActivity} />
        <Route path="/work-group-member/:memberId/activity/:activityId" component={WorkGroupActivityDetail} />
        <Route path="/work-group-member/:id" component={WorkGroupMemberDetail} />
        <Route path="/work-groups/:id" component={WorkGroupDetail} />
        <Route path="/node-growth-guide" component={NodeGrowthGuide} />
        <Route path="/partnership/dashboard-manage" component={PartnershipDashboardManage} />

        {/* 奢贝美容院 */}
        <Route path="/beauty" component={BeautyHome} />
        <Route path="/beauty/services" component={BeautyServices} />
        <Route path="/beauty/booking" component={BeautyBooking} />
        <Route path="/beauty/appointments" component={BeautyAppointments} />
        <Route path="/beauty/shop" component={BeautyShop} />
        <Route path="/beauty/favorites" component={lazy(() => import("./pages/beauty/BeautyFavorites"))} />
        <Route path="/beauty/cart" component={BeautyCart} />
        <Route path="/beauty/product/:id" component={BeautyProductDetail} />
        <Route path="/beauty/orders" component={lazy(() => import("./pages/beauty/BeautyOrders"))} />
        <Route path="/beauty/admin" component={lazy(() => import("./pages/beauty/BeautyAdmin"))} />
        <Route path="/beauty/wallet" component={lazy(() => import("./pages/beauty/BeautyWallet"))} />
        <Route path="/beauty/wallet/receive" component={lazy(() => import("./pages/WalletReceive"))} />
        <Route path="/beauty/wallet/transactions" component={WalletTransactions} />
        <Route path="/beauty/wallet/cny-transactions" component={WalletCnyTransactions} />
        <Route path="/beauty/wallet/crypto-transactions" component={CryptoWalletTransactions} />
        <Route path="/beauty/wallet/asset-transactions" component={MultiAssetWalletTransactions} />
        <Route path="/share/beauty/product/:id" component={BeautyProductShare} />
        <Route path="/beauty/health" component={BeautyHealth} />
        <Route path="/beauty/ai-diet" component={BeautyAiDiet} />
        <Route path="/beauty/profile" component={BeautyProfile} />
        <Route path="/beauty/clients" component={BeautyClients} />
        <Route path="/beauty/settings" component={BeautySettings} />
        <Route path="/beauty/showcase" component={BeautyShowcase} />
        <Route path="/beauty/showcase/share" component={BeautyShowcaseShare} />
        <Route path="/beauty/thermage" component={lazy(() => import("./pages/beauty/BeautyThermage"))} />
        <Route path="/beauty/ultrasound-cannon" component={lazy(() => import("./pages/beauty/BeautyUltrasoundCannon"))} />
        <Route path="/beauty/ultrasound-knife" component={lazy(() => import("./pages/beauty/BeautyUltrasoundKnife"))} />
        <Route path="/beauty/material" component={BeautyMaterial} />
        <Route path="/beauty/material/share" component={BeautyMaterialShare} />
        <Route path="/beauty/laundry" component={BeautyLaundry} />
        <Route path="/beauty/laundry/order" component={BeautyLaundryOrder} />

        {/* 润仪算力研发中心（jiang） */}
        <Route path="/jiang" component={JiangHome} />
        <Route path="/jiang/services" component={JiangServices} />
        <Route path="/jiang/shop" component={JiangShop} />
        <Route path="/jiang/about" component={JiangAbout} />
        <Route path="/jiang/profile" component={JiangProfile} />
        <Route path="/jiang/build-rules" component={JiangBuildRules} />
        <Route path="/jiang/settings" component={JiangSettings} />
        <Route path="/jiang/merchants" component={JiangMerchants} />
        <Route path="/jiang/okx-trader" component={JiangOKXTrader} />
        <Route path="/jiang/sms-manage" component={JiangSmsManage} />
        {/* 润仪算力研发中心 - 分享页（无需登录，参见§24） */}
        <Route path="/share/jiang" component={JiangShare} />
        {/* IDEALIGHT 红颜派（STEVEN_HUANG，无需登录） */}
        <Route path="/idealight" component={IdeaLightHome} />
        {/* 汉明专属产品页面 */}
        <Route path="/hanming" component={HanmingHome} />
        {/* 红酒文化商会（cx8618） */}
        <Route path="/wine" component={WineHome} />
        <Route path="/wine/news" component={WineNews} />
        <Route path="/wine/brands" component={WineBrands} />
        <Route path="/wine/profile" component={WineProfile} />
        <Route path="/wine/admin" component={WineAdmin} />
        <Route path="/wine/settings" component={WineSettings} />
        {/* 红酒商品详情页 */}
        <Route path="/wine/product/fidencio" component={WineProductFidencio} />
        <Route path="/wine/product/marthu" component={WineProductMarthu} />
        <Route path="/wine/product/romanico" component={WineProductRomanico} />
        <Route path="/share/wine/product/romanico" component={WineProductRomanicoShare} />
        {/* AB 共享意见本 - 游客扫码页面（新架构：ledgerId + categoryId） */}
        {/* AE 共享抽奖 */}
        <Route path="/lottery/create" component={LotteryCreate} />
        {/* AF 加密货币竞猜 */}
        <Route path="/ledger/:id/crypto-prediction" component={CryptoPrediction} />
        {/* 52号账本 ETH 时间认领 */}
        <Route path="/ledger/:id/eth-claim/:claimId" component={EthClaim} />
        <Route path="/ledger/:id/eth-claim" component={EthClaim} />
        {/* ETH 持仓计算 */}
        <Route path="/ledger/:id/position-calc" component={PositionCalc} />
        <Route path="/ledger/:id/order-flow" component={OrderFlowPage} />
        <Route path="/ledger/:id/option-analysis" component={OptionAnalysisPage} />
        <Route path="/ledger/:id/option-sell-settings" component={AfOptionSellSettings} />
        <Route path="/ledger/:id/position-calc/:price" component={PositionLevelEdit} />
        {/* 谷间优筹 */}
        <Route path="/ledger/:id/gujian" component={GujianPage} />
        {/* 谷底增筹产品演示 */}
        <Route path="/ledger/:id/product-demo" component={GutdiProductDemo} />
        {/* GTO 德州扑克 */}
        <Route path="/ledger/:id/gto" component={GtoPoker} />
        {/* 52号账本 T+0 速记账本 */}
        <Route path="/ledger/:id/t0-journal/total-profit" component={T0Journal} />
        <Route path="/ledger/:id/t0-journal" component={T0Journal} />
        {/* QQ 在线人数记录 */}
        <Route path="/ledger/:id/qq" component={QQOnlinePage} />
        <Route path="/ledger/:id/qq/history" component={QQOnlineHistory} />
        <Route path="/ledger/:id/qq/trade" component={QQTradeRecords} />
        <Route path="/ledger/:id/qq/settings" component={QQSettings} />
        {/* 石油业务 */}
        <Route path="/ledger/:id/oil" component={OilBusinessPage} />
        <Route path="/ledger/:id/gold" component={GoldTrackerPage} />
        {/* 黄金AI分析追踪 */}
        <Route path="/gold-ai" component={GoldAIPage} />
        {/* 美元指数 DXY 详情页 */}
        <Route path="/dxy" component={DXYDetailPage} />
        {/* 石油详情页（WTI / Brent） */}
        <Route path="/oil-detail" component={OilDetailPage} />
        {/* 人民币汇率详情页（在岸CNY + 离岸CNH） */}
        <Route path="/cny-detail" component={CNYDetailPage} />
        {/* 宏观数据页面 */}
        <Route path="/macro-data" component={MacroDataPage} />
        {/* 房产×AI 页面 */}
        <Route path="/real-estate" component={RealEstatePage} />
        {/* 智能财务汇总入口 */}
        <Route path="/smart-finance" component={SmartFinancePage} />
        {/* 社保×AI 页面 */}
        <Route path="/social-security" component={SocialSecurityPage} />
        {/* 医疗×AI 页面 */}
        <Route path="/healthcare" component={HealthcarePage} />
        {/* 存款×AI 页面 */}
        <Route path="/bank-rate" component={BankRatePage} />
        {/* 商业×AI 页面 */}
        <Route path="/commerce" component={CommercePage} />
        <Route path="/insurance" component={InsurancePage} />
        <Route path="/tax-data" component={TaxDataPage} />
        <Route path="/ledger/:id/oil/funding-history" component={FundingHistoryPage} />
        {/* 加密货币资金费率历史 */}
        <Route path="/ledger/:id/crypto/funding-history" component={CryptoFundingHistoryPage} />
        <Route path="/ledger/:id/oil/prices" component={OilPricesPage} />
        <Route path="/ledger/:id/oil/trades" component={OilTradesPage} />
        {/* AD 提示词库 */}
        <Route path="/ledger/:id/prompt-library" component={lazy(() => import("./pages/PromptLibraryPage"))} />
        {/* 提示词库快捷入口（不需要ledgerId） */}
        <Route path="/ppt-prompt-library" component={PptPromptLibrary} />
        <Route path="/lottery/edit/:activityId" component={LotteryEdit} />
        <Route path="/lottery/list/:ledgerId" component={LotteryList} />
        <Route path="/lottery/:activityId/draw" component={LotteryDrawScreen} />
        <Route path="/lottery/:activityId/results" component={LotteryResults} />
        <Route path="/lottery/:activityId" component={LotteryActivity} />

        <Route path="/feedback/:ledgerId/:categoryId" component={FeedbackPage} />
        <Route path="/feedback/:ledgerId" component={FeedbackPage} />
        {/* AB 意见本 - 管理者查看页面 */}
        <Route path="/opinion/:bookId" component={OpinionBookDetail} />
        {/* AB 意见本 - 多角色演示页（无需登录） */}
        <Route path="/demo/opinion/:bookId" component={DemoOpinionBook} />
        {/* AB 意见本 - 正式模板页（无演示按钮，无需登录） */}
        <Route path="/ab/opinion/:bookId/:categoryId" component={ABOpinionBook} />
        <Route path="/ab/opinion/:bookId" component={ABOpinionBook} />
        <Route path="/ledger/:id/qrcodes" component={QrCodeManager} />

        {/* 个股列表 & 详情 */}
        <Route path="/ledger/:id/stock-lifecycle" component={StockLifecycle} />
        <Route path="/stock/:tsCode" component={StockDetail} />
        {/* 宠物氢氧健康舱平台 */}
        <Route path="/pet-platform" component={PetPlatform} />
        {/* NBA 总决赛页面暂时隐藏 */}
        {/* <Route path="/nba-finals" component={NbaFinals} /> */}
        {/* <Route path="/nba-admin" component={NbaOddsAdmin} /> */}
        {/* AI 旅行 */}
        <Route path="/ai-travel" component={AiTravel} />
        {/* 牙伴齿科管理 */}
        <Route path="/yaban/intro" component={lazy(() => import("./pages/yaban/YabanIntro"))} />
        <Route path="/yaban" component={YabanHome} />
        <Route path="/yaban/features/customize" component={lazy(() => import("./pages/yaban/YabanFeaturesCustomize"))} />
        <Route path="/yaban/features" component={lazy(() => import("./pages/yaban/YabanFeatures"))} />
        <Route path="/yaban/messages" component={YabanMessages} />
        <Route path="/yaban/shop" component={YabanShop} />
        <Route path="/yaban/customer-register" component={lazy(() => import("./pages/yaban/YabanCustomerRegister"))} />
        <Route path="/yaban/shop/product/:id" component={lazy(() => import("./pages/yaban/YabanShopProduct"))} />
        <Route path="/yaban/shop/cart" component={lazy(() => import("./pages/yaban/YabanShopCart"))} />
        <Route path="/yaban/shop/checkout" component={lazy(() => import("./pages/yaban/YabanShopCheckout"))} />
        <Route path="/yaban/shop/cashier" component={lazy(() => import("./pages/yaban/YabanShopCashier"))} />
        <Route path="/yaban/shop/pay-result" component={lazy(() => import("./pages/yaban/YabanShopPayResult"))} />
        <Route path="/yaban/shop/my-orders" component={lazy(() => import("./pages/yaban/YabanShopMyOrders"))} />
        <Route path="/yaban/shop/favorites" component={lazy(() => import("./pages/yaban/YabanFavorites"))} />
        <Route path="/yaban/staff-profile" component={lazy(() => import("./pages/yaban/YabanStaffProfile"))} />
        <Route path="/yaban/staff" component={lazy(() => import("./pages/yaban/YabanStaffDashboard"))} />
        <Route path="/yaban/staff/:id" component={lazy(() => import("./pages/yaban/YabanStaffDetail"))} />
        <Route path="/yaban/my" component={lazy(() => import("./pages/yaban/YabanMyPage"))} />
        <Route path="/yaban/partner-profile" component={lazy(() => import("./pages/yaban/YabanPartnerProfile"))} />
        <Route path="/yaban/ai-valuation" component={lazy(() => import("./pages/yaban/YabanAiValuation"))} />
        <Route path="/yaban/shop/admin" component={YabanShopAdmin} />
        <Route path="/yaban/shop/admin/orders" component={lazy(() => import("./pages/yaban/YabanShopAdminOrders"))} />
        <Route path="/yaban/shop/admin/products" component={lazy(() => import("./pages/yaban/YabanShopAdminProducts"))} />
        <Route path="/yaban/shop/admin/merchant-config" component={lazy(() => import("./pages/yaban/YabanShopAdminMerchantConfig"))} />
        <Route path="/yaban/shop/admin/fulfill" component={lazy(() => import("./pages/yaban/YabanShopAdminFulfill"))} />
        <Route path="/yaban/shop/admin/coupons" component={lazy(() => import("./pages/yaban/YabanShopAdminCoupons"))} />
        <Route path="/yaban/shop/admin/dashboard" component={lazy(() => import("./pages/yaban/YabanShopAdminDashboard"))} />
        <Route path="/yaban/shop/admin/ops" component={lazy(() => import("./pages/yaban/YabanShopAdminOps"))} />
        <Route path="/yaban/shop/coupons" component={lazy(() => import("./pages/yaban/YabanShopCoupons"))} />
        <Route path="/yaban/profile" component={YabanProfile} />
        <Route path="/yaban/enterprise" component={lazy(() => import("./pages/yaban/YabanEnterprise"))} />
        <Route path="/yaban/admin" component={lazy(() => import("./pages/yaban/YabanAdmin"))} />
        <Route path="/yaban/wallet" component={YabanWallet} />
        <Route path="/yaban/profile/verify-records" component={YabanVerifyRecords} />
        <Route path="/yaban/account" component={YabanSettings} />
        <Route path="/yaban/settings/roles" component={YabanRoles} />
        <Route path="/yaban/settings/data" component={YabanDataManage} />
        <Route path="/yaban/bind-email" component={YabanBindEmail} />
        <Route path="/yaban/settings/charge-products" component={YabanChargeProducts} />
        <Route path="/yaban/settings/charge-add" component={YabanChargeAdd} />
        <Route path="/yaban/settings/website-features" component={lazy(() => import("./pages/yaban/YabanWebsiteFeatures"))} />
        <Route path="/yaban/settings/homepage-display" component={lazy(() => import("./pages/yaban/YabanHomepageSettings"))} />
        <Route path="/yaban/settings/appt-config" component={lazy(() => import("./pages/yaban/YabanApptConfig"))} />
        <Route path="/yaban/settings/customer-source" component={lazy(() => import("./pages/yaban/YabanCustomerSource"))} />
        <Route path="/yaban/settings/patient-type" component={lazy(() => import("./pages/yaban/YabanPatientType"))} />
        <Route path="/yaban/settings/relation-type" component={lazy(() => import("./pages/yaban/YabanRelationType"))} />
        <Route path="/yaban/settings/room-dept" component={lazy(() => import("./pages/yaban/YabanRoomDeptSettings"))} />
        <Route path="/yaban/settings/chat-overview" component={lazy(() => import("./pages/yaban/YabanChatOverview"))} />
        <Route path="/yaban/settings/ai-prompts" component={lazy(() => import("./pages/yaban/YabanAIPrompts"))} />
        <Route path="/yaban/followup" component={lazy(() => import("./pages/yaban/YabanFollowUp"))} />
        <Route path="/yaban/followup/create" component={lazy(() => import("./pages/yaban/YabanFollowUpCreate"))} />
        <Route path="/yaban/followup/patient-select" component={lazy(() => import("./pages/yaban/YabanPatientSelect"))} />
        <Route path="/yaban/schedule" component={lazy(() => import("./pages/yaban/YabanSchedule"))} />
        <Route path="/yaban/schedule/detail/:id" component={lazy(() => import("./pages/yaban/YabanScheduleDetail"))} />
        <Route path="/yaban/schedule/create" component={lazy(() => import("./pages/yaban/YabanScheduleCreate"))} />
        <Route path="/yaban/clinic-shift" component={lazy(() => import("./pages/yaban/YabanClinicShift"))} />
        <Route path="/yaban/ops-report" component={lazy(() => import("./pages/yaban/OpsReport"))} />
        <Route path="/yaban/patient/create" component={YabanPatientCreate} />
        <Route path="/yaban/patients" component={YabanPatientList} />
        <Route path="/yaban/patient/:id/profile" component={lazy(() => import("./pages/yaban/YabanPatientProfile"))} />
        <Route path="/yaban/patient/:id/media" component={lazy(() => import("./pages/yaban/YabanPatientMedia"))} />
        <Route path="/yaban/charge" component={lazy(() => import("./pages/yaban/YabanTodayCharges"))} />
        <Route path="/yaban/patient/:id/charge" component={lazy(() => import("./pages/yaban/YabanPatientCharge"))} />
        <Route path="/yaban/patient/:id/edit" component={YabanPatientCreate} />
        <Route path="/yaban/patient/:id/comm" component={lazy(() => import("./pages/yaban/YabanPatientComm"))} />
        <Route path="/yaban/patient/:id/treatment/create" component={lazy(() => import("./pages/yaban/YabanTreatmentCreate"))} />
        <Route path="/yaban/patient/:id/treatment/:tid" component={lazy(() => import("./pages/yaban/YabanTreatmentCreate"))} />
        <Route path="/yaban/patient/:id/treatment" component={lazy(() => import("./pages/yaban/YabanTreatmentList"))} />
        <Route path="/yaban/wechat-chat" component={lazy(() => import("./pages/yaban/YabanWechatChat"))} />
        <Route path="/yaban/patient/:id" component={YabanPatientDetail} />
        <Route path="/yaban/followup/detail/:id" component={lazy(() => import("./pages/yaban/YabanFollowUpDetail"))} />
        {/* 库存模块 */}
        <Route path="/yaban/inventory" component={lazy(() => import("./pages/yaban/YabanInventory"))} />
        <Route path="/yaban/inventory/list" component={lazy(() => import("./pages/yaban/YabanInventoryList"))} />
        <Route path="/yaban/inventory/inbound" component={lazy(() => import("./pages/yaban/YabanInventoryInbound"))} />
        <Route path="/yaban/inventory/outbound" component={lazy(() => import("./pages/yaban/YabanInventoryOutbound"))} />
        <Route path="/yaban/inventory/material/:id" component={lazy(() => import("./pages/yaban/YabanInventoryMaterial"))} />
        <Route path="/yaban/inventory/logs" component={lazy(() => import("./pages/yaban/YabanInventoryLogs"))} />
        {/* 大龙虾项目（独立页面） */}
        <Route path="/longxia" component={lazy(() => import("./pages/longxia/LongxiaHome"))} />
        <Route path="/longxia/my" component={lazy(() => import("./pages/longxia/LongxiaMy"))} />
        <Route path="/longxia/layout-templates" component={lazy(() => import("./pages/longxia/LongxiaLayoutTemplates"))} />
        {/* 奖金制度研究平台（iframe嵌入，保持PWA沉浸式体验） */}
        <Route path="/mlm-bonus" component={lazy(() => import("./pages/MlmBonusPage"))} />
        {/* BEP-20 部署页入口（静态 DApp，独立于主应用包） */}
        <Route path="/dapp" component={lazy(() => import("./pages/DappDeployEntry"))} />
        {/* ETH 期权监控工具（iframe嵌入，保持PWA沉浸式体验） */}
        <Route path="/eth-options" component={lazy(() => import("./pages/EthOptionsPage"))} />
        {/* A 股风控工具（iframe嵌入，SSO登录） */}
        <Route path="/stock-risk-tool" component={lazy(() => import("./pages/StockRiskPage"))} />
        {/* 企伴 - 企业合作与人脉管理平台 */}
        <Route path="/qiban" component={lazy(() => import("./pages/QibanPage"))} />
        {/* 桓仁大米商品详情页 */}
        <Route path="/rice-product" component={lazy(() => import("./pages/RiceProductPage"))} />
        {/* 404 */}
        <Route path="/404" component={NotFound} />
        <Route component={NotFound} />
        </Switch>
        </Ledger37ManagementRouteGate>
      </Suspense>
    </>
  );
}

function App() {
  // 版本检测（临时强制更新机制）
  useVersionCheck();
  
  // Token持久化（确保微信环境下登录状态不丢失）
  useTokenPersistence();

  // 解锁音频上下文（移动端需要用户交互后才能播放音频）
  useEffect(() => {
    const unlockAudio = () => {
      initHmrAudio();
      console.log('[HMR] 音频已解锁，热更新时将播放提示音');
      // 解锁后移除监听器
      ['click', 'touchstart', 'touchend'].forEach(event => {
        document.removeEventListener(event, unlockAudio, true);
      });
    };
    ['click', 'touchstart', 'touchend'].forEach(event => {
      document.addEventListener(event, unlockAudio, true);
    });
    return () => {
      ['click', 'touchstart', 'touchend'].forEach(event => {
        document.removeEventListener(event, unlockAudio, true);
      });
    };
  }, []);

  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light">
        <ColorThemeProvider>
          <TooltipProvider>
            <CenterToastProvider>
            <Toaster />
            <VersionGuard />
            <Router />
            <SuperViewBanner />
            <D07SupportSessionBanner />
            </CenterToastProvider>

          </TooltipProvider>
        </ColorThemeProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
