import { useD03PaymentRecovery, D03PaymentRecoveryPanel } from "./miban-architecture-d03-recovery";
import { D33PublicReviews } from "./miban-architecture-d33-reviews";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useRoute, useSearch } from "wouter";
import {
  BookMarked,
  Check,
  ChevronLeft,
  Copy,
  Heart,
  Loader2,
  MapPin,
  Minus,
  Phone,
  Plus,
  ShieldCheck,
  User,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { useMibanProductCatalog } from "./useMibanProductCatalog";
import { getMibanProductShippingError, MibanProductBasicsInfo, MibanProductShippingConfirmation } from "./MibanProductBasicsInfo";
import { midaniangSelectionCatalog } from "../../../../shared/midaniang-selection-catalog";
import { HERBALIFE_THEME } from "../../../../shared/herbalife-theme";
import { getMibanLimitedBrandByName, getMibanLimitedChannelTheme } from "../../../../shared/miban-limited-brand-config";
import { getMibanLimitedProductCollectionSlug } from "../../../../shared/miban-limited-collections";
import { mtrpc } from "./mibanTrpc";
import { LimitedOffShelfBadge, useMibanLimitedCollections } from "./useMibanLimitedCollections";
import AddressBook from "./AddressBook";
import { getCities, getDistricts, provinces, withCurrentRegionOption } from "./regionData";
import { MibanBenefitsQuoteSummary, useMibanBenefitsQuote } from "./useMibanBenefitsQuote";
import { cnyToU, useMibanUsdtCnyRate } from "./useMibanUsdtCnyRate";
import { MibanPaymentConfirmation, MibanWalletAvailableSummary, useMibanMixedPayment } from "./MibanMixedPayment";
import { MibanCheckoutConfirmationDetails } from "./MibanCheckoutConfirmationDetails";
import { MibanArchitectureD36AddressConfirmation } from "./MibanArchitectureD36AddressConfirmation";
import { getD36ReceiverError } from "../../../../shared/miban-architecture-d36-address";
import { MibanWineInformation } from "./MibanWineInformation";
import { MibanHamInformation } from "./MibanHamInformation";
import { MibanWinePurchaseSheet, type WinePurchaseAction } from "./MibanWinePurchaseSheet";
import { MibanCheckoutPaymentAmount } from "./MibanCheckoutPaymentAmount";
import { MibanConnectedPosters } from "./MibanConnectedPosters";
import { formatMibanPaymentSummary, formatMibanUsdtAmount, type MibanPaymentDeduction } from "../../../../shared/miban-wallet-payment";
import { OrderCardImageDownload } from "@/components/OrderCardImageDownload";
import { LimitedCartButton, useLimitedProductCart } from "./LimitedProductCart";
import { useMibanAfGiftBadge } from "./useMibanAfGiftBadge";
import { MibanAfGiftCheckoutNotice } from "./MibanAfGiftCheckoutNotice";
import { MibanEthActivityBadge } from "./MibanEthActivityBadge";
import { toast } from "sonner";
import { normalizeMibanReceiverPhone, getMibanReceiverPhoneError, formatMibanCheckoutError } from "../../../../shared/miban-shipping";
import { MibanImage, getMibanPosterParts } from "./MibanImage";
import MibanInvoiceRequestForm, {
  createMibanInvoiceDraft,
  validateMibanInvoiceRequest,
  MIBAN_INVOICE_UNAVAILABLE_NOTICE,
  type MibanInvoiceDraft,
  type MibanInvoiceErrors,
} from "./MibanInvoiceRequestForm";

const ANNUAL_SUBSCRIPTION_MONTHS = 12;
const ANNUAL_PRODUCT_KEYS = new Set([
  "midaniang-classic-rice-gift",
  "midaniang-family-rice-gift",
]);
const ANNUAL_PREVIEW_NOTICE = "全年计划预览中，正式上线后开放付款";

function normalizePurchaseQuantity(value: string | number | null, maxQuantity = 10) {
  const safeMax = Number.isFinite(maxQuantity) ? Math.max(1, Math.floor(maxQuantity)) : 1;
  const text = String(value ?? "");
  if (!/^\d+$/.test(text)) return 1;
  const parsed = Number(text);
  return Number.isSafeInteger(parsed) ? Math.min(safeMax, Math.max(1, parsed)) : 1;
}

type LimitedOrderSuccess = {
  orderNo: string;
  totalCny: number;
  deductCny: number;
  deductUsdt: number;
  walletPayments: MibanPaymentDeduction[];
  quantity: number;
  unitLabel: string;
  createdAt: string;
  annual?: {
    orderId: number | string;
    monthlyQuantity: number;
    monthlyCny: number;
    subscriptionMonths: 12;
    orderCount: 12;
    orderNos: string[];
    periodTotalsCny: number[];
    scheduledShipDates: string[];
  };
};

function formatOrderReceiptTime(value: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(value));
}

function Price({
  value,
  usdtCnyRate,
  large = false,
  color = HERBALIFE_THEME.price,
}: {
  value: number;
  usdtCnyRate: number;
  large?: boolean;
  color?: string;
}) {
  const priceU = cnyToU(value, usdtCnyRate);
  return (
    <span className="inline-flex flex-col leading-none">
      <span
        className={
          large
            ? "text-[30px] font-black tracking-tight"
            : "text-[18px] font-extrabold"
        }
        style={{ color }}
      >
        {Number.isFinite(usdtCnyRate) && usdtCnyRate > 0 ? priceU.toFixed(2) : "--"}
        <span className={large ? "ml-1 text-[14px]" : "ml-0.5 text-[11px]"}>
          USDT
        </span>
      </span>
      <span
        className={
          large
            ? "mt-1 text-[11px] text-gray-400"
            : "mt-0.5 text-[10px] text-gray-400"
        }
      >
        ≈ ¥{value.toFixed(2)}
      </span>
    </span>
  );
}

