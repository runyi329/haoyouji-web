export type StockCheckupSectionId = 'trend' | 'valuation' | 'financial' | 'events' | 'risk';
export type StockCheckupDataStatus = 'ready' | 'partial' | 'missing' | 'stale' | 'unavailable';
export type StockCheckupSeverity = 'neutral' | 'attention' | 'risk' | 'pending';

export interface StockCheckupEvidence {
  id: string;
  section: StockCheckupSectionId;
  label: string;
  value: string;
  numericValue: number | null;
  unit: string | null;
  date: string | null;
  period: string | null;
  source: string;
  sourceUrl: string;
  detail: string;
  severity: StockCheckupSeverity;
}

export interface StockCheckupSection {
  id: StockCheckupSectionId;
  title: string;
  status: StockCheckupDataStatus;
  summary: string;
  evidence: StockCheckupEvidence[];
}

export interface StockCheckupReport {
  id: string;
  tsCode: string;
  name: string;
  industry: string | null;
  generatedAt: string;
  marketDate: string | null;
  informationAsOf: string;
  methodVersion: string;
  dataVersion: string;
  sections: StockCheckupSection[];
  summary: { attention: string[]; risk: string[]; pending: string[] };
  analysis: { state: 'rules' | 'ai' | 'unavailable'; message: string; model: string | null };
  warnings: string[];
}

export interface StockCheckupJob {
  jobId: string;
  status: 'queued' | 'reading' | 'calculating' | 'analysing' | 'completed' | 'failed';
  message: string;
  report: StockCheckupReport | null;
  error: string | null;
}
