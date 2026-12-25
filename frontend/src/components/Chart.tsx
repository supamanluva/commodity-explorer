import { useEffect, useRef } from 'react';
import * as echarts from 'echarts/core';
import { BarChart, HeatmapChart, LineChart } from 'echarts/charts';
import {
  AriaComponent,
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  MarkLineComponent,
  TooltipComponent,
  VisualMapComponent,
} from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import type { EChartsCoreOption } from 'echarts/core';
import { useTheme } from '../theme';

echarts.use([
  BarChart,
  HeatmapChart,
  LineChart,
  AriaComponent,
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  MarkLineComponent,
  TooltipComponent,
  VisualMapComponent,
  CanvasRenderer,
]);

export function Chart({
  option,
  height = 360,
  ariaLabel,
  onClick,
}: {
  option: EChartsCoreOption;
  height?: number | string;
  ariaLabel: string;
  onClick?: (params: unknown) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const chart = useRef<echarts.ECharts | null>(null);
  const { theme } = useTheme();

  useEffect(() => {
    if (!container.current) return;
    const instance = echarts.init(container.current, null, { renderer: 'canvas' });
    chart.current = instance;
    const observer = new ResizeObserver(() => instance.resize());
    observer.observe(container.current);
    return () => {
      observer.disconnect();
      instance.dispose();
      chart.current = null;
    };
  }, []);

  useEffect(() => {
    const instance = chart.current;
    if (!instance) return;
    const currentOption = instance.getOption() as { dataZoom?: { start?: number; end?: number }[] } | undefined;
    const previousZoom = currentOption?.dataZoom?.map((zoom) => ({ start: zoom.start, end: zoom.end }));

    instance.setOption(option, { notMerge: true });
    previousZoom?.forEach((zoom, dataZoomIndex) => {
      if (zoom.start !== undefined || zoom.end !== undefined) {
        instance.dispatchAction({ type: 'dataZoom', dataZoomIndex, start: zoom.start, end: zoom.end });
      }
    });
    instance.resize();
  }, [option, theme]);

  useEffect(() => {
    const instance = chart.current;
    if (!instance || !onClick) return;
    const handler = (params: unknown) => onClick(params);
    instance.on('click', handler);
    return () => {
      instance.off('click', handler);
    };
  }, [onClick]);

  return (
    <div
      ref={container}
      className="chart"
      style={{ height }}
      role="img"
      aria-label={ariaLabel}
      data-chart="true"
    />
  );
}
