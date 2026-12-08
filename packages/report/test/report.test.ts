import { expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import { reportCSV, reportXLSX } from '../src/index.js';
const names = [
  'Summary',
  'Matches',
  'Bets',
  'Player Settlement',
  'Exposure',
  'Sync Errors',
];
const snapshot = {
  reportDate: '2026-12-07',
  timezone: 'Asia/Ho_Chi_Minh',
  generatedAt: '2026-12-07T12:00:00Z',
  snapshotVersion: 'test',
  tables: names.map((name) => ({
    name,
    headers: ['Name', 'Coins'],
    rows: [
      ['=HYPERLINK("bad")', '9223372036854775807'],
      ['Payout', '730'],
    ],
  })),
};
it('creates a readable six-sheet XLSX, preserves Int64 precision and never treats user text as a formula', async () => {
  const buffer = await reportXLSX(snapshot);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(Uint8Array.from(buffer).buffer);
  expect(wb.worksheets.map((w) => w.name)).toEqual(names);
  expect(wb.worksheets[0]!.getCell('B2').value).toBe('9223372036854775807');
  expect(wb.worksheets[0]!.getCell('B3').value).toBe(730);
  expect(wb.worksheets[0]!.getCell('A2').type).toBe(ExcelJS.ValueType.String);
});
it('includes every sheet in CSV fallback and neutralizes formula injection', () => {
  const csv = reportCSV(snapshot).toString('utf8');
  expect(csv).toContain("'=HYPERLINK");
  for (const name of names) expect(csv).toContain(name);
  expect(csv).toContain('9223372036854775807');
});
