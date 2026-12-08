export type ReportCell = string | number | boolean | null;
export interface ReportTable {
  name:
    | 'Summary'
    | 'Matches'
    | 'Bets'
    | 'Player Settlement'
    | 'Exposure'
    | 'Sync Errors';
  headers: string[];
  rows: ReportCell[][];
}
export interface ReportSnapshot {
  reportDate: string;
  timezone: string;
  generatedAt: string;
  snapshotVersion: string;
  tables: ReportTable[];
}
