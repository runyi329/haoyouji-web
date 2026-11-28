import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { D07_AUTH_DDL } from "../server/miban-architecture-d07-schema";
import { MIBAN_D34_EXISTING_TABLE_MIGRATION } from "../drizzle/miban-architecture-d34-schema";
import { buildD08Manifest, d08Hash, d08ParseDdl, type D08Manifest } from "../server/miban-architecture-d08-inspector";

/** Root-owned deployment composition. D08's legacy miban-only discovery excludes
 * the approved authentication tables; derive them from D07's canonical DDL, never
 * hand-maintain a second schema. NULL changes come from D34's reviewed export. */
export async function buildMibanRootManifest(root: string): Promise<D08Manifest> {
  const original = await buildD08Manifest(root);
  const tables = original.tables.slice(), sourceHashes = { ...original.sourceHashes };
  const authSource = "server/miban-architecture-d07-schema.ts";
  sourceHashes[authSource] = d08Hash(await readFile(join(root, authSource), "utf8"));
  for (const ddl of D07_AUTH_DDL) {
    const derived = d08ParseDdl(ddl, authSource);
    if (tables.some(table => table.name === derived.name)) throw new Error("D08 root auth table owner duplicated");
    tables.push(derived);
  }
  const migrationSource = "drizzle/miban-architecture-d34-schema.ts";
  sourceHashes[migrationSource] = d08Hash(await readFile(join(root, migrationSource), "utf8"));
  for (const statement of MIBAN_D34_EXISTING_TABLE_MIGRATION) {
    const match = statement.match(/^ALTER TABLE (miban_operation_outbox|miban_operation_inbox) MODIFY order_id INT NULL$/);
    if (!match) throw new Error("D08 root unexpected NULL migration");
    const table = tables.find(table => table.name === match[1]);
    const column = table?.columns.find(column => column.name === "order_id");
    if (!table || !column || column.type !== "int") throw new Error("D08 root notification canonical structure absent");
    column.nullable = true;
    if (table.ddl) table.ddl = table.ddl.replace(/\border_id\s+INT\s+NOT NULL\b/i, "order_id INT NULL");
  }
  const body = { format: 1 as const, tables: tables.sort((a,b) => a.name.localeCompare(b.name)), sourceHashes, unresolved: original.unresolved.slice() };
  return { ...body, hash: d08Hash(body) };
}
