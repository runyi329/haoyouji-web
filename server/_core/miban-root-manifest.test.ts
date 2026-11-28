import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { buildMibanRootManifest } from "../../scripts/miban-root-manifest";
import { d08Hash, d08ParseDdl } from "../miban-architecture-d08-inspector";
import { D07_AUTH_DDL } from "../miban-architecture-d07-schema";

describe("root approved source-derived deployment manifest", () => {
  it("actually composes canonical device/version DDL, retains unknown legacy schema and source hashes", async () => {
    const manifest = await buildMibanRootManifest(process.cwd());
    for (const ddl of D07_AUTH_DDL) {
      const canonical = d08ParseDdl(ddl, "server/miban-architecture-d07-schema.ts");
      expect(manifest.tables.find(table => table.name === canonical.name)).toEqual(canonical);
    }
    expect(manifest.sourceHashes["server/miban-architecture-d07-schema.ts"]).toBe(d08Hash(readFileSync("server/miban-architecture-d07-schema.ts", "utf8")));
    expect(manifest.unresolved).toContain("miban_aftersale_requests:legacy_schema_not_in_canonical_sources");
    const { hash, ...body } = manifest; expect(hash).toBe(d08Hash(body));
  });
  it("approved resource order-nullability is part of actual column and CREATE metadata, not fake order zero", async () => {
    const manifest = await buildMibanRootManifest(process.cwd());
    for (const name of ["miban_operation_outbox", "miban_operation_inbox"]) {
      const table = manifest.tables.find(table => table.name === name)!;
      expect(table.columns.find(column => column.name === "order_id")?.nullable).toBe(true);
      if (table.ddl) expect(d08ParseDdl(table.ddl, table.source).columns.find(column => column.name === "order_id")?.nullable).toBe(true);
    }
  });
  it("CLI accepts only explicit approved nullable drift, re-verifies and refuses unknown metadata before any DDL", () => {
    const tool = readFileSync("scripts/miban-architecture-d08-tool.ts", "utf8");
    expect(tool).toContain("--execute-d34-nullable-approved");
    expect(tool).toContain("JSON.stringify({ ...actual, nullable: true }) === JSON.stringify(expected)");
    expect(tool.indexOf("D08_METADATA_UNKNOWN_NO_DDL")).toBeLessThan(tool.indexOf("await db.execute(statement)"));
    expect(tool).toContain("D08_D34_NULLABLE_NOT_VERIFIED");
    expect(tool).not.toContain("dotenv");
  });
});
