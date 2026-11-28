import { vi } from "vitest";
import { mibanLimitedProducts } from "../shared/miban-limited-products";
import { getResolvedMibanLimitedProducts } from "./miban-product-basics";
/** Compatibility runner only: old fixtures predate both catalog reads and dispute tables.
 * Dedicated phase1 tests cover the real catalog and actual D guard separately. */
vi.mock("./db", () => ({
  getDbConnection: vi.fn(() => { throw new Error("REAL DB FORBIDDEN"); }),
  getDbTransactionConnection: vi.fn(() => { throw new Error("REAL DB FORBIDDEN"); }),
  getActiveZidingLoginBlock: vi.fn(async () => null), setCurrentIsGuest: vi.fn(),
}));
// The old new Function AST harness omitted B's newly required catalog argument.
// Supply the real reader at the test's global boundary, never change createOrder or assertions.
vi.stubGlobal("getResolvedMibanLimitedProducts", getResolvedMibanLimitedProducts);
vi.mock("./miban-aftersale", () => ({ assertMibanOrderNoOpenAftersale: vi.fn(async () => undefined) }));
vi.mock("./miban-product-basics", async importOriginal => {
  const actual = await importOriginal<typeof import("./miban-product-basics")>();
  return { ...actual, getResolvedMibanLimitedProducts: async (...args: Parameters<typeof actual.getResolvedMibanLimitedProducts>) => {
    try { return await actual.getResolvedMibanLimitedProducts(...args); }
    catch (error) {
      // Only the old in-memory fixture's explicit unhandled SELECT, never database errors.
      if (error instanceof Error && /^Unhandled mock SQL: SELECT product_key,version,override_json FROM miban_product_basics/.test(error.message))
        return structuredClone(mibanLimitedProducts);
      throw error;
    }
  } };
});
