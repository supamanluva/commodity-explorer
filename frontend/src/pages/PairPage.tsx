import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { EChartsCoreOption } from 'echarts/core';
import { Chart } from '../components/Chart';
import { ChoiceGroup, EmptyState, ErrorState, LoadingState, PageHeader, Panel, SelectField } from '../components/UI';
import { baseChartOption, chartPalette, timeZoom, tooltipOption, valueAxis } from '../chartOptions';
import { getEvents, getLeadLag, getPrice, getRolling } from '../data';
import { assetBySymbol, assetDigits, formatCorrelation, formatNumber } from '../format';
import { useAsync } from '../hooks';
import { useTheme } from '../theme';
import type { Events, LeadLag, LeadLagStat, MarketEvent, Meta, PriceSeries, RollingSeries } from '../types';

const eventColors = ['#b46a21', '#3479a6', '#a64b62', '#53846c', '#8064a2', '#8a8f2a', '#c23b3b', '#2b9aa0', '#5d54a4'];

type PairData = [RollingSeries, PriceSeries, PriceSeries, LeadLag, Events];

function leadLagStat(data: LeadLag, leader: string, follower: string, lag: number): LeadLagStat | undefined {
  return data.pairs.find((pair) => pair.leader === leader && pair.follower === follower)?.by_lag[String(lag)];
}

function eventMarkLines(events: MarketEvent[], meta: Meta, selected: Set<string>) {
  return events
    .filter((event) => selected.has(event.type))
    .map((event) => ({
      name: `${event.date} · ${event.label}`,
      xAxis: event.date,
      lineStyle: {
        color: eventColors[Math.max(0, meta.event_types.findIndex((type) => type.id === event.type)) % eventColors.length],
        type: 'dashed',
        width: 1,
        opacity: 0.7,
      },
    }));
}

