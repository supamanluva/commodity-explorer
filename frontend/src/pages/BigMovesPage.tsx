import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ChoiceGroup, EmptyState, ErrorState, LoadingState, PageHeader, Panel, SelectField } from '../components/UI';
import { getShock } from '../data';
import { assetBySymbol, formatPercent, formatSigned, moveUnit } from '../format';
import { useAsync } from '../hooks';
import type { Asset, Meta, ShockResponse, ShockStat } from '../types';

type Direction = 'up' | 'down';
type StatsByAsset = Record<string, ShockStat | undefined>;

const sizeLabel = (id: string): string => id === 'rare' ? 'Rare (top 1%)' : `${id}%`;

function valueWithUnit(value: number | null | undefined, unit: string): string {
  return value == null ? '—' : `${formatSigned(value)}${unit}`;
}

function StatTable({ assets, stats, ariaLabel }: {
  assets: Asset[];
  stats: StatsByAsset;
  ariaLabel: string;
}) {
  return (
    <div className="table-scroll">
      <table className="shock-table" aria-label={ariaLabel}>
        <thead>
          <tr>
            <th>Asset</th>
            <th className="numeric">Average move</th>
            <th className="numeric">Normal average</th>
            <th className="numeric">Share up</th>
            <th className="numeric">Normal share up</th>
            <th className="numeric">p-value</th>
            <th className="numeric">n</th>
          </tr>
        </thead>
        <tbody>
          {assets.map((asset) => {
            const stat = stats[asset.symbol];
            const unit = moveUnit(asset);
            return (
              <tr key={asset.symbol} className={!stat ? 'unavailable-row' : ''}>
                <th>{asset.symbol}<span className="asset-name-cell">{asset.name}</span></th>
                <td className="numeric">{valueWithUnit(stat?.mean, unit)}</td>
                <td className="numeric">{valueWithUnit(stat?.baseline_mean, unit)}</td>
                <td className="numeric">{stat?.share_up == null ? '—' : formatPercent(stat.share_up)}</td>
                <td className="numeric">{stat?.baseline_share_up == null ? '—' : formatPercent(stat.baseline_share_up)}</td>
                <td className="numeric">{stat?.p_value == null ? '—' : stat.p_value.toFixed(4)}</td>
                <td className="numeric">
                  {!stat ? <span className="missing-cases" title="Asset omitted: fewer than 10 responses">Not enough cases</span> : stat.n == null ? '—' : (
                    <span className={stat.n < 10 ? 'small-sample' : ''}>
                      {stat.n}{stat.n < 10 && <small>Small sample</small>}
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function BigMovesPage({ meta }: { meta: Meta }) {
  const params = useParams();
  const selectedAsset = params.symbol ?? meta.assets[0]?.symbol ?? '';
  return <BigMovesContent key={selectedAsset} meta={meta} selectedAsset={selectedAsset} />;
}

function BigMovesContent({ meta, selectedAsset }: { meta: Meta; selectedAsset: string }) {
  const navigate = useNavigate();
  const selectedInfo = assetBySymbol(meta, selectedAsset);
  const valid = Boolean(selectedInfo);
  const [direction, setDirection] = useState<Direction>('up');
  const [size, setSize] = useState<string | null>(null);
  const { data, error, loading, retry } = useAsync(() =>
    valid ? getShock(selectedAsset) : Promise.resolve(null), [selectedAsset, valid]);

  const automaticSize = data
    ? data.levels.find((item) => item[direction])?.id ?? data.levels[0]?.id ?? ''
    : '';
  const effectiveSize = size ?? automaticSize;
  const level = data?.levels.find((item) => item.id === effectiveSize);
  const shockDays = level?.[direction] ?? null;
  const otherAssets = meta.assets.filter((asset) => asset.symbol !== selectedAsset);

  const sameDayStats: StatsByAsset = {};
  const responses: Record<string, ShockResponse> = shockDays?.responses ?? {};
  for (const asset of otherAssets) {
    sameDayStats[asset.symbol] = responses[asset.symbol]?.same_day;
  }

  const options = (data?.levels ?? []).map((item) => ({ value: item.id, label: sizeLabel(item.id) }));
  const currentSizeLabel = sizeLabel(effectiveSize);
  const unit = selectedInfo ? moveUnit(selectedInfo) : '';
  const thresholdValue = shockDays ? Number(shockDays.threshold.toFixed(4)).toString() : '';
  const thresholdText = shockDays && selectedInfo
    ? direction === 'up'
      ? `Daily move ≥ ${thresholdValue}${unit}`
      : `Daily move ≤ −${thresholdValue}${unit}`
    : '';
  const periodList = data?.periods ?? [];

  return (
    <>
      <PageHeader eyebrow="Relationship explorer" title="Big moves">
        <p>
          When one asset makes a big move, what do the others do? Choose an asset and a size to see what they did on the same
          day and in the days afterwards, compared with ordinary periods.
        </p>
      </PageHeader>

      <Panel className="shock-controls-panel">
        <div className="shock-controls">
          <SelectField
            label="Asset"
            value={valid ? selectedAsset : ''}
            options={[
              ...(!valid ? [{ value: '', label: 'Choose asset' }] : []),
              ...meta.assets.map((asset) => ({ value: asset.symbol, label: `${asset.symbol} · ${asset.name}` })),
            ]}
            onChange={(symbol) => navigate(`/big-moves/${symbol}`)}
          />
          <ChoiceGroup
            label="Direction"
            value={direction}
            options={[
              { value: 'up', label: 'Up' },
              { value: 'down', label: 'Down' },
            ]}
            onChange={(value) => setDirection(value as Direction)}
          />
          {data && options.length > 0 && (
            <ChoiceGroup label="Move size" value={effectiveSize} options={options} onChange={setSize} />
          )}
        </div>
      </Panel>

      <div className="caution-note" role="note">
        <strong>Main historical pattern: links are strong on the same day and vanish afterwards.</strong>
        <span>In the project’s out-of-time check on the largest 2% of days (2000–2013 versus 2014 onward), later direction relative to average matched the earlier direction 88–90% of the time on the same day, versus 47–51% one, five, and 30 days later — close to a coin flip.</span>
      </div>

      {!valid ? (
        <EmptyState title="Choose an asset">Select one of the assets in the dataset to load its big-move study.</EmptyState>
      ) : loading ? (
        <LoadingState label={`Loading big-move history for ${selectedAsset}`} />
      ) : error || !data ? (
        <ErrorState message={error ?? 'Big-move data is unavailable for this asset.'} retry={retry} />
      ) : !shockDays || !selectedInfo ? (
        <EmptyState title="This size and direction is not available">
          There is no {currentSizeLabel} {direction} study for {selectedAsset}. Choose another size or direction; rare moves are available for difference-return assets such as yield series.
        </EmptyState>
      ) : (
        <>
          <section aria-label="Same-day responses">
            <Panel
              title={`Same day — ${selectedAsset} ${direction === 'up' ? 'up' : 'down'} days, ${currentSizeLabel}`}
              description={`${thresholdText} · ${shockDays.n} shock days · Responses are close-to-close moves on that same day.`}
            >
              <div className="shock-summary" aria-label="Selected shock summary">
                <div><span>Move threshold</span><strong>{thresholdText}</strong></div>
                <div><span>Shock days</span><strong>{shockDays.n}</strong></div>
                <div><span>History span</span><strong>{shockDays.dates[0] ?? '—'} to {shockDays.dates.at(-1) ?? '—'}</strong></div>
              </div>
              <StatTable assets={otherAssets} stats={sameDayStats} ariaLabel={`Same-day responses to ${selectedAsset}`} />
              <p className="panel-footnote">“Normal” values are each asset’s average move and share of up days over its full history. Same-day results show moving together and cannot be used to predict.</p>

              <details className="period-details">
                <summary>Same-day stability by period (mean, share up, and n)</summary>
                <div className="table-scroll">
                  <table className="period-table" aria-label="Same-day results by period">
                    <thead>
                      <tr>
                        <th>Asset</th>
                        {periodList.map((period) => <th key={period}>{period}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {otherAssets.map((asset) => {
                        const response = responses[asset.symbol];
                        return (
                          <tr key={asset.symbol}>
                            <th>{asset.symbol}</th>
                            {periodList.map((period, index) => {
                              const result = response?.by_period[index];
                              return (
                                <td key={period}>
                                  {!response ? (
                                    <span className="missing-cases" title="Asset omitted: fewer than 10 responses">Not enough cases</span>
                                  ) : !result ? <span className="missing-cases">Fewer than 5 cases</span> : (
                                    <div className="period-value">
                                      <strong>{valueWithUnit(result.mean, moveUnit(asset))}</strong>
                                      <small>{result.share_up == null ? 'Up —' : `Up ${formatPercent(result.share_up)}`} · n = {result.n}</small>
                                    </div>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </details>
            </Panel>
          </section>

          <section className="afterwards-section" aria-labelledby="afterwards-title">
            <h2 id="afterwards-title">Afterwards — from the shock-day close</h2>
            <p className="afterwards-intro">Each horizon starts at the close on the shock day and measures close-to-close movement over that number of trading days.</p>
            <div className="afterwards-warning" role="note">
              <strong>Afterwards results are not reliable for prediction.</strong>
              <span>They describe historical averages after selected moves. Small p-values occur by chance across thousands of combinations, and later direction often returns to coin-flip rates.</span>
            </div>

            {meta.horizons.map((horizon) => {
              const stats: StatsByAsset = {};
              for (const asset of otherAssets) {
                stats[asset.symbol] = responses[asset.symbol]?.after[String(horizon)];
              }
              return (
                <Panel
                  key={horizon}
                  title={`${horizon} ${horizon === 1 ? 'day' : 'days'} afterwards`}
                  description={`Move from the shock-day close to ${horizon} ${horizon === 1 ? 'trading day' : 'trading days'} later, next to each asset’s normal ${horizon}-day figure.`}
                >
                  <StatTable assets={otherAssets} stats={stats} ariaLabel={`Responses ${horizon} days after ${selectedAsset}`} />
                </Panel>
              );
            })}
          </section>

          <Panel className="method-note" title="How to read these numbers">
            <p><strong>Sizes:</strong> 3% and 5% select moves of at least that size in the chosen direction. Rare selects the largest 1% of the asset’s own days in that direction, with its exact cutoff in the summary. Difference-return assets offer only Rare because percentage size cutoffs do not apply to point changes.</p>
            <p><strong>Units:</strong> % for percent-return assets and percentage points (pp) for difference-return assets. Moves are close to close, so overnight movement is part of the next day’s figure.</p>
            <p><strong>p-values:</strong> These estimate how often sliding the shock days along the calendar produces a result at least as far from average. There are thousands of combinations, so about 5% fall below 0.05 by chance. Missing rows or cells mean there are not enough cases for a reliable figure.</p>
          </Panel>
        </>
      )}
    </>
  );
}