export default function HerbalifeRedGinsengDetail() {
  const [location, navigate] = useLocation();
  const queryString = useSearch();
  const [, checkoutRouteParams] = useRoute(
    "/p/proj_hzxm2t/limited/:productKey/buy"
  );
  const [, routeParams] = useRoute("/p/proj_hzxm2t/limited/:productKey");
  const productKey =
    checkoutRouteParams?.productKey ??
    routeParams?.productKey ??
    "herbalife-red-ginseng";
  const midaniangSelection = midaniangSelectionCatalog.find(item => item.productKey === productKey);
  const detailPath = midaniangSelection
    ? `/p/proj_hzxm2t/limited/midaniang/${midaniangSelection.key}`
    : `/p/proj_hzxm2t/limited/${productKey}`;
  const checkoutQuery = new URLSearchParams(queryString);
  const checkoutSkuId = checkoutQuery.get("sku");
  const requestedAnnualPlan = checkoutQuery.get("plan") === "annual";
  const supportsAnnualPlan = ANNUAL_PRODUCT_KEYS.has(productKey);
  const isAnnualPlan = supportsAnnualPlan && requestedAnnualPlan;
  // 不支持的商品携带 annual 参数时明确阻止付款，绝不静默退回普通订单。
  const annualPlanUnavailable = requestedAnnualPlan && !supportsAnnualPlan;
  const checkoutPathBase = `/p/proj_hzxm2t/limited/${productKey}/buy`;
  const isCheckoutPage = location.split("?")[0] === checkoutPathBase;
  const catalog = useMibanProductCatalog();
  const currentProduct = catalog.getProduct(productKey);
  const localPreviewMode = import.meta.env.DEV;
  const annualPaymentBlocked = isAnnualPlan && localPreviewMode;
  const currentBrand = getMibanLimitedBrandByName(currentProduct?.brand ?? "");
  const currentCollectionSlug = getMibanLimitedProductCollectionSlug(currentProduct);
  const theme = currentBrand?.theme ?? (currentCollectionSlug
    ? getMibanLimitedChannelTheme(currentCollectionSlug)
    : HERBALIFE_THEME);
  const isSpainProduct = currentBrand?.slug === "spain";
  const isSpainWineProduct = isSpainProduct && currentProduct?.checkoutGroupKey === "spain-wines";
  const isSpainHamProduct = isSpainProduct && currentProduct?.checkoutGroupKey === "spain-ham";
  const isSpainHamPosterProduct = isSpainHamProduct && currentProduct?.key.startsWith("spain-ham-") === true;
  const brandPagePath = `/p/proj_hzxm2t/limited/${currentBrand?.slug ?? currentCollectionSlug ?? "herbalife"}${localPreviewMode ? "?preview=1" : ""}`;
  const isPreviewProduct = Boolean(
    currentProduct?.status === "draft" &&
      (localPreviewMode || currentProduct?.publicPreview === true)
  );
  const { isAuthenticated, loading: authLoading, user } = useAuth();
  const collectionsQuery = useMibanLimitedCollections();
  const { canPreviewInactive, viewerUserId } = collectionsQuery;
  const isCollectionActive = collectionsQuery.activeSlugs.has(currentCollectionSlug ?? "");
  const { addItem: addCartItem } = useLimitedProductCart();
  const [currentSlide, setCurrentSlide] = useState(0);
  const [selectedSkuId, setSelectedSkuId] = useState(() => checkoutSkuId ?? "");
  const afGiftBadge = useMibanAfGiftBadge();
  const hasAfGiftItem = afGiftBadge.eligible && !!currentProduct && afGiftBadge.hasProductSku(currentProduct.key, selectedSkuId || undefined);
  const [selectionInvalidated, setSelectionInvalidated] = useState(false);
  const [shippingPolicyAcknowledged, setShippingPolicyAcknowledged] = useState(false);
  const [quantity, setQuantity] = useState(() => normalizePurchaseQuantity(checkoutQuery.get("quantity")));
  const [winePurchaseAction, setWinePurchaseAction] = useState<WinePurchaseAction | null>(null);
  const [showAddressPicker, setShowAddressPicker] = useState(false);
  const [saveToBook, setSaveToBook] = useState(false);
  const [orderSuccess, setOrderSuccess] = useState<LimitedOrderSuccess | null>(
    null
  );
  const [showWalletPayment, setShowWalletPayment] = useState(false);
  const [d36AddressConfirmed, setD36AddressConfirmed] = useState(false);
  const d36ConfirmedRef = useRef(false);
  d36ConfirmedRef.current = d36AddressConfirmed;
  useEffect(() => { if (!showWalletPayment) setD36AddressConfirmed(false); }, [showWalletPayment]);
  const [receiverName, setReceiverName] = useState("");
  const [receiverPhone, setReceiverPhone] = useState("");
  const [checkoutAttempted, setCheckoutAttempted] = useState(false);
  const receiverPhoneError = getMibanReceiverPhoneError(receiverPhone);
  const [receiverProvince, setReceiverProvince] = useState("");
  const [receiverCity, setReceiverCity] = useState("");
  const [receiverDistrict, setReceiverDistrict] = useState("");
  const [receiverDetail, setReceiverDetail] = useState("");
  const [userNote, setUserNote] = useState("");
  const [invoiceDraft, setInvoiceDraft] = useState<MibanInvoiceDraft>(createMibanInvoiceDraft);
  const [invoiceErrors, setInvoiceErrors] = useState<MibanInvoiceErrors>({});
  // 发票资料按当前账号隔离；切换账号不得保留上一个用户的草稿。
  useEffect(() => {
    setInvoiceDraft(createMibanInvoiceDraft());
    setInvoiceErrors({});
  }, [user?.id]);
  const [favoritePending, setFavoritePending] = useState(false);
  const [failedPosters, setFailedPosters] = useState<Set<string>>(() => new Set());
  const startXRef = useRef(0);
  const orderReceiptRef = useRef<HTMLDivElement>(null);
  const [preparingPayment, setPreparingPayment] = useState(false);
  const paymentAttemptRef = useRef(0);
  const submissionGuardRef = useRef(false);
  const d03Recovery = useD03PaymentRecovery(user?.id, isAnnualPlan ? "annual" : "single");

  const { data: availability, isLoading: availabilityLoading, isError: availabilityError, isFetchedAfterMount: availabilityFetchedAfterMount } =
    mtrpc.limitedProduct.publicAvailability.useQuery({ viewerUserId }, {
      // 本地上架预览不访问真实库存状态，也不会触发SKU运行时初始化。
      // 已授权的draft资料页同样只读取静态目录，不请求或初始化库存。
      enabled: !isPreviewProduct && (!localPreviewMode || canPreviewInactive),
      staleTime: 0, refetchOnMount: "always", refetchOnWindowFocus: true, refetchInterval: 15_000,
    });
  const availabilityBySku = new Map<string, any>(
    (availabilityError || availabilityFetchedAfterMount === false ? [] : availability ?? []).map((item: any) => [
      `${item.productKey}:${item.skuId}`,
      item,
    ])
  );
  const activeSkus =
    currentProduct?.skus.filter(
      sku =>
        canPreviewInactive || (sku.active &&
        (isPreviewProduct || localPreviewMode || availabilityLoading ||
          availabilityBySku.get(`${currentProduct.key}:${sku.id}`)?.isOnSale ===
            true))
    ) ?? [];
  const defaultSku = activeSkus.find(sku => sku.featured && (!canPreviewInactive || availabilityBySku.get(`${currentProduct?.key}:${sku.id}`)?.isOnSale === true))
    ?? activeSkus.find(sku => availabilityBySku.get(`${currentProduct?.key}:${sku.id}`)?.isOnSale === true)
    ?? activeSkus.find(sku => sku.featured) ?? activeSkus[0];
  const activeSkuId = selectedSkuId || (selectionInvalidated ? "" : defaultSku?.id || "");
  const selectedSku = currentProduct
    ? activeSkus.find(sku => sku.id === activeSkuId) ?? defaultSku
    : undefined;
  const maxQuantity = isAnnualPlan
    ? Math.min(10, selectedSku?.maxPurchaseQty ?? 10)
    : selectedSku?.maxPurchaseQty ?? 1;
  const purchaseQuantity = normalizePurchaseQuantity(quantity, maxQuantity);
  const checkoutPath = `${checkoutPathBase}?sku=${encodeURIComponent(activeSkuId)}${requestedAnnualPlan ? `&plan=annual&quantity=${purchaseQuantity}` : isSpainProduct ? `&quantity=${purchaseQuantity}` : ""}`;
  const skuSelectionLabel =
    currentProduct?.detail.skuSelectionLabel ??
    (activeSkus.length > 1 ? "口味" : "规格");
  const accent = theme.primary;
  const productHeroImages =
    selectedSku?.heroImages && selectedSku.heroImages.length > 0
      ? selectedSku.heroImages
      : selectedSku?.image
        ? [selectedSku.image]
        : (currentProduct?.detail.heroImages ?? []);
  const hasSkuHeroCarousel = Boolean(
    selectedSku?.heroImages && selectedSku.heroImages.length > 0
  );
  const heroBackgroundImage = currentProduct?.detail.heroBackgroundImage;
  const detailImages =
    selectedSku?.detailImages ??
    currentProduct?.detail.detailImages ??
    (selectedSku?.detailImage
      ? [selectedSku.detailImage]
      : currentProduct?.detail.detailImage
        ? [currentProduct.detail.detailImage]
        : []);
  const selectedDescription = selectedSku?.description ?? currentProduct?.detail.description;
  const selectedUsage = selectedSku?.usage ?? currentProduct?.detail.usage;
  const selectedWarning = selectedSku?.warning ?? currentProduct?.detail.warning;
  const isContinuousDetailPoster =
    currentProduct?.key === "herbalife-ningyouran-sleep-5in1" ||
    currentProduct?.key === "lingchuang-amino-sugar-hyaluronate";
  const checkoutProductImage =
    selectedSku?.image ?? currentProduct?.detail.productImage;
  const selectedSkuValid = !!activeSkuId && selectedSku?.id === activeSkuId && !selectionInvalidated;
  const runtimeSkuOnSale = !!currentProduct && !!selectedSku && availabilityBySku.get(`${currentProduct.key}:${selectedSku.id}`)?.isOnSale === true;
  // 正式红酒报价须等待SKU运行状态就绪；不让首次上架的公开初始化与优惠报价抢跑。
  const isOffShelf = collectionsQuery.inactiveSlugs.has(currentCollectionSlug ?? "") ||
    (canPreviewInactive && (currentProduct?.status !== "on_sale" || selectedSku?.active === false || availabilityBySku.get(`${currentProduct?.key}:${selectedSku?.id}`)?.isOffShelf === true));
  const showAfGiftBadge = !!currentProduct && !isOffShelf && afGiftBadge.enabled &&
    afGiftBadge.hasProductSku(currentProduct.key, activeSkuId || undefined);
  const isOnSale = catalog.ready && isCollectionActive && !isOffShelf && currentProduct?.status === "on_sale" && selectedSkuValid && selectedSku?.active === true &&
    !(localPreviewMode && selectedSku?.productBasics?.isNew) &&
    ((localPreviewMode && !canPreviewInactive) ||
      (!availabilityLoading && runtimeSkuOnSale));
  const monthlyPrice = selectedSku ? selectedSku.priceCny * purchaseQuantity : 0;
  const totalQuantity = purchaseQuantity * (isAnnualPlan ? ANNUAL_SUBSCRIPTION_MONTHS : 1);
  const totalPrice = monthlyPrice * (isAnnualPlan ? ANNUAL_SUBSCRIPTION_MONTHS : 1);
  const benefits = useMibanBenefitsQuote({
    items: selectedSku ? [{ productKey, skuId: selectedSku.id, quantity: purchaseQuantity }] : [],
    mode: isAnnualPlan ? "annual" : "once",
    catalogRevision: catalog.paymentRevision,
    enabled: isCheckoutPage && isAuthenticated && !authLoading && isOnSale && !isPreviewProduct && !annualPlanUnavailable && !orderSuccess,
    userId: user?.id,
  });
  const payableTotalCny = benefits.totalCny;
  const isMunicipality = ["北京市", "天津市", "上海市", "重庆市", "香港特别行政区", "澳门特别行政区"].includes(
    receiverProvince
  );
  const effectiveReceiverCity = isMunicipality
    ? receiverProvince
    : receiverCity;
  const receiverAddress = isMunicipality
    ? [receiverProvince, receiverDistrict, receiverDetail]
        .filter(Boolean)
        .join("")
    : [
        receiverProvince,
        effectiveReceiverCity,
        receiverDistrict,
        receiverDetail,
      ]
        .filter(Boolean)
        .join("");
  const requiresShippingAcknowledgement = currentProduct?.productBasics?.shipping.mode === "collect";
  const shippingError = getMibanProductShippingError(currentProduct, { province: receiverProvince, receiverAddress }, shippingPolicyAcknowledged);
  const checkoutScope = JSON.stringify([
    catalog.paymentRevision, currentProduct?.productBasics, shippingPolicyAcknowledged, receiverProvince,
    isOnSale, isCheckoutPage, showWalletPayment, isAuthenticated, user?.id, productKey, activeSkuId, requestedAnnualPlan, purchaseQuantity,
    totalPrice, payableTotalCny, receiverName, receiverPhone, receiverAddress, userNote, saveToBook,
    invoiceDraft,
  ]);
  const latestCheckoutScope = useRef(checkoutScope);
  latestCheckoutScope.current = checkoutScope;

  const { data: savedAddresses } = mtrpc.address.list.useQuery(undefined, {
    enabled: isAuthenticated,
  });
  const addAddressMutation = mtrpc.address.add.useMutation({
    onError: (error: unknown) => toast.warning(`订单已支付成功，但地址簿保存失败：${formatMibanCheckoutError(error, "请稍后到地址簿保存")}`),
  });
  const favoriteQuery = mtrpc.favorite.isFavorited.useQuery(
      { productKey },
      {
        enabled:
          isAuthenticated &&
          !isPreviewProduct &&
          Boolean(currentProduct?.orderPolicy.allowFavorite),
      }
    );
  const { data: favoriteData, refetch: refetchFavorite } = favoriteQuery;
  const favoriteMutation = mtrpc.favorite.toggle.useMutation({
    onSuccess: () => refetchFavorite(),
    onSettled: () => setFavoritePending(false),
  });
  const walletPayment = useMibanMixedPayment(payableTotalCny, isAuthenticated && isOnSale);
  const publicDisplayRate = useMibanUsdtCnyRate();
  // 资料页与专区使用同一公开汇率，未登录也能看U价；结算绝不以公开行情代替钱包报价。
  const usdtCnyRate = isCheckoutPage ? walletPayment.usdtCnyRate : publicDisplayRate;
  const trpcUtils = trpc.useUtils();
  const mibanUtils = mtrpc.useUtils();
  const totalPriceU = cnyToU(payableTotalCny, usdtCnyRate);
  const cnyDeductAmount = walletPayment.cnyAmount;
  const combinedPaymentAvailable = benefits.ready && walletPayment.canPay;
  const hasAvailablePaymentWallet = benefits.ready && walletPayment.ready && Number(walletPayment.availableValueCny) >= payableTotalCny;
  const paymentSummary = walletPayment.paymentSummary;

  const d03createOrderSuccess = (data: any) => {
    d03Recovery.confirmed(data);
      setShowWalletPayment(false);
      setOrderSuccess({
        orderNo: data.orderNo,
        totalCny: Number(data.totalCny),
        deductCny: Number(data.deductCny),
        deductUsdt: Number(data.deductUsdt),
        walletPayments: data.walletPayments ?? [],
        quantity: Number(data.quantity),
        unitLabel: data.unitLabel,
        createdAt: new Date().toISOString(),
      });
      trpcUtils.recharge.getBalance.invalidate();
      trpcUtils.recharge.getCnyBalance.invalidate();
      trpcUtils.recharge.getUsdtBalanceSummary.invalidate();
      trpcUtils.recharge.getCnyBalanceSummary.invalidate();
      trpcUtils.recharge.getMultiAssetBalances.invalidate();
      mibanUtils.order.walletPaymentQuote.invalidate();
  };
  const createOrder = mtrpc.limitedProduct.createOrder.useMutation({
    onSuccess: d03createOrderSuccess,
    onError: (error: { message?: string }) => {
      d03Recovery.failed(error);
      const message = formatMibanCheckoutError(error);
      toast.error(message);
      if (/优惠.*(变更|过期|失效|次数)|商品报价已变更/.test(message)) {
        walletPayment.cancelPendingPayment();
        benefits.refreshAfterRejection();
      }
      if (/手机|联系电话|receiverPhone/.test(message)) {
        setCheckoutAttempted(true);
        setShowWalletPayment(false);
      }
    },
  });

  const d03createAnnualOrderSuccess = (data: any) => {
    d03Recovery.confirmed(data);
      setShowWalletPayment(false);
      trpcUtils.recharge.getBalance.invalidate();
      trpcUtils.recharge.getCnyBalance.invalidate();
      trpcUtils.recharge.getUsdtBalanceSummary.invalidate();
      trpcUtils.recharge.getCnyBalanceSummary.invalidate();
      trpcUtils.recharge.getMultiAssetBalances.invalidate();
      mibanUtils.order.walletPaymentQuote.invalidate();
      // 只接受年付接口的真实拆单回执；不由客户端生成期数、订单号或发货日期冒充成功。
      if (
        !data?.orderId || typeof data.orderNo !== "string" || !data.orderNo ||
        !Number.isFinite(Number(data.totalCny)) || Number(data.totalCny) <= 0 ||
        !Number.isInteger(Number(data.monthlyQuantity)) || Number(data.monthlyQuantity) < 1 || Number(data.monthlyQuantity) > 10 ||
        !Number.isFinite(Number(data.monthlyCny)) || Number(data.monthlyCny) <= 0 ||
        data.subscriptionMonths !== ANNUAL_SUBSCRIPTION_MONTHS || data.orderCount !== ANNUAL_SUBSCRIPTION_MONTHS ||
        !Array.isArray(data.orderNos) || data.orderNos.length !== data.orderCount ||
        !data.orderNos.every((value: unknown) => typeof value === "string" && value.length > 0) ||
        !Array.isArray(data.periodTotalsCny) || data.periodTotalsCny.length !== ANNUAL_SUBSCRIPTION_MONTHS ||
        !data.periodTotalsCny.every((value: unknown) => typeof value === "number" && Number.isFinite(value) && value > 0) ||
        Math.round(data.periodTotalsCny.reduce((sum: number, value: number) => sum + value, 0) * 100) !== Math.round(Number(data.totalCny) * 100) ||
        !Array.isArray(data.scheduledShipDates) || data.scheduledShipDates.length !== data.orderCount ||
        !data.scheduledShipDates.every((value: unknown) => typeof value === "string" && Number.isFinite(Date.parse(value)))
      ) {
        toast.warning("全年计划接口回执不完整，请到我的订单核对付款与12期订单，勿重复付款");
        navigate("/p/proj_hzxm2t/my-orders");
        return;
      }
      setOrderSuccess({
        orderNo: data.orderNo,
        totalCny: Number(data.totalCny),
        deductCny: Number(data.deductCny ?? 0),
        deductUsdt: Number(data.deductUsdt ?? 0),
        walletPayments: data.walletPayments ?? [],
        quantity: Number(data.monthlyQuantity) * data.subscriptionMonths,
        unitLabel: data.unitLabel ?? selectedSku?.unitLabel ?? "份",
        createdAt: data.createdAt ?? new Date().toISOString(),
        annual: {
          orderId: data.orderId,
          monthlyQuantity: Number(data.monthlyQuantity),
          monthlyCny: Number(data.monthlyCny),
          subscriptionMonths: data.subscriptionMonths,
          orderCount: data.orderCount,
          orderNos: data.orderNos,
          periodTotalsCny: data.periodTotalsCny,
          scheduledShipDates: data.scheduledShipDates,
        },
      });
  };
  const createAnnualOrder = mtrpc.limitedProduct.createAnnualOrder.useMutation({
    onSuccess: d03createAnnualOrderSuccess,
    onError: (error: { message?: string }) => {
      d03Recovery.failed(error);
      const message = formatMibanCheckoutError(error);
      toast.error(message);
      if (/优惠.*(变更|过期|失效|次数)|商品报价已变更/.test(message)) {
        walletPayment.cancelPendingPayment();
        benefits.refreshAfterRejection();
      }
      if (/手机|联系电话|receiverPhone/.test(message)) {
        setCheckoutAttempted(true);
        setShowWalletPayment(false);
      }
    },
  });
  const orderPending = createOrder.isPending || createAnnualOrder.isPending;
  const checkoutBusy = orderPending || preparingPayment || d03Recovery.blocked;

  useEffect(() => {
    setSelectedSkuId(checkoutSkuId ?? "");
    setSelectionInvalidated(false);
    setQuantity(normalizePurchaseQuantity(new URLSearchParams(queryString).get("quantity")));
    setWinePurchaseAction(null);
  }, [productKey, queryString, checkoutSkuId]);

  useEffect(() => {
    if (!selectedSkuId && !selectionInvalidated && defaultSku) setSelectedSkuId(defaultSku.id);
  }, [selectedSkuId, selectionInvalidated, defaultSku?.id]);

  useEffect(() => {
    if (catalog.hasCatalog && selectedSkuId && !activeSkus.some(sku => sku.id === selectedSkuId)) {
      setSelectedSkuId("");
      setSelectionInvalidated(true);
    }
  }, [catalog.hasCatalog, catalog.revision, selectedSkuId, activeSkus.map(sku => sku.id).join("|")]);

  useEffect(() => {
    setShippingPolicyAcknowledged(false);
  }, [productKey, catalog.revision]);

  useEffect(() => {
    if (quantity !== purchaseQuantity) {
      setQuantity(purchaseQuantity);
    }
  }, [quantity, purchaseQuantity]);

  useEffect(() => {
    paymentAttemptRef.current++;
    submissionGuardRef.current = false;
    walletPayment.cancelPendingPayment();
    setPreparingPayment(false);
    setShowWalletPayment(false);
    // 新商品/规格/计划/checkout重置；地址变化和本次失败重试不清空填写。
    setInvoiceDraft(createMibanInvoiceDraft());
    setInvoiceErrors({});
  }, [catalog.paymentRevision, productKey, activeSkuId, requestedAnnualPlan, purchaseQuantity, isCheckoutPage, isOnSale, walletPayment.cancelPendingPayment]);

  useEffect(() => () => {
    paymentAttemptRef.current++;
  }, []);

  useEffect(() => {
    setCurrentSlide(0);
  }, [activeSkuId]);

  if (!isPreviewProduct && availabilityLoading && (!localPreviewMode || canPreviewInactive)) {
    return <div role="status" className="flex min-h-screen items-center justify-center gap-2 bg-white text-sm text-gray-400"><Loader2 className="h-4 w-4 animate-spin" />商品加载中…</div>;
  }
  if (!currentProduct || !selectedSku || (!canPreviewInactive && !isPreviewProduct && currentProduct.status !== "on_sale")) {
    return (
      <div className="min-h-screen bg-white px-5 pt-10 text-center text-sm text-gray-400">
        商品暂不可用，新付款已暂停。<a className="ml-2 underline" href="/p/proj_hzxm2t/my-orders">查看本人历史订单与平台问题</a>
        <D03PaymentRecoveryPanel kind="detail" recovery={d03Recovery} retryDisabledReason="当前商品资料不可核验，只能查询原结果并由平台核对；不可换号重付" onConfirmed={() => navigate("/p/proj_hzxm2t/my-orders")} onRetry={() => toast.info("当前商品资料不可核验，请平台按原请求核对；不可换号重付")} />
      </div>
    );
  }

  const validateShipping = () => {
    setCheckoutAttempted(true);
    const d36AddressError = getD36ReceiverError(receiverName, receiverPhone, receiverAddress);
    if (d36AddressError) { toast.error(d36AddressError); return false; }
    const message = !catalog.ready ? catalog.statusMessage : receiverPhoneError ||
      (!receiverName.trim() ? "请填写收货人姓名" :
        !receiverProvince || (!isMunicipality && !receiverCity) || !receiverDetail.trim()
          ? "请补全收货地址后再付款" : shippingError);
    if (message) toast.error(message);
    return !message;
  };

  const handleTouchStart = (event: React.TouchEvent) => {
    startXRef.current = event.touches[0]?.clientX ?? 0;
  };

  const handleTouchEnd = (event: React.TouchEvent) => {
    const dx = (event.changedTouches[0]?.clientX ?? 0) - startXRef.current;
    if (dx < -40 && currentSlide < productHeroImages.length - 1)
      setCurrentSlide(value => value + 1);
    if (dx > 40 && currentSlide > 0) setCurrentSlide(value => value - 1);
  };

  const proceedToCheckout = () => {
    if (!isOnSale || authLoading) return;
    if (!isAuthenticated) {
      navigate(`/login?from=${encodeURIComponent(checkoutPath)}`);
      return;
    }
    navigate(checkoutPath);
  };

  const handleBuy = () => {
    if (!isOnSale || authLoading || isPreviewProduct || annualPlanUnavailable) return;
    if (isSpainProduct && !isCheckoutPage) {
      setWinePurchaseAction("buy");
      return;
    }
    proceedToCheckout();
  };

  const addSelectedProductToCart = () => {
    if (!isOnSale || isPreviewProduct || requestedAnnualPlan) return;
    addCartItem({
      checkoutGroupKey: currentProduct.checkoutGroupKey ?? currentProduct.key,
      groupLabel: `${currentProduct.brand}精选`,
      productKey: currentProduct.key,
      productName: currentProduct.detail.title,
      skuId: selectedSku.id,
      skuName: selectedSku.name,
      image: checkoutProductImage || selectedSku.image || "",
      unitLabel: selectedSku.unitLabel,
      netContentText: selectedSku.netContentText,
      priceCny: selectedSku.priceCny,
      maxPurchaseQty: selectedSku.maxPurchaseQty,
      quantity: purchaseQuantity,
      accent,
    });
  };

  const handleAddToCart = () => {
    if (!isOnSale || isPreviewProduct || requestedAnnualPlan) return;
    if (isSpainProduct && !isCheckoutPage) {
      setWinePurchaseAction("cart");
      return;
    }
    addSelectedProductToCart();
  };

  const confirmWinePurchase = () => {
    if (!isOnSale || isPreviewProduct || checkoutBusy) return;
    const action = winePurchaseAction;
    setWinePurchaseAction(null);
    if (action === "cart") addSelectedProductToCart();
    else if (action === "buy") proceedToCheckout();
  };

  const handleFavorite = () => {
    if (
      favoritePending ||
      isPreviewProduct ||
      !currentProduct.orderPolicy.allowFavorite
    )
      return;
    if (!isAuthenticated) {
      navigate("/login");
      return;
    }
    if (favoriteQuery.isError || favoriteQuery.data === undefined || favoriteQuery.isFetching) { void refetchFavorite(); return; }
    setFavoritePending(true);
    favoriteMutation.mutate({
      productKey: currentProduct.key,
      productName: currentProduct.detail.title,
      productImg: checkoutProductImage,
      productUrl: `/p/proj_hzxm2t/limited/${productKey}`,
    });
  };

  const copyToClipboard = async (text: string, successMessage: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = text;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        const copied = document.execCommand("copy");
        textarea.remove();
        if (!copied) throw new Error("复制失败");
      }
      toast.success(successMessage);
    } catch {
      toast.error("复制失败，请长按后手动复制");
    }
  };

  const getOrderDetailText = () => {
    if (!orderSuccess) return "";
    const paymentLines = orderSuccess.walletPayments.length
      ? orderSuccess.walletPayments.map(row => `${row.assetCode}支付：${row.assetCode === "USDT" ? formatMibanUsdtAmount(row.amount) : row.amount}（折合 ¥${Number(row.cnyValue).toFixed(2)}）`)
      : ["实际付款明细待核对，请查看订单；不以客户端分配代替实扣凭证"];
    return [
      "米伴精选订单详情",
      `订单编号：${orderSuccess.orderNo}`,
      `下单时间：${formatOrderReceiptTime(orderSuccess.createdAt)}`,
      `商品：${currentProduct?.detail.title || "商品"}`,
      `规格：${selectedSku?.name || "--"}`,
      ...(orderSuccess.annual ? [
        "购买计划：全年计划",
        `配送：每月${orderSuccess.annual.monthlyQuantity}份 × ${orderSuccess.annual.subscriptionMonths}个月`,
        "全年优惠按分摊至12期，尾差以各期实际金额为准",
        `已生成${orderSuccess.annual.orderCount}期订单，按月发货，非一次发完；一次支付全年合计`,
        ...orderSuccess.annual.orderNos.map((orderNo, index) =>
          `第${index + 1}期：${orderNo} · ¥${orderSuccess.annual!.periodTotalsCny[index].toFixed(2)} · 计划发货 ${orderSuccess.annual!.scheduledShipDates[index]}`
        ),
      ] : []),
      `${orderSuccess.annual ? "全年总数量" : "数量"}：${orderSuccess.quantity}${orderSuccess.annual ? "份" : orderSuccess.unitLabel}`,
      `应付金额：¥${orderSuccess.totalCny.toFixed(2)}`,
      ...paymentLines,
      `收货人：${receiverName.trim()}`,
      `手机号：${receiverPhone.trim()}`,
      `收货地址：${receiverAddress}`,
      userNote.trim() ? `顾客备注：${userNote.trim()}` : null,
    ]
      .filter(Boolean)
      .join("\n");
  };

  const cancelWalletPayment = () => {
    if (orderPending) return;
    paymentAttemptRef.current++;
    submissionGuardRef.current = false;
    walletPayment.cancelPendingPayment();
    setPreparingPayment(false);
    setShowWalletPayment(false);
  };

  const changeCheckoutPlan = (annual: boolean) => {
    if (!supportsAnnualPlan || checkoutBusy) return;
    cancelWalletPayment();
    navigate(`${checkoutPathBase}?sku=${encodeURIComponent(activeSkuId)}&plan=${annual ? "annual" : "single"}&quantity=${purchaseQuantity}`, { replace: true });
  };

  const handleOpenWalletPayment = () => {
    if (checkoutBusy || !benefits.ready || !isOnSale) return;
    if (annualPlanUnavailable) {
      toast.error("此商品不支持全年计划，请选择普通购买");
      return;
    }
    if (!validateShipping()) return;
    const invoice = validateMibanInvoiceRequest(invoiceDraft);
    setInvoiceErrors(invoice.success ? {} : invoice.errors);
    if (!invoice.success) {
      toast.error(invoice.message);
      return;
    }
    if (!walletPayment.canPay) {
      toast.error(walletPayment.statusMessage);
      return;
    }
    setShowWalletPayment(true);
  };

  const handleConfirmWalletPayment = async () => {
    if (!d36AddressConfirmed) { toast.error("请先勾选上方“我已完整核对收货信息”，再点击确认支付"); return; }
    // DEV 热预览连接生产旧后端：在准备报价前阻断年付，且绝不降级到 createOrder。
    if (annualPaymentBlocked) {
      toast.info(ANNUAL_PREVIEW_NOTICE);
      return;
    }
    if (annualPlanUnavailable) {
      toast.error("此商品不支持全年计划，请选择普通购买");
      return;
    }
    if (checkoutBusy || submissionGuardRef.current) return;
    if (!benefits.ready) { toast.error("优惠报价已过期，请返回刷新后重试"); return; }
    if (!walletPayment.canPay) { toast.error(walletPayment.statusMessage || "钱包报价未就绪，请刷新后重试"); return; }
    if (!showWalletPayment || !isCheckoutPage || !isOnSale) return;
    if (!validateShipping()) {
      cancelWalletPayment();
      return;
    }
    const invoice = validateMibanInvoiceRequest(invoiceDraft);
    setInvoiceErrors(invoice.success ? {} : invoice.errors);
    if (!invoice.success) {
      toast.error(invoice.message);
      setShowWalletPayment(false);
      return;
    }
    const attempt = ++paymentAttemptRef.current;
    const scope = checkoutScope;
    let d03Draft;
    try { d03Draft = d03Recovery.draft(isAnnualPlan ? "annual" : "single", { productKey: currentProduct.key, skuId: selectedSku.id, quantity: purchaseQuantity, receiverName: receiverName.trim(), receiverPhone: normalizeMibanReceiverPhone(receiverPhone), receiverAddress: receiverAddress.trim(), userNote: userNote.trim(), invoice: invoice.invoiceRequest, shippingPolicyAcknowledged }); } catch (error) { toast.error(formatMibanCheckoutError(error)); return; }
    submissionGuardRef.current = true;
    setPreparingPayment(true);
    let submitted = false;
    try {
      const d36Capability = await mibanUtils.address.confirmCheckout.fetch({ receiverName, receiverPhone: normalizeMibanReceiverPhone(receiverPhone), receiverAddress, addressConfirmed: true }, { staleTime: 0, retry: false });
      if (d36Capability?.supported !== true || d36Capability?.version !== 1 || !d36ConfirmedRef.current) {
        toast.error("收货地址完整确认尚未启用或已撤销，未提交付款"); return;
      }
      // 优惠先于币价核验；过期/金额/使用范围变更时本次点击止步，让新净价进入钱包hook后再确认。
      const benefitsQuote = await benefits.refreshForConfirmation();
      if (!benefitsQuote || attempt !== paymentAttemptRef.current || scope !== latestCheckoutScope.current || !submissionGuardRef.current) return;
      if (invoice.invoiceRequest) {
        // 必须实时核对能力，避免旧后端strip发票字段后仍扣款；关闭时完全不访问此接口。
        let support: unknown;
        try {
          support = await mibanUtils.limitedProduct.invoiceSupport.fetch(undefined, { staleTime: 0, retry: false });
        } catch {
          if (attempt === paymentAttemptRef.current && scope === latestCheckoutScope.current && submissionGuardRef.current) {
            toast.info(MIBAN_INVOICE_UNAVAILABLE_NOTICE);
          }
          return;
        }
        if (attempt !== paymentAttemptRef.current || scope !== latestCheckoutScope.current || !submissionGuardRef.current) return;
        const capability = support as { supported?: unknown; version?: unknown } | null;
        if (capability?.supported !== true || typeof capability.version !== "number" || !Number.isFinite(capability.version) || capability.version < 1) {
          toast.info(MIBAN_INVOICE_UNAVAILABLE_NOTICE);
          return;
        }
      }
      const preparedPayment = await walletPayment.preparePayment();
      if (attempt !== paymentAttemptRef.current || scope !== latestCheckoutScope.current || !submissionGuardRef.current) return;
      if (!d36ConfirmedRef.current) { toast.error("收货信息已变动，请重新勾选“我已完整核对收货信息”后再支付"); return; }
      if (!preparedPayment) { toast.info("报价已更新，请核对最新金额后再点一次确认支付"); return; }
      if (!benefits.isCurrent(benefitsQuote)) { toast.info("优惠报价正在刷新，请核对最新金额后再点一次确认支付"); return; }
      // 可选地址保存与付款分离：只有订单成功后才保存，失败重试不新增重复地址。
      const addressToSave = saveToBook && currentProduct.orderPolicy.allowAddressBook ? {
        name: receiverName.trim(),
        phone: normalizeMibanReceiverPhone(receiverPhone),
        province: receiverProvince,
        city: effectiveReceiverCity,
        district: receiverDistrict,
        detail: receiverDetail.trim(),
        label: "家",
        isDefault: false,
      } : null;
      const input = {
        requestId: d03Draft.requestId,
        productKey: currentProduct.key,
        skuId: selectedSku.id,
        // 年付接口的 quantity 是每月份数，12个月拆单由服务端原子完成。
        quantity: purchaseQuantity,
        addressConfirmed: d36AddressConfirmed,
        receiverName: receiverName.trim(),
        receiverPhone: normalizeMibanReceiverPhone(receiverPhone),
        receiverAddress: receiverAddress.trim(),
        userNote: userNote.trim() || undefined,
        cnyAmount: preparedPayment.cnyAmount,
        paymentAssets: preparedPayment.paymentAssets,
        paymentQuoteToken: preparedPayment.paymentQuoteToken,
        benefitsQuoteToken: benefitsQuote.quoteToken,
        shippingPolicyAcknowledged: requiresShippingAcknowledgement ? shippingPolicyAcknowledged : false,
        ...(invoice.invoiceRequest ? { invoiceRequest: invoice.invoiceRequest } : {}),
      };
      const callbacks = {
        onSuccess: () => {
          if (addressToSave) addAddressMutation.mutate(addressToSave);
        },
        onSettled: () => { submissionGuardRef.current = false; },
      };
      d03Recovery.submit(d03Draft.requestId, input);
      if (isAnnualPlan) {
        createAnnualOrder.mutate(input, callbacks);
      } else {
        createOrder.mutate(input, callbacks);
      }
      submitted = true;
    } catch (error) {
      toast.error(formatMibanCheckoutError(error));
    } finally {
      if (attempt === paymentAttemptRef.current) {
        if (!submitted) submissionGuardRef.current = false;
        setPreparingPayment(false);
      }
    }
  };

  return (
    <div
      className="min-h-screen bg-white pb-44"
      style={{ maxWidth: 480, margin: "0 auto" }}
    >
      <D03PaymentRecoveryPanel kind="detail" recovery={d03Recovery} retryDisabledReason={d03Recovery.attempt?.kind === "annual" && annualPaymentBlocked ? "当前全年计划不可核验，只可查询原结果；请平台按原请求核对，不换号重付" : undefined} onConfirmed={() => {
        setShowWalletPayment(false);
        navigate("/p/proj_hzxm2t/my-orders");
      }} onRetry={(payload, kind) => {
        if (kind === "annual") { if (annualPaymentBlocked) { toast.info(ANNUAL_PREVIEW_NOTICE); return; } createAnnualOrder.mutate(payload); }
        else if (kind === "single") createOrder.mutate(payload);
        else toast.info("请回购物车按原号恢复");
      }} />
      <div
        className="sticky top-0 z-30 flex h-12 items-center justify-between px-4"
        style={{
          background: "rgba(255,255,255,0.96)",
          backdropFilter: "blur(10px)",
        }}
      >
        <button
          onClick={() => navigate(brandPagePath)}
          className="-ml-1 flex h-9 w-9 items-center justify-center rounded-full text-gray-800 active:bg-gray-100"
          aria-label="返回"
        >
          <ChevronLeft size={22} strokeWidth={2.2} />
        </button>
        <div className="text-[14px] font-bold text-gray-900">精选</div>
        <div className="w-9" />
      </div>

      {isOffShelf && <div data-testid="limited-product-off-shelf" className="flex items-center gap-2 border-y border-gray-200 bg-gray-50 px-4 py-2 text-[12px] text-gray-500"><LimitedOffShelfBadge />仅供查看，不可购买或加购</div>}
      <div className="relative">
        <div
          className="relative overflow-hidden"
          style={{ background: theme.canvas }}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <div
          className="flex transition-transform duration-300"
          style={{ transform: `translateX(-${currentSlide * 100}%)` }}
        >
          {productHeroImages.map((image, index) => (
            <div
              key={image}
              className="relative w-full flex-none"
              style={{ aspectRatio: isSpainHamPosterProduct ? "9 / 16" : currentProduct?.detail.heroAspect ?? "1 / 1" }}
            >
              {heroBackgroundImage && index === 0 && (
                <MibanImage
                  src={heroBackgroundImage}
                  variant="hero"
                  priority={currentSlide === 0}
                  alt=""
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                />
              )}
              {selectedSku.packagingImagePending ? <div className="flex h-full w-full items-center justify-center text-[13px] text-gray-400" data-testid="herbalife-new-packaging-pending">{selectedSku.name} · 新版包装图待补</div> : <MibanImage
                src={image}
                variant="hero"
                priority={index === currentSlide}
                alt={`${currentProduct.detail.title}展示图 ${index + 1}`}
                className={
                  isSpainHamPosterProduct
                    ? "block h-full w-full object-contain"
                    : heroBackgroundImage && index === 0
                    ? "relative z-10 h-full w-full object-contain p-3 drop-shadow-[0_18px_16px_rgba(0,0,0,0.24)]"
                    : currentProduct?.detail.heroAspect
                      ? "h-full w-full object-cover"
                    : hasSkuHeroCarousel || index > 0
                      ? "h-full w-full object-cover"
                      : "h-full w-full object-contain p-5"
                }
              />}
              {isSpainProduct && !isSpainHamPosterProduct && index === 0 && (
                <div
                  aria-hidden="true"
                  data-testid="spain-detail-hero-blend"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-[12%] bg-gradient-to-t from-white to-transparent"
                />
              )}
            </div>
          ))}
        </div>
        {productHeroImages.length > 1 && (
          <div className="absolute bottom-3 left-0 right-0 flex justify-center gap-1.5">
            {productHeroImages.map((image, index) => (
              <button
                key={image}
                type="button"
                onClick={() => setCurrentSlide(index)}
                aria-label={`查看第 ${index + 1} 张商品首图`}
                className="h-1.5 rounded-full transition-all"
                style={{
                  width: index === currentSlide ? 18 : 6,
                  background:
                    index === currentSlide
                      ? "#FFFFFF"
                      : "rgba(255,255,255,0.55)",
                  boxShadow:
                    index === currentSlide
                      ? "0 1px 3px rgba(0,0,0,0.28)"
                      : undefined,
                }}
              />
            ))}
          </div>
          )}
        {showAfGiftBadge && <MibanEthActivityBadge size={104} />}
        </div>
      </div>

      {isPreviewProduct && (
        <div
          className="mx-4 mt-4 rounded-2xl border px-3 py-2.5 text-[11px] leading-5"
          style={{
            borderColor: theme.border,
            background: theme.surfaceMuted,
            color: theme.muted,
          }}
        >
          <strong style={{ color: accent }}>资料核验中：</strong>
          当前为商品资料预览，尚未上架；不会创建库存状态、订单或钱包扣款。页面内的包装与图文资料仅供核验，不作为对外功效承诺。
        </div>
      )}

      <section className="border-b border-gray-100 px-5 pb-5 pt-4">
        <div className="mb-2 flex flex-wrap gap-1.5">
          {currentProduct.detail.tags.map(tag => (
            <span
              key={tag}
              className="rounded-sm px-1.5 py-0.5 text-[10px] font-semibold"
              style={{
                color: accent,
                background: theme.surfaceMuted,
              }}
            >
              {tag}
            </span>
          ))}
        </div>
        <h1 className="text-[22px] font-black tracking-tight text-gray-950">
          {currentProduct.detail.title}
        </h1>
        <p className="mt-1 text-[13px] text-gray-500">
          {currentProduct.detail.subtitle}
        </p>
        <div className="mt-4">
          <div className="flex items-end gap-1.5">
            <Price
              value={selectedSku.priceCny}
              usdtCnyRate={usdtCnyRate}
              large
              color={theme.price}
            />
            <span className="mb-1 text-[11px] text-gray-400">
              /{selectedSku.unitLabel}
            </span>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px]">
            <span className="font-medium text-gray-500">规格 / 净含量</span>
            <span className="text-gray-700">{selectedSku.netContentText}</span>
          </div>
          <p className="mt-2 text-[11px] text-gray-400">
            {isPreviewProduct
              ? "商品视觉以用户提供的真实包装为参考，当前仅作设计与信息核验"
              : currentProduct.detail.sourceNote ||
                (currentProduct.detail.isOverseas
                  ? "海外购商品，税费以订单实际申报为准"
                  : "商品资料整理自品牌公开信息，包装以到货实物为准")}
          </p>
        </div>
      </section>

      {!isSpainWineProduct && (
      <section className="border-b border-gray-100 px-5 py-5">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-[17px] font-extrabold text-gray-900">
              选择{skuSelectionLabel}
            </h2>
            <p className="mt-0.5 text-[11px] text-gray-400">
              {skuSelectionLabel === "口味"
                ? "请选择喜欢的口味"
                : skuSelectionLabel === "价格"
                  ? "不同箱装规格对应不同价格"
                  : isSpainHamProduct
                    ? currentProduct.key === "spain-iberian-ham"
                      ? "切片单包或整只装，按所选数量下单"
                      : "按所选商品和数量下单"
                    : isPreviewProduct
                      ? "以下为资料核验规格，暂未开放下单"
                      : "当前商品提供的现货规格"}
            </p>
          </div>
          <span className="text-[11px] font-semibold" style={{ color: accent }}>
            {currentProduct.brand}
          </span>
        </div>
        <div className="space-y-2.5">
          {activeSkus.map(sku => {
            const selected = selectedSkuValid && sku.id === activeSkuId;
            return (
              <button
                key={sku.id}
                onClick={() => {
                  setSelectedSkuId(sku.id);
                  setSelectionInvalidated(false);
                  setQuantity(isAnnualPlan ? normalizePurchaseQuantity(purchaseQuantity, Math.min(10, sku.maxPurchaseQty)) : 1);
                }}
                disabled={checkoutBusy}
                className="flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left transition-colors"
                style={{
                  borderColor: selected ? accent : "#E7E5E4",
                  background: selected ? theme.surfaceMuted : "#fff",
                }}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[14px] font-bold text-gray-900">
                      {sku.name}
                    </span>
                    {canPreviewInactive && (!sku.active || availabilityBySku.get(`${currentProduct.key}:${sku.id}`)?.isOffShelf === true) && <LimitedOffShelfBadge />}
                    {sku.featured && (
                      <span
                        className="rounded-sm px-1.5 py-0.5 text-[9px] font-bold text-white"
                        style={{ background: accent }}
                      >
                        推荐
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-[11px] text-gray-400">
                    {sku.subtitle}
                  </div>
                </div>
                <Price
                  value={sku.priceCny}
                  usdtCnyRate={usdtCnyRate}
                  color={theme.price}
                />
              </button>
            );
          })}
        </div>
        {isSpainProduct && (
          <button type="button" onClick={() => setWinePurchaseAction("buy")} disabled={!isOnSale || checkoutBusy} className="mt-3 flex w-full items-center justify-between gap-3 rounded-[4px] border px-3 py-3 text-left" style={{ borderColor: theme.border }}>
            <span className="min-w-0"><span className="block text-[12px] font-bold text-gray-800">已选：{selectedSku.name} × {purchaseQuantity}{selectedSku.unitLabel}</span><span className="mt-1 block text-[11px] text-gray-400">点击选择规格与数量</span></span>
            <span className="shrink-0 text-[12px] font-bold" style={{ color: accent }}>选择</span>
          </button>
        )}
      </section>
      )}

      <section className="border-b border-gray-100 bg-white">
        <div className="px-5 pb-3 pt-5">
          <h2 className="text-[17px] font-extrabold text-gray-900">商品详情</h2>
          {!currentProduct.detail.posterPresentation && <p className="mt-1 text-[11px] text-gray-400">
            {isPreviewProduct
              ? currentProduct.detail.detailImagesCaption ||
                "以下为基于真实包装的二次视觉设计，仅供本地设计与信息核验"
              : currentProduct.detail.detailImagesCaption ||
                (detailImages.length > 0
                  ? "以下图文按官方公开商品资料顺序展示"
                  : "以下商品信息整理自品牌公开资料")}
          </p>}
        </div>
        {detailImages.length > 0 && (currentProduct.detail.posterPresentation ? (
          <MibanConnectedPosters
            images={detailImages}
            title={currentProduct.detail.title}
            background={currentProduct.detail.posterPresentation.background}
            connectorImage={currentProduct.detail.posterPresentation.connectorImage}
          />
        ) : (
          <div
            className={
              isContinuousDetailPoster
                ? "bg-[#252A78]"
                : "space-y-px bg-gray-100"
            }
          >
            {detailImages.map((image, index) => {
              const parts = failedPosters.has(image) ? undefined : getMibanPosterParts(image);
              if (parts?.length) return (
                <div key={image} data-miban-poster-parts={parts.length} style={{ margin: 0, padding: 0, lineHeight: 0 }}>
                  {parts.map((part, partIndex) => (
                    <MibanImage
                      key={part.src}
                      src={part.src}
                      variant="poster"
                      alt={`${currentProduct.detail.title}商品图 ${index + 1} · ${partIndex + 1}`}
                      width={part.width}
                      height={part.height}
                      className="block h-auto w-full"
                      loading="lazy"
                      onError={() => setFailedPosters(previous => new Set(previous).add(image))}
                    />
                  ))}
                </div>
              );
              return (
              <MibanImage
                key={image}
                src={image}
                variant="poster"
                alt={`${currentProduct.detail.title}商品图 ${index + 1}`}
                className="block w-full bg-white"
                loading="lazy"
              />
              );
            })}
          </div>
        ))}
        {isSpainHamProduct ? (
          <MibanHamInformation detail={currentProduct.detail} theme={theme} />
        ) : (
          <MibanWineInformation detail={currentProduct.detail} theme={theme} />
        )}
        {currentProduct.detail.storySections?.length ? (
          <div className="bg-[#F8F7F2]">
            {currentProduct.detail.storySections.map((story, index) => {
              const rightAligned = story.align === "right";
              const storyPresentation = currentProduct.detail.storyPresentation;
              const isImmersiveStory = Boolean(storyPresentation);
              return (
                <article
                  key={`${story.title}-${index}`}
                  className={`relative -mt-px overflow-hidden bg-[#2F452A] ${
                    isImmersiveStory
                      ? "min-h-[640px] aspect-[9/16]"
                      : "min-h-[460px]"
                  }`}
                  style={
                    storyPresentation
                      ? { background: storyPresentation.background }
                      : undefined
                  }
                >
                  <MibanImage
                    src={story.image}
                    variant="poster"
                    alt={`${currentProduct.detail.title}${story.title}`}
                    className="absolute inset-0 h-full w-full object-cover"
                    loading="lazy"
                  />
                  <div
                    className={`absolute inset-0 ${
                      isImmersiveStory
                        ? ""
                        : rightAligned
                          ? "bg-gradient-to-l from-black/80 via-black/35 to-transparent"
                          : "bg-gradient-to-r from-black/80 via-black/35 to-transparent"
                    }`}
                    style={
                      storyPresentation
                        ? { background: storyPresentation.overlay }
                        : undefined
                    }
                  />
                  <div
                    className={`relative z-10 flex flex-col px-6 text-white ${
                      isImmersiveStory
                        ? "h-full justify-end pb-10 pt-8"
                        : "min-h-[460px] justify-end py-8"
                    } ${
                      rightAligned && !isImmersiveStory
                        ? "items-end text-right"
                        : "items-start text-left"
                    }`}
                  >
                    <div className="max-w-[300px]">
                      <p className="text-[11px] font-bold tracking-[0.18em] text-white/75">
                        {story.eyebrow}
                      </p>
                      <h3 className="mt-2 text-[25px] font-extrabold leading-tight tracking-[-0.03em]">
                        {story.title}
                      </h3>
                      <p className="mt-3 text-[13px] leading-6 text-white/90">
                        {story.body}
                      </p>
                      {story.facts?.length ? (
                        <div
                          className={`mt-4 flex max-w-[300px] flex-wrap gap-x-3 gap-y-1 text-[11px] font-semibold text-white/80 ${
                            rightAligned ? "justify-end" : "justify-start"
                          }`}
                        >
                          {story.facts.map(fact => (
                            <span key={fact}>· {fact}</span>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : null}
        {(selectedDescription ||
          currentProduct.detail.introImage ||
          selectedUsage ||
          selectedWarning) && (
          <div className="space-y-4 px-5 pb-5 text-[13px] leading-6 text-gray-600">
            {(selectedDescription ||
              currentProduct.detail.introImage) && (
              <div>
                <h3 className="font-bold text-gray-900">产品简介</h3>
                {currentProduct.detail.introImage && (
                  <MibanImage
                    src={currentProduct.detail.introImage}
                    variant="poster"
                    alt={
                      currentProduct.detail.introImageAlt ||
                      `${currentProduct.detail.title}产品介绍图`
                    }
                    className="mt-2 w-full rounded-xl bg-white"
                    loading="lazy"
                  />
                )}
                {selectedDescription && (
                  <p
                    className={
                      currentProduct.detail.introImage ? "mt-3" : "mt-1"
                    }
                  >
                    {selectedDescription}
                  </p>
                )}
              </div>
            )}
            {selectedUsage && (
              <div>
                <h3 className="font-bold text-gray-900">使用建议</h3>
                <p className="mt-1">{selectedUsage}</p>
              </div>
            )}
            {selectedWarning && (
              <div className="rounded-xl bg-amber-50 px-3 py-2.5 text-[12px] leading-5 text-amber-800">
                <span className="font-bold">注意事项：</span>
                {selectedWarning}
              </div>
            )}
          </div>
        )}
      </section>

      {currentProduct.detail.consumerNoticeImage && (
        <section className="border-b border-gray-100 bg-white px-5 py-5">
          <div className="mb-3 flex items-center gap-2">
            <ShieldCheck size={18} style={{ color: accent }} />
            <h2 className="text-[17px] font-extrabold text-gray-900">
              消费者告知
            </h2>
          </div>
          <MibanImage
            src={currentProduct.detail.consumerNoticeImage}
            variant="poster"
            alt="消费者告知书"
            className="block w-full rounded-xl border border-gray-100"
            loading="lazy"
          />
        </section>
      )}

      {(currentProduct.detail.logistics.length > 0 || currentProduct.detail.notices.length > 0) && <section className="border-b border-gray-100 bg-white px-5 py-5">
        <h2 className="text-[17px] font-extrabold text-gray-900">
          订单与售后说明
        </h2>
        <div className="mt-3 grid grid-cols-2">
          {currentProduct.detail.logistics.map((item, index) => (
            <div
              key={item.title}
              className="p-3"
              style={{
                borderRight:
                  index % 2 === 0 ? `1px solid ${theme.border}` : undefined,
                borderBottom:
                  index < 2 ? `1px solid ${theme.border}` : undefined,
              }}
            >
              <div
                className="mb-2 h-0.5 w-5 rounded-full"
                style={{ background: accent }}
              />
              <div className="text-[13px] font-bold text-gray-800">
                {item.title}
              </div>
              <div className="mt-1 text-[11px] leading-relaxed text-gray-400">
                {item.description}
              </div>
            </div>
          ))}
        </div>
        <div className="mt-4 space-y-2.5">
          {currentProduct.detail.notices.filter(notice => !/^(产地|产区|原产地|产区资料|执行标准|产品标准|标准|储存|储存方式|储存条件|贮存|贮存条件|保存方式|保质期|生产商|生产厂家|生产企业|制造商|发货地|发货地点|发货地址|发货地区)$/.test(notice.label)).map(notice => (
            <p
              key={notice.label}
              className="text-[12px] leading-relaxed text-gray-500"
            >
              <span className="font-semibold text-gray-700">
                {notice.label}：
              </span>
              {notice.text}
            </p>
          ))}
          <MibanProductBasicsInfo product={currentProduct} className="space-y-2.5 text-[12px] leading-relaxed text-gray-500" labelClassName="font-semibold text-gray-700" />
        </div>
      </section>}
      {!catalog.ready && <p role="status" className="mt-3 text-[12px] text-gray-500">{catalog.statusMessage}</p>}
      {selectionInvalidated && <p role="alert" className="mt-3 text-[12px] text-gray-500">原规格已停用，请重新选择规格后购买</p>}

      <D33PublicReviews key={currentProduct.key} productKey={currentProduct.key} />

      <div
        className="fixed left-0 right-0 z-[60] mx-auto flex gap-2.5 border-t border-gray-100 px-4 py-2.5 shadow-[0_-8px_24px_rgba(0,0,0,0.08)]"
        style={{
          maxWidth: 480,
          bottom: "calc(64px + env(safe-area-inset-bottom, 0px))",
          background: "rgba(255,255,255,0.97)",
          backdropFilter: "blur(10px)",
          paddingBottom: "10px",
        }}
      >
        {currentProduct.orderPolicy.allowFavorite && !isPreviewProduct && (
          <button
            onClick={handleFavorite}
            aria-busy={favoriteQuery.isFetching}
            aria-label={favoriteQuery.isError ? "收藏状态读取失败，点击重试" : "商品收藏"}
            disabled={favoritePending}
            className="flex h-14 w-14 flex-col items-center justify-center gap-0.5 rounded-xl active:scale-95 disabled:opacity-60"
            style={{
              background: favoriteData?.favorited
                ? theme.surfaceMuted
                : theme.canvas,
            }}
          >
            <Heart
              size={20}
              style={{
                color: favoriteData?.favorited ? accent : "#777",
                fill: favoriteData?.favorited ? accent : "none",
              }}
            />
            <span
              className="text-[10px] font-medium"
              style={{ color: favoriteData?.favorited ? accent : "#777" }}
            >
              {isAuthenticated && favoriteQuery.isError ? "重试收藏" : isAuthenticated && favoriteQuery.data === undefined ? "读取中" : favoriteData?.favorited ? "已收藏" : "收藏"}
            </span>
          </button>
        )}
        {!requestedAnnualPlan && (
          <>
            <LimitedCartButton accent={accent} />
            <button
              onClick={handleAddToCart}
              disabled={!isOnSale || isPreviewProduct}
              className="h-14 flex-1 rounded-xl border text-[14px] font-extrabold disabled:cursor-not-allowed disabled:border-gray-200 disabled:text-gray-300"
              style={{
                borderColor: isOnSale ? accent : undefined,
                color: isOnSale ? accent : undefined,
              }}
            >
              加入购物车
            </button>
          </>
        )}
        <button
          onClick={handleBuy}
          disabled={!isOnSale || authLoading || annualPlanUnavailable}
          className="h-14 flex-1 rounded-xl text-[14px] font-extrabold tracking-wide text-white disabled:cursor-not-allowed disabled:bg-gray-300"
          style={{
            background: isOnSale ? accent : undefined,
          }}
        >
          {isOffShelf ? "已下架" : isPreviewProduct ? "资料核验中" : isOnSale ? "立即购买" : "暂未开售"}
        </button>
      </div>

      {isSpainProduct && !isCheckoutPage && (
        <MibanWinePurchaseSheet
          action={winePurchaseAction}
          title={currentProduct.detail.title}
          skus={activeSkus}
          selectedSku={selectedSku}
          quantity={purchaseQuantity}
          maxQuantity={maxQuantity}
          usdtCnyRate={publicDisplayRate}
          accent={accent}
          surface={theme.surfaceMuted}
          purchaseDisabled={!isOnSale}
          offShelfSkuIds={canPreviewInactive ? activeSkus.filter(sku => !sku.active || availabilityBySku.get(`${currentProduct.key}:${sku.id}`)?.isOffShelf === true).map(sku => sku.id) : []}
          busy={checkoutBusy}
          onClose={() => setWinePurchaseAction(null)}
          onSelectSku={sku => {
            setSelectedSkuId(sku.id);
            setQuantity(normalizePurchaseQuantity(purchaseQuantity, sku.maxPurchaseQty));
          }}
          onQuantityChange={value => setQuantity(normalizePurchaseQuantity(value, maxQuantity))}
          onConfirm={confirmWinePurchase}
        />
      )}

      {isCheckoutPage && !orderSuccess && !isPreviewProduct && !isOffShelf && (
        <div data-miban-checkout="true" className="fixed inset-0 z-[70] bg-white">
          <div className="mx-auto flex h-full w-full max-w-[480px] flex-col overflow-hidden bg-white">
            <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
              <div>
                <div className="text-[18px] font-extrabold text-gray-900">
                  {isAnnualPlan ? "确认全年计划" : "确认订单"}
                </div>
                <div className="mt-0.5 text-[11px] text-gray-400">
                  {isAnnualPlan ? "一次支付全年合计，连续12个月按月发货" : "请核对规格、数量与收货信息"}
                </div>
              </div>
              <button
                onClick={() => {
                  if (orderPending) return;
                  cancelWalletPayment();
                  navigate(detailPath);
                }}
                disabled={orderPending}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-100 text-gray-500"
                aria-label="返回商品详情"
              >
                <ChevronLeft size={19} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-4">
              <fieldset disabled={checkoutBusy} className="min-w-0">
              <div
                className="flex gap-3 rounded-2xl p-3"
                style={{ background: theme.surfaceMuted }}
              >
                <MibanImage
                  src={checkoutProductImage}
                  variant="thumbnail"
                  alt=""
                  className="h-16 w-16 rounded-xl bg-white object-contain p-1"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-[14px] font-bold text-gray-900">
                    {currentProduct.detail.title}
                  </div>
                  <div className="mt-1 text-[11px] text-gray-500">
                    {selectedSku.name} · {selectedSku.netContentText}
                  </div>
                  <div className="mt-1">
                    <Price
                      value={selectedSku.priceCny}
                      usdtCnyRate={usdtCnyRate}
                      color={theme.price}
                    />
                  </div>
                </div>
              </div>

              {hasAfGiftItem && (
                <MibanAfGiftCheckoutNotice
                  className="mt-4"
                  payableCny={payableTotalCny}
                  usdtCnyRate={usdtCnyRate}
                  actionLabel="先去52号账本看看"
                  onOpenLedger={() => window.open(
                    "/ledger/52/crypto-prediction?tab=contract&miban=1",
                    "_blank",
                    "noopener,noreferrer"
                  )}
                />
              )}

              {supportsAnnualPlan && (
                <fieldset className="mt-4 space-y-2">
                  <legend className="mb-2 text-[13px] font-bold text-gray-800">购买计划</legend>
                  {[
                    { annual: false, title: "普通购买", description: "按本次数量单独购买" },
                    { annual: true, title: "全年计划", description: "连续12个月按月发货，一次支付全年合计" },
                  ].map(plan => (
                    <label key={plan.title} className="flex cursor-pointer items-start gap-2 rounded-xl border px-3 py-3" style={{ borderColor: isAnnualPlan === plan.annual ? accent : "#e5e7eb", background: isAnnualPlan === plan.annual ? theme.surfaceMuted : "#fff" }}>
                      <input type="radio" name="limited-checkout-plan" checked={isAnnualPlan === plan.annual} onChange={() => changeCheckoutPlan(plan.annual)} className="mt-0.5 h-4 w-4" style={{ accentColor: accent }} />
                      <span>
                        <span className="block text-[13px] font-bold text-gray-800">{plan.title}</span>
                        <span className="mt-1 block text-[11px] text-gray-500">{plan.description}</span>
                      </span>
                    </label>
                  ))}
                </fieldset>
              )}

              {annualPlanUnavailable && (
                <div role="alert" className="mt-4 rounded-xl bg-amber-50 px-3 py-3 text-[12px] leading-5 text-amber-800">
                  此商品不支持全年计划，不能提交年付订单。
                  <button type="button" onClick={() => navigate(`${checkoutPathBase}?sku=${encodeURIComponent(activeSkuId)}`, { replace: true })} className="ml-2 font-bold underline">改为普通购买</button>
                </div>
              )}

              {(activeSkus.length > 1 || isSpainProduct) && (
                <fieldset className="mt-4 space-y-2">
                  <legend className="mb-2 text-[13px] font-bold text-gray-800">选择{skuSelectionLabel}</legend>
                  {activeSkus.map(sku => (
                    <label key={sku.id} className="flex items-center gap-2 rounded-xl border px-3 py-2.5" style={{ borderColor: selectedSku.id === sku.id ? accent : "#e5e7eb" }}>
                      <input type="radio" name="limited-checkout-sku" checked={selectedSkuValid && activeSkuId === sku.id} onChange={() => {
                        cancelWalletPayment();
                        setSelectedSkuId(sku.id);
                  setSelectionInvalidated(false);
                        setQuantity(normalizePurchaseQuantity(purchaseQuantity, isAnnualPlan ? Math.min(10, sku.maxPurchaseQty) : sku.maxPurchaseQty));
                      }} className="h-4 w-4" style={{ accentColor: accent }} />
                      <span className="flex-1 text-[12px] font-semibold text-gray-800">{sku.name}</span>
                      {isSpainProduct
                        ? <Price value={sku.priceCny} usdtCnyRate={usdtCnyRate} color={theme.price} />
                        : <span className="text-[12px] text-gray-500">¥{sku.priceCny.toFixed(2)}/{sku.unitLabel}</span>}
                    </label>
                  ))}
                </fieldset>
              )}

              <div className="mt-5 flex items-center justify-between">
                <div>
                  <div className="text-[13px] font-bold text-gray-800">
                    {isAnnualPlan ? "每月发货数量" : "购买数量"}
                  </div>
                  <div className="mt-0.5 text-[11px] text-gray-400">
                    {isAnnualPlan ? `每月1–${maxQuantity}份，每份1${selectedSku.unitLabel}` : `单笔最多 ${maxQuantity}${selectedSku.unitLabel}`}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setQuantity(Math.max(1, purchaseQuantity - 1))}
                    disabled={checkoutBusy || purchaseQuantity <= 1}
                    className="flex h-8 w-8 items-center justify-center rounded-[4px] border border-gray-200 text-gray-600 disabled:text-gray-300"
                    aria-label={isAnnualPlan ? "减少每月份数" : "减少购买数量"}
                  >
                    <Minus size={15} />
                  </button>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={maxQuantity}
                    step={1}
                    aria-label={isAnnualPlan ? "每月发货份数" : "购买数量"}
                    value={purchaseQuantity}
                    onChange={event => setQuantity(normalizePurchaseQuantity(event.target.value, maxQuantity))}
                    className="h-8 w-12 rounded-lg border border-gray-200 bg-white text-center text-[16px] font-extrabold text-gray-900 outline-none"
                  />
                  <button
                    onClick={() => setQuantity(Math.min(maxQuantity, purchaseQuantity + 1))}
                    disabled={checkoutBusy || purchaseQuantity >= maxQuantity}
                    className="flex h-8 w-8 items-center justify-center rounded-[4px] border"
                    style={{ borderColor: accent, color: accent }}
                    aria-label={isAnnualPlan ? "增加每月份数" : "增加购买数量"}
                  >
                    <Plus size={15} />
                  </button>
                </div>
              </div>

              {isAnnualPlan && (
                <div className="mt-4 rounded-xl border px-4 py-3 text-[12px] leading-6" style={{ borderColor: theme.border, background: theme.surfaceMuted }}>
                  <div className="font-extrabold" style={{ color: accent }}>全年计划 · 连续12个月</div>
                  <div className="text-gray-700">每月 {purchaseQuantity} 份 × 12 个月 · 全年总 {totalQuantity} 份</div>
                  <div className="text-gray-600">单份 ¥{selectedSku.priceCny.toFixed(2)} · 每月 ¥{monthlyPrice.toFixed(2)}</div>
                  <div className="font-semibold text-gray-800">一次支付全年合计 {benefits.displayQuote ? `¥${payableTotalCny.toFixed(2)}` : "待优惠报价"}</div>
                  <p className="mt-1 text-[11px] text-gray-500">按月发货，非一次发完。全年计划单独下单，不加入普通购物车，不与其他商品合单。</p>
                  <p className="text-[11px] text-gray-500">优惠只核销一次，全年实付按整数分摊至12期，可能存在几分钱尾差，以订单为准。</p>
                  {annualPaymentBlocked && <p role="status" className="mt-2 font-bold text-amber-700">{ANNUAL_PREVIEW_NOTICE}</p>}
                </div>
              )}

              <div
                className="mt-4 rounded-xl px-4 py-3"
                style={{ background: theme.canvas }}
              >
                <div className="border-b border-gray-200 pb-3">
                  <div className="mb-2 text-[12px] font-semibold text-gray-600">
                    {isAnnualPlan ? "全年应付合计（一次支付）" : "应付金额"}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="min-w-0 rounded-lg bg-white px-2.5 py-2">
                      <div className="text-[10px] text-gray-400">USDT</div>
                      <div
                        className="mt-0.5 whitespace-nowrap text-[14px] font-extrabold"
                        style={{ color: theme.price }}
                      >
                        {benefits.displayQuote && Number.isFinite(usdtCnyRate) ? totalPriceU.toFixed(2) : "--"} U
                      </div>
                    </div>
                    <div className="min-w-0 rounded-lg bg-white px-2.5 py-2 text-right">
                      <div className="text-[10px] text-gray-400">人民币</div>
                      <div className="mt-0.5 whitespace-nowrap text-[14px] font-extrabold text-gray-800">
                        {benefits.displayQuote ? `${isAnnualPlan ? "" : "≈ "}¥${payableTotalCny.toFixed(2)}` : "--"}
                      </div>
                    </div>
                  </div>
                  <MibanBenefitsQuoteSummary benefits={benefits} originalCny={totalPrice} accent={accent} />
                </div>
                <div className="pt-3">
                  <MibanWalletAvailableSummary payment={walletPayment} disabled={checkoutBusy} accent={accent} />
                </div>
              </div>

              <div className="mt-4 overflow-hidden rounded-xl border border-gray-200">
                <div className="flex items-center justify-between border-b border-gray-100 bg-gray-50 px-4 py-2.5">
                  <span className="text-[12px] font-bold text-gray-600">
                    收货信息
                  </span>
                  {savedAddresses && savedAddresses.length > 0 && (
                    <button
                      onClick={() => setShowAddressPicker(value => !value)}
                      className="flex items-center gap-1 text-[12px] font-semibold"
                      style={{ color: accent }}
                    >
                      <BookMarked size={13} />
                      从地址簿选择
                    </button>
                  )}
                </div>
                {showAddressPicker && (
                  <div className="border-b border-gray-100">
                    <AddressBook
                      mode="select"
                      onSelect={address => {
                        setReceiverName(address.name);
                        setReceiverPhone(address.phone);
                        setReceiverProvince(address.province);
                        setReceiverCity(address.city);
                        setReceiverDistrict(address.district ?? "");
                        setReceiverDetail(address.detail);
                        setShowAddressPicker(false);
                      }}
                    />
                  </div>
                )}
                <div className="flex items-center gap-3 border-b border-gray-100 px-4 py-3">
                  <User size={14} className="text-gray-300" />
                  <input
                    value={receiverName}
                    onChange={event => setReceiverName(event.target.value)}
                    placeholder="收货人姓名"
                    className="min-w-0 flex-1 bg-transparent text-[14px] outline-none"
                  />
                </div>
                <div className="flex items-center gap-3 border-b border-gray-100 px-4 py-3">
                  <Phone size={14} className="text-gray-300" />
                  <input
                    type="tel"
                    value={receiverPhone}
                    onChange={event => setReceiverPhone(event.target.value)}
                    placeholder="手机号"
                    className="min-w-0 flex-1 bg-transparent text-[14px] outline-none"
                  />
                </div>
                {(receiverPhone || checkoutAttempted) && receiverPhoneError && (
                  <p role="alert" className="px-4 py-2 text-[12px] text-red-500">{receiverPhoneError}</p>
                )}
                <div className="space-y-2 border-b border-gray-100 px-4 py-3">
                  <div className="flex items-center gap-2">
                    <MapPin size={14} className="text-gray-300" />
                    <span className="text-[12px] text-gray-400">收货地址</span>
                  </div>
                  <select
                    value={receiverProvince}
                    onChange={event => {
                      setReceiverProvince(event.target.value);
                      setReceiverCity("");
                      setReceiverDistrict("");
                    }}
                    className="w-full rounded-lg border border-gray-100 bg-white px-3 py-2 text-[13px] outline-none"
                  >
                    <option value="">选择省/直辖市/自治区</option>
                    {withCurrentRegionOption(provinces, receiverProvince).map(province => (
                      <option key={province} value={province}>
                        {province}
                      </option>
                    ))}
                  </select>
                  {!isMunicipality && (
                    <select
                      value={receiverCity}
                      disabled={!receiverProvince}
                      onChange={event => {
                        setReceiverCity(event.target.value);
                        setReceiverDistrict("");
                      }}
                      className="w-full rounded-lg border border-gray-100 bg-white px-3 py-2 text-[13px] outline-none disabled:opacity-40"
                    >
                      <option value="">选择市/地区</option>
                      {withCurrentRegionOption(getCities(receiverProvince), receiverCity).map(city => (
                        <option key={city} value={city}>
                          {city}
                        </option>
                      ))}
                    </select>
                  )}
                  <select
                    value={receiverDistrict}
                    disabled={!isMunicipality && !receiverCity}
                    onChange={event => setReceiverDistrict(event.target.value)}
                    className="w-full rounded-lg border border-gray-100 bg-white px-3 py-2 text-[13px] outline-none disabled:opacity-40"
                  >
                    <option value="">选择区/县（可选）</option>
                    {withCurrentRegionOption(
                      getDistricts(receiverProvince, effectiveReceiverCity),
                      receiverDistrict
                    ).map(district => (
                      <option key={district} value={district}>
                        {district}
                      </option>
                    ))}
                  </select>
                  <input
                    value={receiverDetail}
                    onChange={event => setReceiverDetail(event.target.value)}
                    placeholder="详细地址（街道、楼号、门牌号等）"
                    className="w-full rounded-lg border border-gray-100 bg-white px-3 py-2 text-[13px] outline-none"
                  />
                </div>
                <div className="border-b border-gray-100 px-4 py-3">
                  <label className="text-[12px] font-semibold text-gray-500">
                    顾客备注{" "}
                    <span className="font-normal text-gray-400">（选填）</span>
                  </label>
                  <textarea
                    value={userNote}
                    onChange={event =>
                      setUserNote(event.target.value.slice(0, 500))
                    }
                    placeholder="如有配送或商品备注请填写"
                    rows={2}
                    maxLength={500}
                    className="mt-2 w-full resize-none rounded-lg bg-gray-50 px-3 py-2.5 text-[13px] leading-5 outline-none"
                  />
                </div>
                {currentProduct.orderPolicy.allowAddressBook && (
                  <button
                    onClick={() => setSaveToBook(value => !value)}
                    className="flex w-full items-center gap-2.5 px-4 py-3 text-left"
                  >
                    <span
                      className="flex h-4 w-4 items-center justify-center rounded border-2"
                      style={{
                        borderColor: saveToBook ? accent : "#DDD",
                        background: saveToBook ? accent : "transparent",
                      }}
                    >
                      {saveToBook && (
                        <Check
                          size={11}
                          className="text-white"
                          strokeWidth={3}
                        />
                      )}
                    </span>
                    <span
                      className="text-[12px]"
                      style={{ color: saveToBook ? accent : "#777" }}
                    >
                      保存到地址簿
                    </span>
                  </button>
                )}
              </div>
              <MibanProductShippingConfirmation products={[currentProduct]} acknowledged={shippingPolicyAcknowledged} onAcknowledgedChange={setShippingPolicyAcknowledged} disabled={checkoutBusy} accent={accent} className="mt-4 rounded-2xl border border-gray-100 bg-white p-4 text-gray-500" error={receiverProvince ? shippingError : null} />
              <MibanInvoiceRequestForm userId={user?.id}
                draft={invoiceDraft}
                onChange={next => {
                  if (checkoutBusy || submissionGuardRef.current) return;
                  setInvoiceDraft(next);
                  setInvoiceErrors({});
                }}
                errors={invoiceErrors}
                disabled={checkoutBusy}
                accent={accent}
                className="mt-4"
              />
              </fieldset>
            </div>
            <div
              className="border-t border-gray-100 px-5 py-3"
              style={{
                paddingBottom: "calc(12px + env(safe-area-inset-bottom, 0px))",
              }}
            >
              <button
                onClick={handleOpenWalletPayment}
                disabled={checkoutBusy || !benefits.ready || !isOnSale || !!shippingError || annualPlanUnavailable}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl text-[15px] font-extrabold text-white disabled:bg-gray-300"
                style={{
                  background: !checkoutBusy && benefits.ready && !annualPlanUnavailable ? accent : undefined,
                }}
              >
                {annualPaymentBlocked
                  ? "查看全年报价（预览不可付款）"
                  : !hasAvailablePaymentWallet
                  ? "查看钱包余额"
                  : `去支付 · ${paymentSummary}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {showWalletPayment &&
        isCheckoutPage &&
        !orderSuccess &&
        !isPreviewProduct && (
          <div
            data-miban-checkout="true"
            className="fixed inset-0 z-[80] flex items-end justify-center bg-black/45"
            onClick={cancelWalletPayment}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="limited-wallet-title"
              className="max-h-[90dvh] w-full overflow-y-auto rounded-t-3xl bg-white px-5 pb-5 pt-3 shadow-2xl"
              style={{
                maxWidth: 480,
                paddingBottom: "calc(20px + env(safe-area-inset-bottom, 0px))",
              }}
              onClick={event => event.stopPropagation()}
            >
              <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-gray-200" />
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 id="limited-wallet-title" className="text-[19px] font-extrabold text-gray-900">
                    {isAnnualPlan ? "全年计划 · 钱包支付" : "钱包支付"}
                  </h2>
                  <p className="mt-1 text-[12px] text-gray-400">
                    确认付款金额、收货信息和发票，无误后支付
                  </p>
                </div>
                <button
                  type="button"
                  onClick={cancelWalletPayment}
                  disabled={orderPending}
                  aria-label="返回确认订单"
                  className="rounded-lg px-2 py-1 text-[13px] text-gray-500 disabled:opacity-40"
                >
                  返回修改
                </button>
              </div>

              <MibanCheckoutPaymentAmount totalCny={payableTotalCny} usdtCnyRate={usdtCnyRate} accent={theme.price} background={theme.surfaceMuted} label={isAnnualPlan ? "一次支付全年合计" : "本次应付"}>
                <MibanBenefitsQuoteSummary benefits={benefits} originalCny={totalPrice} accent={accent} />
                <MibanPaymentConfirmation payment={walletPayment} disabled={checkoutBusy} accent={accent} />
              </MibanCheckoutPaymentAmount>

              {hasAfGiftItem && (
                <MibanAfGiftCheckoutNotice
                  className="mt-4"
                  payableCny={payableTotalCny}
                  usdtCnyRate={usdtCnyRate}
                  actionLabel="先去52号账本看看"
                  onOpenLedger={() => window.open(
                    "/ledger/52/crypto-prediction?tab=contract&miban=1",
                    "_blank",
                    "noopener,noreferrer"
                  )}
                />
              )}

              {annualPaymentBlocked && (
                <p role="status" className="mt-4 rounded-xl bg-amber-50 px-3 py-3 text-[12px] font-bold leading-5 text-amber-800">{ANNUAL_PREVIEW_NOTICE}。本预览不会提交全年计划或普通付款订单。</p>
              )}
              <MibanCheckoutConfirmationDetails
                items={[{ name: currentProduct.detail.title, image: checkoutProductImage, specification: `${selectedSku.name} · ${selectedSku.netContentText}`, quantity: isAnnualPlan ? `每月 ${purchaseQuantity} 份，共 ${totalQuantity} 份` : `${purchaseQuantity}${selectedSku.unitLabel}` }]}
                deliverySchedule={isAnnualPlan ? "每月发货，共 12 个月，非一次发完" : undefined}
                receiverName={receiverName}
                receiverPhone={normalizeMibanReceiverPhone(receiverPhone)}
                receiverAddress={receiverAddress}
                invoiceDraft={invoiceDraft}
                userNote={userNote}
              />
              <MibanArchitectureD36AddressConfirmation name={receiverName} phone={normalizeMibanReceiverPhone(receiverPhone)} address={receiverAddress} confirmed={d36AddressConfirmed} onChange={setD36AddressConfirmed} />
              <MibanProductShippingConfirmation products={[currentProduct]} acknowledged={shippingPolicyAcknowledged} accent={accent} className="mt-4 text-gray-500" error={shippingError} />
              {!d36AddressConfirmed && <p className="mt-3 text-center text-[11px] font-semibold text-[#B5122A]">请先勾选上方“我已完整核对收货信息”，再点击确认支付</p>}
              <button
                type="button"
                onClick={handleConfirmWalletPayment}
                disabled={!combinedPaymentAvailable || !isOnSale || !!shippingError || checkoutBusy || annualPaymentBlocked || annualPlanUnavailable}
                className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 break-all rounded-xl px-3 py-3 text-[13px] font-extrabold text-white disabled:bg-gray-300"
                style={{
                  background: combinedPaymentAvailable && !checkoutBusy && !annualPaymentBlocked && !annualPlanUnavailable ? accent : undefined,
                }}
              >
                {annualPaymentBlocked ? ANNUAL_PREVIEW_NOTICE : checkoutBusy ? (
                  <>
                    <Loader2 size={17} className="animate-spin" />
                    {preparingPayment ? "正在核验报价" : "支付中"}
                  </>
                ) : (
                  `确认支付 · ${paymentSummary}`
                )}
              </button>
            </div>
          </div>
        )}

      {orderSuccess && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 px-6">
          <div
            className="max-h-[88vh] w-full overflow-y-auto rounded-3xl bg-white p-5"
            style={{ maxWidth: 360 }}
          >
            <div
              ref={orderReceiptRef}
              className="rounded-2xl bg-white text-left"
            >
              <div className="border-b border-gray-100 pb-4 text-center">
                <div
                  className="mx-auto flex h-12 w-12 items-center justify-center rounded-full"
                  style={{
                    background: theme.surfaceMuted,
                    color: accent,
                  }}
                >
                  <Check size={25} strokeWidth={3} />
                </div>
                <h2 className="mt-3 text-[19px] font-extrabold text-gray-900">
                  {orderSuccess.annual ? "全年计划已支付" : "订单已提交"}
                </h2>
                <p className="mt-1.5 text-[12px] leading-relaxed text-gray-500">
                  {orderSuccess.annual
                    ? `已生成${orderSuccess.annual.orderCount}期订单，连续${orderSuccess.annual.subscriptionMonths}个月按月发货，非一次发完`
                    : "工作人员将核对订单并安排后续处理"}
                </p>
              </div>

              <div className="space-y-3 py-4 text-[12px] leading-relaxed">
                <div
                  className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5"
                  style={{ background: theme.surfaceMuted }}
                >
                  <span className="shrink-0 text-gray-500">订单编号</span>
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate font-mono text-[15px] font-extrabold tracking-[0.08em] text-gray-800">
                      {orderSuccess.orderNo}
                    </span>
                    <button
                      type="button"
                      data-card-export-hide="true"
                      onClick={() =>
                        copyToClipboard(orderSuccess.orderNo, "订单编号已复制")
                      }
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white"
                      style={{ color: accent }}
                      aria-label="复制订单编号"
                      title="复制订单编号"
                    >
                      <Copy size={14} />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-[72px_1fr] gap-x-2 gap-y-2">
                  <span className="text-gray-400">下单时间</span>
                  <span className="text-right font-medium text-gray-700">
                    {formatOrderReceiptTime(orderSuccess.createdAt)}
                  </span>
                  <span className="text-gray-400">商品</span>
                  <span className="text-right font-semibold text-gray-800">
                    {currentProduct.detail.title}
                  </span>
                  <span className="text-gray-400">规格</span>
                  <span className="text-right font-medium text-gray-700">
                    {selectedSku.name}
                  </span>
                  {orderSuccess.annual && (
                    <>
                      <span className="text-gray-400">购买计划</span>
                      <span className="text-right font-semibold text-gray-800">全年计划</span>
                      <span className="text-gray-400">每月发货</span>
                      <span className="text-right font-medium text-gray-700">{orderSuccess.annual.monthlyQuantity}份 × {orderSuccess.annual.subscriptionMonths}个月</span>
                      <span className="text-gray-400">每期实付</span>
                      <span className="text-right font-medium text-gray-700">见下方12期实际分摊金额</span>
                    </>
                  )}
                  <span className="text-gray-400">{orderSuccess.annual ? "全年总数量" : "购买数量"}</span>
                  <span className="text-right font-medium text-gray-700">
                    {orderSuccess.quantity}
                    {orderSuccess.annual ? "份" : orderSuccess.unitLabel}
                  </span>
                  <span className="text-gray-400">{orderSuccess.annual ? "全年已支付" : "应付金额"}</span>
                  <span
                    className="text-right font-extrabold"
                    style={{ color: theme.price }}
                  >
                    ¥{orderSuccess.totalCny.toFixed(2)}
                  </span>
                  <span className="text-gray-400">付款方式</span>
                  <span className="min-w-0 break-all text-right font-medium text-gray-700">
                    {orderSuccess.walletPayments.length ? formatMibanPaymentSummary(orderSuccess.walletPayments) : "实际付款明细待核对，请查看订单"}
                  </span>
                </div>
                {orderSuccess.annual && (
                  <div className="border-t border-dashed border-gray-200 pt-3">
                    <div className="mb-2 font-bold text-gray-700">12期按月发货安排</div>
                    <p className="mb-2 text-[10px] text-gray-400">以下订单号和计划发货日期来自实际接口回执。</p>
                    <div className="space-y-2">
                      {orderSuccess.annual.orderNos.map((orderNo, index) => (
                        <div key={orderNo} className="rounded-lg bg-gray-50 px-2.5 py-2 text-[11px] leading-5">
                          <div className="font-semibold text-gray-700">第{index + 1}期 · {orderNo}</div>
                          <div className="text-gray-700">本期实付 ¥{orderSuccess.annual!.periodTotalsCny[index].toFixed(2)}</div>
                          <div className="text-gray-500">计划发货：{orderSuccess.annual!.scheduledShipDates[index]}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                <div className="border-t border-dashed border-gray-200 pt-3">
                  <div className="mb-1 text-gray-400">收货信息</div>
                  <div className="font-medium text-gray-700">
                    {receiverName.trim()}　{receiverPhone.trim()}
                  </div>
                  <div className="mt-1 break-all text-gray-600">
                    {receiverAddress}
                  </div>
                  {userNote.trim() && (
                    <div className="mt-2 break-all text-gray-500">
                      顾客备注：{userNote.trim()}
                    </div>
                  )}
                </div>
              </div>
              <div className="border-t border-gray-100 pt-3 text-center text-[10px] text-gray-400">
                米伴精选 · 订单凭证
              </div>
            </div>
            {hasAfGiftItem && (
              <MibanAfGiftCheckoutNotice
                className="mt-4 text-left"
                actionLabel="去52号账本查看米单"
                onOpenLedger={() => {
                  navigate("/ledger/52/crypto-prediction?tab=contract&miban=1");
                }}
              />
            )}
            <div
              data-card-export-hide="true"
              className="mt-4 grid grid-cols-2 gap-2"
            >
              <button
                type="button"
                onClick={() =>
                  copyToClipboard(getOrderDetailText(), "订单详情已复制")
                }
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-gray-200 text-[12px] font-bold text-gray-600"
              >
                <Copy size={14} />
                复制订单详情
              </button>
              <div className="flex w-full [&>button]:h-10 [&>button]:w-full [&>button]:gap-1.5 [&>button]:rounded-xl [&>button]:text-[12px] [&>button]:font-bold">
                <OrderCardImageDownload
                  targetRef={orderReceiptRef}
                  currentUser={user}
                  orderNo={orderSuccess.orderNo}
                  color={accent}
                  outerPadding={12}
                  captureFullContent
                  fullContentHorizontalBleed={0}
                  fullContentBottomPadding={12}
                  exportBackground="#F6F8F5"
                  watermarkMode="time-only"
                  watermarkOpacity={0.04}
                  filenamePrefix="米伴订单详情"
                  previewTitle="订单详情图片预览"
                  previewHint="高清 PNG，保存或分享前可确认全部订单内容"
                  buttonLabel="保存订单图片"
                />
              </div>
            </div>
            <Link
              href="/p/proj_hzxm2t/my-orders"
              className="mt-3 flex h-11 items-center justify-center rounded-xl text-[14px] font-bold text-white"
              style={{ background: accent }}
            >
              查看我的订单
            </Link>
            <button
              onClick={() => {
                setOrderSuccess(null);
                navigate(detailPath);
              }}
              className="mt-3 text-[13px] text-gray-400"
            >
              继续浏览
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
