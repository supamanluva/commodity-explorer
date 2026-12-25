import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { EChartsCoreOption } from 'echarts/core';
import { Chart } from '../components/Chart';
import { ChoiceGroup, EmptyState, ErrorState, LoadingState, PageHeader, Panel } from '../components/UI';
import { baseChartOption, chartPalette, tooltipOption } from '../chartOptions';
import { getCorrelations } from '../data';
import { assetBySymbol, formatCorrelation } from '../format';
import { useAsync } from '../hooks';
import { useTheme } from '../theme';
import type { Meta } from '../types';

type HeatmapValue = [number, number, number];
interface HeatmapParams { data: HeatmapValue }

export function OverviewPage({ meta }: { meta: Meta }) {
  const { data, error, loading, retry } = useAsync(getCorrelations, []);
  const [window, setWindow] = useState('full');
  const { theme } = useTheme();
  const navigate = useNavigate();
  const matrix = data?.matrices[window] ?? null;
  const symbols = useMemo(
    () => data?.symbols.filter((symbol) => assetBySymbol(meta, symbol)) ?? [],
    [data, meta],
  );

  const option = useMemo<EChartsCoreOption | null>(() => {
    if (!matrix || !symbols.length) return null;
    const colors = chartPalette(theme);
    const values: HeatmapValue[] = [];
    const emptyValues: HeatmapValue[] = [];
    symbols.forEach((_, row) => {
      symbols.forEach((__, column) => {
        const value = matrix.values[row]?.[column] ?? null;
        if (value == null) emptyValues.push([column, row, 0]);
        else values.push([column, row, value]);
      });
    });
    const boundaryIndexes = new Set(symbols.flatMap((symbol, index) => {
      if (index === 0 || assetBySymbol(meta, symbol)?.category === assetBySymbol(meta, symbols[index - 1])?.category) {
        return [];
      }
      return [index];
    }));
    const boundaryInterval = (index: number) => boundaryIndexes.has(index);

    return {
      ...baseChartOption(theme),
      grid: { left: 76, right: 24, top: 58, bottom: 72 },
      tooltip: {
        ...tooltipOption(theme),
        formatter: (params: unknown) => {
          const [column, row] = (params as HeatmapParams).data;
          const value = matrix.values[row]?.[column] ?? null;
          const first = symbols[row];
          const second = symbols[column];
          return `<strong>${first} × ${second}</strong><br/>Correlation: ${formatCorrelation(value)}${value == null ? '<br/>Fewer than 30 overlapping observations' : ''}`;
        },
      },
      xAxis: {
        type: 'category',
        data: symbols,
        splitArea: { show: false },
        axisLine: { lineStyle: { color: colors.axis } },
        axisTick: { show: false },
        axisLabel: { color: colors.muted, interval: 0, rotate: symbols.length > 12 ? 45 : 0 },
        splitLine: { show: true, interval: boundaryInterval, lineStyle: { color: colors.text, width: 1.5, opacity: 0.45 } },
      },
      yAxis: {
        type: 'category',
        data: symbols,
        inverse: true,
        axisLine: { lineStyle: { color: colors.axis } },
        axisTick: { show: false },
        axisLabel: { color: colors.muted, interval: 0 },
        splitLine: { show: true, interval: boundaryInterval, lineStyle: { color: colors.text, width: 1.5, opacity: 0.45 } },
      },
      visualMap: [
        {
          seriesIndex: 0,
          min: -1,
          max: 1,
          calculable: false,
          orient: 'horizontal',
          left: 'center',
          top: 4,
          itemWidth: 12,
          itemHeight: 180,
          text: ['+1', '−1'],
          textStyle: { color: colors.muted },
          inRange: { color: [colors.negative, '#e8e8df', colors.positive] },
        },
        {
          seriesIndex: 1,
          show: false,
          min: 0,
          max: 1,
          inRange: { color: [colors.empty] },
        },
      ],
      series: [
        {
          name: 'Correlation',
          type: 'heatmap',
          data: values,
          itemStyle: { borderColor: colors.surface, borderWidth: 2, borderRadius: 2 },
          emphasis: { itemStyle: { borderColor: colors.text, borderWidth: 2 } },
        },
        {
          name: 'Insufficient overlap',
          type: 'heatmap',
          data: emptyValues,
          itemStyle: { borderColor: colors.surface, borderWidth: 2, borderRadius: 2 },
          emphasis: { itemStyle: { borderColor: colors.text, borderWidth: 2 } },
        },
      ],
    };
  }, [matrix, symbols, meta, theme]);

  if (loading) return <LoadingState label="Loading correlation matrices" />;
  if (error || !data) return <ErrorState message={error ?? 'Correlations are unavailable.'} retry={retry} />;

  return (
    <>
      <PageHeader eyebrow="Overview" title="How assets move together">
        <p>
          Pearson correlations of daily returns reveal co-movement, not the direction of price levels.
          Select a cell to inspect the pair’s history.
        </p>
      </PageHeader>

      <Panel
        title="Return correlation matrix"
        description={matrix ? `${window === 'full' ? 'All available history (start dates vary by asset)' : `${matrix.start} to ${matrix.end}`} · Empty cells have fewer than 30 overlapping observations.` : undefined}
        action={
          <ChoiceGroup
            label="Correlation period"
            value={window}
            options={[
              { value: 'full', label: 'Full history' },
              ...meta.windows.map((days) => ({ value: String(days), label: `${days} days` })),
            ]}
            onChange={setWindow}
          />
        }
      >
        <div className="category-key" aria-label="Asset categories">
          {meta.categories.map((category) => {
            const members = symbols.filter((symbol) => assetBySymbol(meta, symbol)?.category === category.id);
            return members.length ? (
              <span key={category.id}><strong>{category.label}</strong> · {members.join(', ')}</span>
            ) : null;
          })}
        </div>
        {option && matrix ? (
          <div className="heatmap-scroll">
            <div className="heatmap-chart">
              <Chart
                key={window}
                option={option}
                height={Math.max(520, symbols.length * 32)}
                ariaLabel={`Correlation heatmap for ${window === 'full' ? 'full history' : `${window} trading days`}`}
                onClick={(params) => {
                  const [column, row] = (params as HeatmapParams).data;
                  if (row !== column) navigate(`/pair/${symbols[row]}/${symbols[column]}`);
                }}
              />
            </div>
          </div>
        ) : (
          <EmptyState title="No matrix for this period">Choose another period or check the generated data.</EmptyState>
        )}
        <div className="chart-footnote">
          <span><i className="legend-swatch negative" />Move opposite</span>
          <span>0 · little linear relationship</span>
          <span><i className="legend-swatch positive" />Move together</span>
        </div>
      </Panel>
    </>
  );
}
