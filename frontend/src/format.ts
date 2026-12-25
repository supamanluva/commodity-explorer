import type { Asset, Meta } from './types';

function rounded(value: number, digits: number): number {
  const result = Number(value.toFixed(digits));
  return Object.is(result, -0) ? 0 : result;
}

export const formatCorrelation = (value: number | null | undefined): string =>
  value == null ? 'No data' : formatNumber(value, 3);

export const formatNumber = (value: number | null | undefined, digits = 2): string =>
  value == null ? '—' : rounded(value, digits).toFixed(digits);

export const formatSigned = (value: number | null | undefined, digits = 2): string => {
  if (value == null) return '—';
  const result = rounded(value, digits);
  return `${result > 0 ? '+' : ''}${result.toFixed(digits)}`;
};

export const assetDigits = (asset: Pick<Asset, 'symbol' | 'return_type'>): number =>
  asset.return_type === 'diff' || asset.symbol === 'DXY' ? 3 : 2;

export const formatMove = (value: number | null | undefined, asset: Asset): string =>
  value == null ? '—' : `${formatSigned(value, assetDigits(asset))}${moveUnit(asset)}`;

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
