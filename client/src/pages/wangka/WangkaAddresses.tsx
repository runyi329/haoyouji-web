import { useLocation } from "wouter";
import { PageShell, TopBar } from "./WangkaUi";
import { WK, wkPath } from "./wangka-theme";
import AddressBook from "../miban/AddressBook";

/**
 * 收货地址管理直接复用米伴的地址簿组件与 address.* 接口，
 * 两个商城共用 miban_addresses 数据，用户在任一边维护的地址都能直接用于旺咔下单。
 */
export function WangkaAddressesPage() {
  const [, navigate] = useLocation();
  return (
    <PageShell className="pb-10">
      <TopBar title="收货地址" back={() => navigate(wkPath("/me"))} />
      <main className="px-4 pt-3">
        <div className="mb-3 rounded-2xl px-4 py-3 text-[11px] leading-5" style={{ background: WK.accentSoft, color: "#2F776B" }}>
          地址簿与米伴商城共用，在这里新增、编辑或设为默认地址后，下单时会自动带入。
        </div>
        <AddressBook mode="manage" />
      </main>
    </PageShell>
  );
}
