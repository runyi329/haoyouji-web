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

  it("shows a clear change-address entry and the number of saved addresses", () => {
    const checkout = source("../client/src/pages/wangka/WangkaCartPage.tsx");
    expect(checkout).not.toContain("与米伴共用地址簿");
    expect(checkout).toContain("更换地址 · ${addressList.length} 个");
    expect(checkout).toContain("已保存 ${addressList.length} 个地址，点击即可用于本单");
    expect(checkout).toContain("selectedId={selectedAddress?.id}");
    expect(checkout).toContain("showSelectHeading={false}");
    expect(checkout).toContain("showSelectHint={false}");
    expect(checkout).toContain('aria-label="更换收货地址"');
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
});
