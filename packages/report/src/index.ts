import ExcelJS from 'exceljs';
import { z } from 'zod';
import type { ReportSnapshot, ReportCell } from '@scoreprediction/domain';
const snapshotSchema = z.object({
  reportDate: z.iso.date(),
  timezone: z.string(),
  generatedAt: z.iso.datetime(),
  snapshotVersion: z.string(),
  tables: z
    .array(
      z.object({
        name: z.enum([
          'Summary',
          'Matches',
          'Bets',
          'Player Settlement',
          'Exposure',
          'Sync Errors',
        ]),
        headers: z.array(z.string()),
        rows: z.array(
          z.array(z.union([z.string(), z.number(), z.boolean(), z.null()])),
        ),
      }),
    )
    .length(6),
});
function csvCell(v: ReportCell) {
  let text = v === null ? '' : String(v);
  if (
    /^-?[0-9]{16,}$/.test(text) ||
    (/^[\s]*[=+@-]/.test(text) && !/^-[0-9]+$/.test(text))
  )
    text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}
export function reportCSV(input: unknown) {
  const snapshot = snapshotSchema.parse(input);
  return Buffer.from(
    '\uFEFF' +
      snapshot.tables
        .flatMap((t) => [
          [t.name].map(csvCell).join(','),
          t.headers.map(csvCell).join(','),
          ...t.rows.map((r) => r.map(csvCell).join(',')),
          '',
        ])
        .join('\r\n'),
    'utf8',
  );
}
export async function reportXLSX(input: unknown) {
  const snapshot = snapshotSchema.parse(input) as ReportSnapshot;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'ScorePrediction';
  workbook.created = new Date(snapshot.generatedAt);
  for (const table of snapshot.tables) {
    const sheet = workbook.addWorksheet(table.name, {
      views: [{ state: 'frozen', ySplit: 1 }],
    });
    sheet.addRow(table.headers);
    sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    sheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF163A35' },
    };
    for (const row of table.rows)
      sheet.addRow(
        row.map((v) =>
          typeof v === 'string' &&
          /^-?\d+$/.test(v) &&
          v.replace('-', '').length <= 15
            ? Number(v)
            : v,
        ),
      );
    sheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: Math.max(1, sheet.rowCount), column: table.headers.length },
    };
    sheet.columns.forEach((col, i) => {
      col.width = Math.min(42, Math.max(18, table.headers[i]!.length + 3));
      col.numFmt = '#,##0';
    });
    if (table.name === 'Summary')
      sheet.eachRow((row) => {
        if (row.getCell(1).value === 'winRate') row.getCell(2).numFmt = '0.00%';
      });
  }
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
export async function generateDailyReport(
  input: unknown,
  format: 'xlsx' | 'csv',
) {
  const csv = reportCSV(input);
  return { file: format === 'csv' ? csv : await reportXLSX(input), csv };
}
