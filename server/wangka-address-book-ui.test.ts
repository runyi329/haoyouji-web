import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getD35ReadState } from "../shared/miban-architecture-d35-read-state";
import { canUseAddressForSelection } from "../shared/miban-address-selection";

const source = (file: string) => readFileSync(new URL(file, import.meta.url), "utf8");

describe("Wangka address book selection", () => {
  it("keeps verified addresses selectable while a background refresh is running or after it fails", () => {
    const ready = getD35ReadState({ data: [{ id: 1 }], dataUpdatedAt: 1 }, false);
    const refreshing = getD35ReadState({ data: [{ id: 1 }], dataUpdatedAt: 1, isFetching: true }, false);
    const stale = getD35ReadState({ data: [{ id: 1 }], dataUpdatedAt: 1, isError: true }, false);
    const empty = getD35ReadState({ data: [], dataUpdatedAt: 1 }, true);
    const loading = getD35ReadState({ isLoading: true });
    const failed = getD35ReadState({ isError: true });

    expect(canUseAddressForSelection(ready)).toBe(true);
    expect(canUseAddressForSelection(refreshing)).toBe(true);
    expect(canUseAddressForSelection(stale)).toBe(true);
    expect(canUseAddressForSelection(empty)).toBe(true);
    expect(canUseAddressForSelection(loading)).toBe(false);
    expect(canUseAddressForSelection(failed)).toBe(false);
  });

  it("shows a clean frequently-used-address entry without a saved-address count", () => {
    const checkout = source("../client/src/pages/wangka/WangkaCartPage.tsx");
    expect(checkout).not.toContain("与米伴共用地址簿");
    expect(checkout).not.toContain("与米伴共用");
    expect(checkout).not.toContain("更换地址");
    expect(checkout).toContain("常用地址");
    expect(checkout).toContain("点击地址即可用于本单");
    expect(checkout).toContain("selectedId={selectedAddress?.id}");
    expect(checkout).toContain("showSelectHeading={false}");
    expect(checkout).toContain("showSelectHint={false}");
    expect(checkout).toContain('aria-label="常用地址"');
  });

  it("marks the current address and keeps verified cards usable during refresh", () => {
    const addressBook = source("../client/src/pages/miban/AddressBook.tsx");
    expect(addressBook).toContain("canUseAddressForSelection");
    expect(addressBook).toContain("const canRenderList = mode === \"select\" ? canSelect : addressState.canUseForAction");
    expect(addressBook).toContain("aria-pressed={selectable ? Boolean(selected) : undefined}");
    expect(addressBook).toContain("当前使用");
  });

  it("does not repeat the shared-address-book wording on the Wangka address page", () => {
    const addresses = source("../client/src/pages/wangka/WangkaAddresses.tsx");
    expect(addresses).not.toContain("与米伴商城共用");
    expect(addresses).toContain("下单时会自动带入");
  });

  it("sorts saved addresses by the most recent Wangka order usage", () => {
    const router = source("../server/miban.ts");
    expect(router).toContain("wangka_orders");
    expect(router).toContain("receiver_address_id = a.id");
    expect(router).toContain("AS last_used_at");
    expect(router).toContain("ORDER BY (last_used_at IS NULL) ASC, last_used_at DESC");
  });

  it("offers add, edit, delete and default actions while selecting an address", () => {
    const addressBook = source("../client/src/pages/miban/AddressBook.tsx");
    expect(addressBook).toContain("新增地址");
    expect(addressBook).toContain("编辑");
    expect(addressBook).toContain("删除");
    expect(addressBook).toContain("设为默认");
    expect(addressBook).toContain("最近使用");
    expect(addressBook).toContain("recentlyUsed");
  });

  it("removes the shared-address-book wording from the Wangka profile page", () => {
    const profile = source("../client/src/pages/wangka/WangkaMe.tsx");
    expect(profile).not.toContain("与米伴共用地址簿");
    expect(profile).toContain("新增、编辑或删除常用地址");
  });

  it("preselects the most recently used address on the Wangka checkout page", () => {
    const checkout = source("../client/src/pages/wangka/WangkaCartPage.tsx");
    expect(checkout).toContain("addressList[0]");
    expect(checkout).not.toContain("Number(address.is_default) === 1");
  });
});
