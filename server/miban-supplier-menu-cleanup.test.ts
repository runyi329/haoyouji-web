import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const page = (name: string) =>
  readFileSync(new URL(`../client/src/pages/miban/${name}.tsx`, import.meta.url), "utf8");

const nav = page("NavBar");
const userMenu = nav.slice(nav.indexOf("function UserMenu("), nav.indexOf("function PersonalWalletEntry("));

describe("miban store administration without supplier identities", () => {
  it("removes the supplier workspace and supplier access query from the avatar menu", () => {
    expect(userMenu).not.toContain("供货商中心");
    expect(userMenu).not.toContain("/p/proj_hzxm2t/supplier");
    expect(userMenu).not.toContain("supplierAccess");
    expect(nav).not.toContain("trpc.supplier.access");
  });

  it("keeps the administrator avatar menu focused on customer and platform actions", () => {
    for (const label of ["我的订单", "管理后台", "钱包充值", "扫码邀请", "退出登录"])
      expect(userMenu).toContain(label);
    expect(userMenu).toContain("/p/proj_hzxm2t/my-orders");
    expect(userMenu).not.toContain("物流服务状态");
    expect(userMenu).not.toContain("/p/proj_hzxm2t/admin/logistics");
  });

  it("keeps only the platform logistics shortcut in the administration panel", () => {
    const admin = page("UnifiedAdmin");
    expect(admin).not.toContain("供货商中心");
    expect(admin).not.toContain("/p/proj_hzxm2t/supplier");
    expect(admin).not.toContain("supplierAccess");
    expect(admin).toContain("物流服务状态");
    expect(admin).toContain("/p/proj_hzxm2t/admin/logistics");
    expect(admin).toContain('tab.key === "orders" && isSupplierAdmin');
    expect(admin).not.toContain("min-h-11 min-w-[140px]");
    expect(admin).toContain('label: "门店管理"');
    expect(admin).not.toContain('label: "供货商管理"');
    expect(admin).not.toContain('label: "门店订单"');
    expect(admin.match(/label: "门店管理"/g)).toHaveLength(2);
    expect(admin).not.toMatch(/label: "全订单物流" \}, \{ key: "suppliers"/);
  });

  it("places store management directly after order management", () => {
    const admin = page("UnifiedAdmin");
    expect(admin).toMatch(/label: "订单管理" \},\s+\.\.\.\(isSupplierAdmin \? \[\{ key: "suppliers" as const, label: "门店管理" \}\]/);
    expect(admin).not.toMatch(/label: "团队管理" \},\s+\.\.\.\(isSupplierAdmin \? \[\{ key: "fulfillment" as const, label: "全订单物流" \}, \{ key: "suppliers"/);
  });

  it("retains store management as a platform-admin-only tab with real store profiles", () => {
    const admin = page("UnifiedAdmin");
    expect(admin).toContain('const isSupplierAdmin = validIdentity && user?.role === "super_admin"');
    expect(admin).toContain('activeTab === "suppliers" && isSupplierAdmin && <StoreManagementWorkspace />');
    expect(admin).toContain('["orders", "门店订单"]');
    expect(admin).toContain('useState<"profile" | "orders">("orders")');
    expect(admin.indexOf('["orders", "门店订单"]')).toBeLessThan(admin.indexOf('["profile", "门店资料"]'));
    expect(admin).toContain('import StoreDirectoryPanel from "./StoreDirectoryPanel"');
    expect(admin).toContain("<StoreDirectoryPanel onOpenOrders={(storeKey)");
    expect(admin).toContain("<CommerceOrdersPanel key={orderStoreKey} initialStoreKey={orderStoreKey} />");
    expect(admin).toContain('if (key === "orders") setOrderStoreKey("all");');
    expect(admin).not.toContain("<SupplierAdminPanel />");
    const panel = page("SupplierAdminPanel");
    expect(panel).toContain("门店管理");
    expect(panel).toContain('me.data?.role === "super_admin"');
    expect(panel).not.toContain("supplierApi.access");
    expect(panel).not.toContain("/p/proj_hzxm2t/supplier");
    const directory = page("StoreDirectoryPanel");
    expect(directory).toContain("门店资料");
    expect(directory).toContain("mtrpc.commerce.stores.useQuery");
    expect(directory).toContain("mtrpc.commerce.createStore");
    expect(directory).toContain("ownerName");
    expect(directory).toContain("onOpenOrders(store.storeKey)");
    expect(directory).toContain("STORE_LOGOS");
    expect(directory).toContain("/icons/versions/miban-96.webp");
    expect(directory).toContain("/icons/versions/wangka-96.webp");
    expect(directory).toContain("alt={`${store.name} Logo`}");
    const ordersPanel = page("CommerceOrdersPanel");
    expect(ordersPanel).toContain('const [storeKey, setStoreKey] = useState(initialStoreKey);');
    expect(ordersPanel).toContain('{ key: "all", label: "全部"');
    expect(ordersPanel).toContain('aria-haspopup="listbox"');
    expect(ordersPanel).toContain('placeholder="搜索门店"');
    expect(ordersPanel).toContain('aria-label="搜索订单"');
    expect(ordersPanel).toContain('w-[96px]');
    expect(ordersPanel).toContain('w-[64px]');
    expect(ordersPanel).toContain("appearance-none");
    expect(ordersPanel).not.toContain("全部状态");
    expect(ordersPanel).toContain('placeholder="搜索订单"');
    expect(ordersPanel).not.toContain("按最新下单时间排序");
    expect(ordersPanel).toContain("const STORE_LOGOS");
    expect(ordersPanel).toContain("/icons/versions/miban-96.webp");
    expect(ordersPanel).toContain("/icons/versions/wangka-96.webp");
    expect(ordersPanel).toContain('aria-hidden="true"');
    expect(ordersPanel).toContain("trpc.supplier.adminCatalog.useQuery");
    expect(ordersPanel).toContain("ProductImageContext");
    expect(ordersPanel).toContain('productImages[String(item?.productKey || "")]');
    expect(ordersPanel).toContain('role="listbox"');
    expect(ordersPanel).toContain("filteredStoreTabs.map");
    expect(ordersPanel.indexOf("grid grid-cols-4 gap-1.5")).toBeLessThan(ordersPanel.indexOf('aria-haspopup="listbox"'));
    expect(ordersPanel).not.toContain("统一订单中心");
    expect(ordersPanel).not.toContain("全部门店");
    expect(ordersPanel).not.toContain("刷新中");
    expect(ordersPanel).not.toContain("RefreshCw");
    expect(ordersPanel).not.toContain("正在刷新");
    expect(ordersPanel).not.toContain("全部门店订单汇总到米伴");
    expect(ordersPanel).not.toContain("米伴与旺咔共用商品、钱包与订单主表");
  });

  it("keeps the order management header limited to all and pending orders", () => {
    const admin = page("UnifiedAdmin");
    const ordersPanel = admin.slice(
      admin.indexOf("function OrdersPanel("),
      admin.indexOf("function CatalogPanel(")
    );
    expect(ordersPanel).not.toContain('id="admin-fulfillment"');
    expect(ordersPanel).not.toContain("总金额（不含取消）");
    expect(ordersPanel).not.toContain("打包中");
    expect(ordersPanel).toContain('label: "全部订单"');
    expect(ordersPanel).toContain('label: "待处理"');
    expect(ordersPanel).not.toContain('label: "已确认"');
    expect(ordersPanel).not.toContain('label: "已发货"');
    expect(ordersPanel).not.toContain('label: "已取消"');
    expect(ordersPanel).not.toContain("grid-cols-7");
  });

  it("hides unused advanced tabs while keeping daily administration entries", () => {
    const admin = page("UnifiedAdmin");
    for (const label of [
      "待结算",
      "售后",
      "商家应结",
      "统一待办",
      "站内通知",
      "历史证据核对",
      "运营健康",
      "迁移与发布闸门",
      "账户逐币核对",
    ]) {
      expect(admin).not.toContain(`label: "${label}"`);
    }
    for (const label of [
      "订单管理",
      "门店管理",
      "商品管理",
      "用户管理",
      "活动管理",
      "团队管理",
      "全订单物流",
    ]) {
      expect(admin).toContain(`label: "${label}"`);
    }
  });
});
