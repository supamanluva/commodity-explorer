import type { Asset, Meta } from './types';

export const formatCorrelation = (value: number | null | undefined): string =>
  value == null ? 'No data' : value.toFixed(3);

export const formatNumber = (value: number | null | undefined, digits = 2): string =>
  value == null ? '—' : value.toFixed(digits);

export const formatSigned = (value: number | null | undefined, digits = 2): string =>
  value == null ? '—' : `${value > 0 ? '+' : ''}${value.toFixed(digits)}`;

export const formatPercent = (value: number | null | undefined): string =>
  value == null ? '—' : `${(value * 100).toFixed(0)}%`;

export const formatDateTime = (value: string): string =>
  new Intl.DateTimeFormat('en', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
    timeZoneName: 'short',
  }).format(new Date(value));

export const moveUnit = (asset: Asset): string =>
  asset.return_type === 'pct' ? '%' : ' pp';

export const assetBySymbol = (meta: Meta, symbol: string): Asset | undefined =>
  meta.assets.find((asset) => asset.symbol === symbol);

export const assetLabel = (meta: Meta, symbol: string): string =>
  assetBySymbol(meta, symbol)?.name ?? symbol;
