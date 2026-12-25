import { useMemo, useState } from 'react';
import type { EChartsCoreOption } from 'echarts/core';
import { Chart } from '../components/Chart';
import { ChoiceGroup, EmptyState, ErrorState, LoadingState, PageHeader, Panel, SelectField } from '../components/UI';
import { baseChartOption, categoryAxis, chartPalette, tooltipOption, valueAxis } from '../chartOptions';
import { getEventStudies } from '../data';
import { formatMove, formatPercent } from '../format';
import { useAsync } from '../hooks';
import { useTheme } from '../theme';
import type { Meta } from '../types';

export function EventsPage({ meta }: { meta: Meta }) {
  const { data, error, loading, retry } = useAsync(getEventStudies, []);
  const [eventType, setEventType] = useState(meta.event_types[0]?.id ?? '');
  const [horizon, setHorizon] = useState(String(meta.horizons[0] ?? ''));
  const [selectedAsset, setSelectedAsset] = useState(meta.assets[0]?.symbol ?? '');
  const { theme } = useTheme();
  const typeInfo = meta.event_types.find((type) => type.id === eventType);
  const study = data?.types[eventType];
  const assetOptions = meta.assets.map((asset) => ({ value: asset.symbol, label: `${asset.symbol} · ${asset.name}` }));

  const barOption = useMemo<EChartsCoreOption | null>(() => {
    if (!study) return null;
    const colors = chartPalette(theme);
    const assets = meta.assets.filter((asset) => study.assets[asset.symbol]?.horizons[horizon]);
    if (!assets.length) return null;
    return {
      ...baseChartOption(theme),
      grid: { left: 58, right: 20, top: 54, bottom: 76 },
      legend: { top: 4, textStyle: { color: colors.text } },
      tooltip: {
        ...tooltipOption(theme),
        trigger: 'axis',
        formatter: (params: unknown) => {
          const items = params as { seriesName: string; dataIndex: number; value: number }[];
          if (!items.length) return '';
          const asset = assets[items[0].dataIndex];
          const result = study.assets[asset.symbol].horizons[horizon];
          return `<strong>${asset.symbol} · ${horizon} trading days</strong><br/>Average: ${formatMove(result.mean, asset)}<br/>Median: ${formatMove(result.median, asset)}<br/>Baseline: ${formatMove(result.baseline_mean, asset)}<br/>Share up: ${formatPercent(result.share_up)}<br/>n = ${result.n}${result.n < 10 ? ' · small sample' : ''}`;
        },
      },
      xAxis: categoryAxis(theme, assets.map((asset) => {
        const result = study.assets[asset.symbol].horizons[horizon];
        return `${asset.symbol}${result.n < 10 ? '*' : ''}`;
      }), 45),
      yAxis: valueAxis(theme, 'Move'),
      series: [
        {
          name: 'Event average',
          type: 'bar',
          data: assets.map((asset) => study.assets[asset.symbol].horizons[horizon].mean),
          itemStyle: { color: colors.accent, borderRadius: [3, 3, 0, 0] },
          barMaxWidth: 28,
        },
        {
          name: 'Ordinary-day baseline',
          type: 'bar',
          data: assets.map((asset) => study.assets[asset.symbol].horizons[horizon].baseline_mean),
          itemStyle: { color: colors.second, borderRadius: [3, 3, 0, 0] },
          barMaxWidth: 28,
        },
      ],
    };
  }, [study, meta, horizon, theme]);

  const selectedStudy = study?.assets[selectedAsset];
  const selectedInfo = meta.assets.find((asset) => asset.symbol === selectedAsset);
  const pathOption = useMemo<EChartsCoreOption | null>(() => {
    if (!selectedStudy || !selectedInfo) return null;
    const colors = chartPalette(theme);
    return {
      ...baseChartOption(theme),
      grid: { left: 64, right: 24, top: 32, bottom: 56 },
      tooltip: {
        ...tooltipOption(theme),
        trigger: 'axis',
        formatter: (params: unknown) => {
          const first = (params as { data: [number, number] }[])[0];
          return first ? `Offset ${first.data[0]} trading days<br/><strong>Average move: ${formatMove(first.data[1], selectedInfo)}</strong>` : '';
        },
      },
      xAxis: {
        type: 'value',
        min: meta.path_offsets.from,
        max: meta.path_offsets.to,
        interval: 5,
        name: 'Trading-day offset',
        nameLocation: 'middle',
        nameGap: 32,
        nameTextStyle: { color: colors.muted },
        axisLine: { lineStyle: { color: colors.axis } },
        axisLabel: { color: colors.muted },
        splitLine: { show: false },
      },
      yAxis: valueAxis(theme, `Average move${selectedInfo.return_type === 'pct' ? ' (%)' : ' (pp)'}`),
      series: [{
        name: selectedAsset,
        type: 'line',
        showSymbol: false,
        data: selectedStudy.path.offsets.map((offset, index) => [offset, selectedStudy.path.mean[index]]),
        lineStyle: { color: colors.accent, width: 2.5 },
        itemStyle: { color: colors.accent },
        markLine: {
          silent: true,
          symbol: 'none',
          label: { show: false },
          data: [
            { name: 'Event reference', xAxis: 0, lineStyle: { color: colors.second, type: 'dashed' } },
            { name: 'No move', yAxis: 0, lineStyle: { color: colors.axis, type: 'solid', opacity: 0.6 } },
          ],
        },
      }],
    };
  }, [selectedStudy, selectedInfo, selectedAsset, meta, theme]);

  if (loading) return <LoadingState label="Loading event studies" />;
  if (error || !data) return <ErrorState message={error ?? 'Event studies are unavailable.'} retry={retry} />;

  return (
    <>
      <PageHeader eyebrow="Event studies" title="What happened around selected events?">
        <p>
          Average moves are measured from the last close before each event. The ordinary-day baseline
          uses the same horizon over the asset’s full history.
        </p>
      </PageHeader>

      <Panel className="event-type-panel">
        <div className="event-type-layout">
          <SelectField
            label="Event type"
            value={eventType}
            options={meta.event_types.map((type) => ({ value: type.id, label: type.label }))}
            onChange={(value) => {
              setEventType(value);
              const firstAvailable = meta.assets.find((asset) => data.types[value]?.assets[asset.symbol]);
              if (firstAvailable) setSelectedAsset(firstAvailable.symbol);
            }}
          />
          <div>
            <p>{typeInfo?.description}</p>
            <p className="supporting-text">{study ? `${study.n_events} events in this study.` : 'No study is available for this event type.'}</p>
          </div>
        </div>
      </Panel>

      {!study ? (
        <EmptyState title="No event study available">Choose another configured event type.</EmptyState>
      ) : (
        <>
          <Panel
            title="Average move versus ordinary days"
            description="Percent-return assets use %; difference-return assets use percentage points (pp). An asterisk marks n < 10."
            action={
              <ChoiceGroup
                label="Horizon in trading days"
                value={horizon}
                options={meta.horizons.map((days) => ({ value: String(days), label: `${days}d` }))}
                onChange={setHorizon}
              />
            }
          >
            {barOption ? <Chart key={`${eventType}-${horizon}`} option={barOption} height={390} ariaLabel={`Event average and baseline by asset for ${typeInfo?.label ?? eventType}`} /> : <EmptyState title="No assets at this horizon">Choose another horizon.</EmptyState>}
          </Panel>

          <Panel
            title="Average path around the event"
            description="Offset 0 is the last close before the event; offset 1 is the event-date close or the next trading day."
            action={
              <SelectField
                label="Asset"
                value={selectedAsset}
                options={assetOptions}
                onChange={setSelectedAsset}
              />
            }
          >
            {pathOption ? (
              <>
                <div className="path-legend" aria-label="Event path reference lines">
                  <span><i className="line-swatch dashed" aria-hidden="true" />Event reference</span>
                  <span><i className="line-swatch solid" aria-hidden="true" />No move</span>
                </div>
                <Chart key={`${eventType}-${selectedAsset}`} option={pathOption} ariaLabel={`Average event path for ${selectedAsset}`} />
              </>
            ) : <EmptyState title={`${selectedAsset} is not in this study`}>The asset has data for fewer than five events, so its event study is omitted.</EmptyState>}
          </Panel>

          <Panel
            title="All horizons and sample sizes"
            description="Share up is the fraction of events with a positive move. Results with n < 10 are visibly flagged as small samples."
          >
            <div className="table-scroll event-table">
              <table>
                <thead>
                  <tr>
                    <th>Asset</th>
                    <th>Horizon</th>
                    <th className="numeric">Average move</th>
                    <th className="numeric">Median</th>
                    <th className="numeric">Baseline mean</th>
                    <th className="numeric">Share up</th>
                    <th className="numeric">n</th>
                  </tr>
                </thead>
                <tbody>
                  {meta.assets.flatMap((asset) => meta.horizons.map((days) => {
                    const result = study.assets[asset.symbol]?.horizons[String(days)];
                    return (
                      <tr key={`${asset.symbol}-${days}`} className={!result ? 'unavailable-row' : ''}>
                        <th>{asset.symbol}<span className="asset-name-cell">{asset.name}</span></th>
                        <td>{days} {days === 1 ? 'day' : 'days'}</td>
                        <td className="numeric">{result ? formatMove(result.mean, asset) : '—'}</td>
                        <td className="numeric">{result ? formatMove(result.median, asset) : '—'}</td>
                        <td className="numeric">{result ? formatMove(result.baseline_mean, asset) : '—'}</td>
                        <td className="numeric">{result ? formatPercent(result.share_up) : '—'}</td>
                        <td className="numeric">
                          {result ? <span className={result.n < 10 ? 'small-sample' : ''}>{result.n}{result.n < 10 && <small>Small sample</small>}</span> : <span title="Asset omitted from this event type">—</span>}
                        </td>
                      </tr>
                    );
                  }))}
                </tbody>
              </table>
            </div>
          </Panel>
        </>
      )}
    </>
  );
}
