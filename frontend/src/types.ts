export type ReturnType = 'pct' | 'diff';

export interface Asset {
  symbol: string;
  name: string;
  category: string;
  unit: string;
  return_type: ReturnType;
  source: string;
  first_date: string;
  last_date: string;
}

export interface Category {
  id: string;
  label: string;
}

export interface EventType {
  id: string;
  label: string;
  description: string;
}

export interface Meta {
  schema_version: number;
  generated_at: string;
  synthetic: boolean;
  assets: Asset[];
  categories: Category[];
  windows: number[];
  lags: number[];
  horizons: number[];
  path_offsets: { from: number; to: number };
  event_types: EventType[];
}

export interface PriceSeries {
  symbol: string;
  dates: string[];
  close: number[];
}

export interface CorrelationMatrix {
  start: string;
  end: string;
  values: (number | null)[][];
}

export interface Correlations {
  symbols: string[];
  matrices: Record<string, CorrelationMatrix>;
}

export interface RollingSeries {
  a: string;
  b: string;
  dates: string[];
  windows: Record<string, (number | null)[]>;
}

export interface LeadLagStat {
  corr: number;
  p_value: number;
  n: number;
}

export interface LeadLagPair {
  leader: string;
  follower: string;
  by_lag: Record<string, LeadLagStat>;
}

export interface LeadLag {
  lags: number[];
  pairs: LeadLagPair[];
}

export interface MarketEvent {
  id: string;
  type: string;
  date: string;
  label: string;
  source: string;
}

export interface Events {
  events: MarketEvent[];
}

export interface HorizonStudy {
  mean: number;
  median: number;
  share_up: number;
  n: number;
  baseline_mean: number;
}

export interface EventAssetStudy {
  horizons: Record<string, HorizonStudy>;
  path: { offsets: number[]; mean: number[] };
}

export interface EventTypeStudy {
  n_events: number;
  assets: Record<string, EventAssetStudy>;
}

export interface EventStudies {
  types: Record<string, EventTypeStudy>;
}