export function PairPage({ meta }: { meta: Meta }) {
  const params = useParams();
  const navigate = useNavigate();
  const assetA = params.assetA ?? '';
  const assetB = params.assetB ?? '';
  const valid = assetA !== assetB && Boolean(assetBySymbol(meta, assetA) && assetBySymbol(meta, assetB));
  const { data, error, loading, retry } = useAsync<PairData | null>(() => {
    if (!valid) return Promise.resolve(null);
    return Promise.all([
      getRolling(meta, assetA, assetB),
      getPrice(assetA),
      getPrice(assetB),
      getLeadLag(),
      getEvents(),
    ]);
  }, [meta, assetA, assetB, valid]);
  const [window, setWindow] = useState(String(meta.windows[0] ?? ''));
  const [selectedTypes, setSelectedTypes] = useState<Set<string>>(() => new Set());
  const [rollingReset, setRollingReset] = useState(0);
  const [priceReset, setPriceReset] = useState(0);
  const { theme } = useTheme();

  const rollingOption = useMemo<EChartsCoreOption | null>(() => {
    if (!data) return null;
    const [rolling] = data;
    const values = rolling.windows[window];
    if (!values) return null;
    const colors = chartPalette(theme);
    const filteredEvents = eventMarkLines(data[4].events, meta, selectedTypes);
    return {
      ...baseChartOption(theme),
      grid: { left: 58, right: 24, top: 28, bottom: 82 },
      legend: { show: false },
      tooltip: {
        ...tooltipOption(theme),
        trigger: 'axis',
        formatter: (params: unknown) => {
          const first = (params as { seriesType?: string; data?: [string, number | null] }[])[0];
          return first?.seriesType === 'line'
            ? `${first.data?.[0] ?? ''}<br/><strong>${window}-day correlation: ${formatCorrelation(first.data?.[1])}</strong>`
            : '';
        },
      },
      xAxis: {
        type: 'time',
        axisLine: { lineStyle: { color: colors.axis } },
        axisLabel: { color: colors.muted, hideOverlap: true },
        splitLine: { show: false },
      },
      yAxis: { ...valueAxis(theme, 'Correlation'), min: -1, max: 1 },
      dataZoom: timeZoom(),
      series: [{
        name: `${window} trading days`,
        type: 'line',
        showSymbol: false,
        connectNulls: false,
        lineStyle: { color: colors.accent, width: 2 },
        itemStyle: { color: colors.accent },
        data: rolling.dates.map((date, index) => [date, values[index]]),
        markLine: {
          silent: false,
          symbol: 'none',
          label: { show: false },
          data: [
            { yAxis: 0, lineStyle: { color: colors.axis, type: 'solid', opacity: 0.6 } },
            ...filteredEvents,
          ],
          tooltip: {
            formatter: (params: unknown) => (params as { name?: string }).name ?? '',
          },
        },
      }],
    };
  }, [data, window, selectedTypes, meta, theme]);

  const priceOption = useMemo<EChartsCoreOption | null>(() => {
    if (!data) return null;
    const [, priceA, priceB] = data;
    if (!priceA.close.length || !priceB.close.length) return null;
    const colors = chartPalette(theme);
    const assetInfoA = assetBySymbol(meta, assetA);
    const assetInfoB = assetBySymbol(meta, assetB);
    const pricesByDateA = new Map(priceA.dates.map((date, index) => [date, priceA.close[index]]));
    const pricesByDateB = new Map(priceB.dates.map((date, index) => [date, priceB.close[index]]));
    const sharedDates = priceA.dates.filter((date) => pricesByDateB.has(date));
    if (!sharedDates.length) return null;
    const firstSharedDate = sharedDates[0];
    const baseA = pricesByDateA.get(firstSharedDate)!;
    const baseB = pricesByDateB.get(firstSharedDate)!;
    const indexedA = sharedDates.map((date) => {
      const close = pricesByDateA.get(date)!;
      return [date, (close / baseA) * 100, close];
    });
    const indexedB = sharedDates.map((date) => {
      const close = pricesByDateB.get(date)!;
      return [date, (close / baseB) * 100, close];
    });
    return {
      ...baseChartOption(theme),
      grid: { left: 62, right: 24, top: 50, bottom: 82 },
      legend: { top: 4, textStyle: { color: colors.text } },
      tooltip: {
        ...tooltipOption(theme),
        trigger: 'axis',
        formatter: (params: unknown) => {
          const items = params as { seriesName: string; data: [string, number, number] }[];
          if (!items.length) return '';
          return `${items[0].data[0]}${items.map((item) => {
            const info = item.seriesName === assetA ? assetInfoA : assetInfoB;
            return `<br/><strong>${item.seriesName}</strong>: ${formatNumber(item.data[1])} indexed<br/><span style="opacity:.7">Close ${formatNumber(item.data[2], info && assetDigits(info) === 3 ? 3 : 4)} ${info?.unit ?? ''}</span>`;
          }).join('')}`;
        },
      },
      xAxis: {
        type: 'time',
        axisLine: { lineStyle: { color: colors.axis } },
        axisLabel: { color: colors.muted, hideOverlap: true },
        splitLine: { show: false },
      },
      yAxis: valueAxis(theme, 'Index (shared start = 100)'),
      dataZoom: timeZoom(),
      series: [
        {
          name: assetA,
          type: 'line',
          showSymbol: false,
          connectNulls: false,
          data: indexedA,
          lineStyle: { color: colors.accent, width: 2 },
          itemStyle: { color: colors.accent },
          markLine: {
            silent: false,
            symbol: 'none',
            label: { show: false },
            data: eventMarkLines(data[4].events, meta, selectedTypes),
            tooltip: { formatter: (params: unknown) => (params as { name?: string }).name ?? '' },
          },
        },
        {
          name: assetB,
          type: 'line',
          showSymbol: false,
          connectNulls: false,
          data: indexedB,
          lineStyle: { color: colors.second, width: 2 },
          itemStyle: { color: colors.second },
        },
      ],
    };
  }, [data, assetA, assetB, selectedTypes, meta, theme]);

  const assetOptions = meta.assets.map((asset) => ({ value: asset.symbol, label: `${asset.symbol} · ${asset.name}` }));
  const firstSelectOptions = [
    ...(!valid ? [{ value: '', label: 'Choose first asset' }] : []),
    ...assetOptions.filter((option) => option.value !== assetB),
  ];
  const secondSelectOptions = [
    ...(!valid ? [{ value: '', label: 'Choose second asset' }] : []),
    ...assetOptions.filter((option) => option.value !== assetA),
  ];

  return (
    <>
      <PageHeader eyebrow="Pair view" title={valid ? `${assetA} and ${assetB}` : 'Choose two assets'}>
        <p>
          Compare the relationship between daily returns with each asset’s indexed price history.
          Event markers provide historical context around the selected dates.
        </p>
      </PageHeader>

      <Panel className="pair-controls-panel">
        <div className="pair-controls">
          <SelectField
            label="First asset"
            value={valid ? assetA : ''}
            options={firstSelectOptions}
            onChange={(value) => navigate(`/pair/${value}/${assetB}`)}
          />
          <button
            type="button"
            className="swap-button"
            onClick={() => navigate(`/pair/${assetB}/${assetA}`)}
            aria-label="Swap assets"
            disabled={!valid}
          >⇄</button>
          <SelectField
            label="Second asset"
            value={valid ? assetB : ''}
            options={secondSelectOptions}
            onChange={(value) => navigate(`/pair/${assetA}/${value}`)}
          />
        </div>
      </Panel>

      {!valid ? (
        <EmptyState title="Select two different assets">Use the asset selectors to open a valid pair.</EmptyState>
      ) : loading ? (
        <LoadingState label={`Loading ${assetA} and ${assetB}`} />
      ) : error || !data ? (
        <ErrorState message={error ?? 'Pair data is unavailable.'} retry={retry} />
      ) : (
        <>
          <Panel
            title="Rolling return correlation"
            description="Weekly observations. Gaps indicate an incomplete window or insufficient overlapping history. Drag the range or use the mouse wheel to zoom."
            action={
              <div className="inline-controls">
                <ChoiceGroup
                  label="Rolling window"
                  value={window}
                  options={meta.windows.map((days) => ({ value: String(days), label: `${days}d` }))}
                  onChange={setWindow}
                />
                <button type="button" className="text-button" onClick={() => setRollingReset((value) => value + 1)}>Reset zoom</button>
              </div>
            }
          >
            {rollingOption ? (
              <Chart key={`${assetA}-${assetB}-${rollingReset}`} option={rollingOption} ariaLabel={`Rolling correlation for ${assetA} and ${assetB}`} />
            ) : (
              <EmptyState title="No rolling series for this window">Choose another configured window.</EmptyState>
            )}
          </Panel>

          <Panel
            title="Indexed price history"
            description="Both series start at 100 on the first date where both have a closing price. Prices stay as quoted, so futures switch-day jumps can appear here even when excluded from correlations and other return statistics."
            action={<button type="button" className="text-button" onClick={() => setPriceReset((value) => value + 1)}>Reset zoom</button>}
          >
            {priceOption ? (
              <Chart key={`${assetA}-${assetB}-${priceReset}`} option={priceOption} height={410} ariaLabel={`Indexed price history for ${assetA} and ${assetB}`} />
            ) : (
              <EmptyState title="Price history unavailable">The selected assets have no closing prices to display.</EmptyState>
            )}
            <fieldset className="event-filters">
              <legend>Event markers</legend>
              {meta.event_types.map((type, index) => (
                <label key={type.id} style={{ '--event-color': eventColors[index % eventColors.length] } as React.CSSProperties}>
                  <input
                    type="checkbox"
                    checked={selectedTypes.has(type.id)}
                    onChange={() => setSelectedTypes((current) => {
                      const next = new Set(current);
                      if (next.has(type.id)) next.delete(type.id); else next.add(type.id);
                      return next;
                    })}
                  />
                  <span className="event-dot" aria-hidden="true" />
                  {type.label}
                </label>
              ))}
            </fieldset>
          </Panel>

          <Panel
            title="Lead-lag in both directions"
            description="Correlation between the leader’s return on day t and the follower’s return t + lag. Values are expected to be small."
          >
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th rowSpan={2}>Lag</th>
                    <th colSpan={3}>{assetA} → {assetB}</th>
                    <th colSpan={3}>{assetB} → {assetA}</th>
                  </tr>
                  <tr>
                    <th>Corr.</th><th>p-value</th><th>n</th>
                    <th>Corr.</th><th>p-value</th><th>n</th>
                  </tr>
                </thead>
                <tbody>
                  {meta.lags.map((lag) => {
                    const forward = leadLagStat(data[3], assetA, assetB, lag);
                    const reverse = leadLagStat(data[3], assetB, assetA, lag);
                    return (
                      <tr key={lag}>
                        <th>{lag} {lag === 1 ? 'day' : 'days'}</th>
                        {[forward, reverse].flatMap((stat, direction) => [
                          <td key={`${direction}-corr`} className="numeric">{formatCorrelation(stat?.corr)}</td>,
                          <td key={`${direction}-p`} className="numeric">{stat ? stat.p_value.toFixed(4) : '—'}</td>,
                          <td key={`${direction}-n`} className="numeric">{stat?.n ?? '—'}</td>,
                        ])}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Panel>
        </>
      )}
    </>
  );
}
