import type {
  Correlations,
  Events,
  EventStudies,
  LeadLag,
  Meta,
  PriceSeries,
  RollingSeries,
  ShockFile,
} from './types';

const dataBase = (import.meta.env.VITE_DATA_BASE || '/data').replace(/\/+$/, '');
const cache = new Map<string, Promise<unknown>>();

function fetchJson<T>(file: string): Promise<T> {
  const cached = cache.get(file);
  if (cached) return cached as Promise<T>;

  const request = fetch(`${dataBase}/${file}`)
    .then(async (response) => {
      if (!response.ok) {
        throw new Error(`Could not load ${file} (HTTP ${response.status}).`);
      }
      try {
        return (await response.json()) as T;
      } catch {
        throw new Error(`The file ${file} is not valid JSON.`);
      }
    })
    .catch((error: unknown) => {
      cache.delete(file);
      throw error;
    });

  cache.set(file, request);
  return request;
}

export function getMeta(): Promise<Meta> {
  return fetchJson<Meta>('meta.json');
}

export function getCorrelations(): Promise<Correlations> {
  return fetchJson<Correlations>('correlations.json');
}

export function getLeadLag(): Promise<LeadLag> {
  return fetchJson<LeadLag>('leadlag.json');
}

export function getEvents(): Promise<Events> {
  return fetchJson<Events>('events.json');
}

export function getEventStudies(): Promise<EventStudies> {
  return fetchJson<EventStudies>('event_studies.json');
}

export function getPrice(symbol: string): Promise<PriceSeries> {
  return fetchJson<PriceSeries>(`prices/${symbol}.json`);
}

export function canonicalPair(meta: Meta, first: string, second: string): [string, string] {
  const order = new Map(meta.assets.map((asset, index) => [asset.symbol, index]));
  return (order.get(first) ?? 0) <= (order.get(second) ?? 0)
    ? [first, second]
    : [second, first];
}

export function getRolling(meta: Meta, first: string, second: string): Promise<RollingSeries> {
  const [a, b] = canonicalPair(meta, first, second);
  return fetchJson<RollingSeries>(`rolling/${a}__${b}.json`);
}

export function getShock(symbol: string): Promise<ShockFile> {
  return fetchJson<ShockFile>(`shocks/${symbol}.json`);
}
