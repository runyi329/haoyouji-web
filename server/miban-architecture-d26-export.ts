import { z } from "zod";
import { statementDetailSchema, type StatementDTO, type StatementProjection } from "../shared/miban-settlement-statements";
import { d26StatementTables, d26StatementCsv, D26_TEXT_IMPORT_GUIDANCE } from "../shared/miban-architecture-d26-export";

export const d26StatementExportSchema = statementDetailSchema.extend({ format: z.enum(["csv", "xlsx"]).default("csv") }).strict();
/** All worksheet cells are actual string cells, not formulas or formatted numeric values. */
export async function d26StatementXlsx(dto: StatementDTO, current: readonly StatementProjection[] = []): Promise<Uint8Array> {
  const { default: ExcelJS } = await import("exceljs");
  const book = new ExcelJS.Workbook();
  for (const table of d26StatementTables(dto, current)) {
    const sheet = book.addWorksheet(table.name);
    for (const row of table.rows) {
      if (row.some(value => String(value).length > 32767)) throw new Error("XLSX单元格证据超出文本长度限制，请使用CSV；不会截断证据");
      sheet.addRow(row.map(value => String(value)));
    }
    sheet.eachRow(row => row.eachCell({ includeEmpty: true }, cell => {
      cell.value = String(cell.value ?? "");
      cell.numFmt = "@";
      cell.alignment = { vertical: "top", wrapText: true };
    }));
    sheet.getRow(1).font = { bold: true };
    sheet.columns.forEach(column => { column.width = 30; });
    sheet.views = [{ state: "frozen", ySplit: 1 }];
  }
  return new Uint8Array(await book.xlsx.writeBuffer());
}
/** Called only with the existing service's same-executor locked DTO/projections. Owns no DB/DDL/auth. */
export async function d26StatementExport(dto: StatementDTO, current: readonly StatementProjection[], format: "csv" | "xlsx") {
  const filename = `supplier-${dto.supplierId}-statement-${dto.id}-r${dto.revision}.${format}`;
  const meta = { filename, format, revision: dto.revision, contentHash: dto.contentHash, sourceCurrent: dto.sourceCurrent, label: dto.label, importInstructions: D26_TEXT_IMPORT_GUIDANCE };
  if (format === "xlsx") return { ...meta, csv: "", xlsxBase64: Buffer.from(await d26StatementXlsx(dto, current)).toString("base64"), mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" };
  return { ...meta, csv: d26StatementCsv(dto, current), xlsxBase64: null, mime: "text/csv;charset=utf-8" };
}
