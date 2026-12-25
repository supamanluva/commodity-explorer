import type { EChartsCoreOption } from 'echarts/core';
import type { Theme } from './theme';

export interface ChartPalette {
  text: string;
  muted: string;
  grid: string;
  axis: string;
  tooltip: string;
  surface: string;
  empty: string;
  accent: string;
  second: string;
  positive: string;
  negative: string;
}

export function chartPalette(theme: Theme): ChartPalette {
  return theme === 'dark'
    ? {
        text: '#e8ece8',
        muted: '#9aa8a4',
        grid: '#2d3839',
        axis: '#667673',
        tooltip: '#20292a',
        surface: '#1d2526',
        empty: '#293435',
        accent: '#e6b85c',
        second: '#70b7c9',
        positive: '#d66a59',
        negative: '#4c91bd',
      }
    : {
        text: '#23302e',
        muted: '#66736e',
        grid: '#e2e4de',
        axis: '#9aa39d',
        tooltip: '#ffffff',
        surface: '#fffefa',
        empty: '#eef0e9',
        accent: '#a36b16',
        second: '#24768d',
        positive: '#bd503c',
        negative: '#3479a6',
      };
}

export function tooltipOption(theme: Theme) {
  const colors = chartPalette(theme);
  return {
    backgroundColor: colors.tooltip,
    borderColor: colors.grid,
    textStyle: { color: colors.text, fontSize: 12 },
    extraCssText: 'box-shadow: 0 8px 30px rgba(0,0,0,.12); border-radius: 8px;',
  };
}

export function baseChartOption(theme: Theme): EChartsCoreOption {
  const colors = chartPalette(theme);
  return {
    backgroundColor: 'transparent',
    animation: false,
    aria: { enabled: true },
    textStyle: {
      fontFamily: 'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      color: colors.text,
    },
    tooltip: tooltipOption(theme),
  };
}

export function categoryAxis(theme: Theme, data: string[], rotate = 0) {
  const colors = chartPalette(theme);
  return {
    type: 'category' as const,
    data,
    axisLine: { lineStyle: { color: colors.axis } },
    axisTick: { show: false },
    axisLabel: { color: colors.muted, rotate, hideOverlap: true },
    splitLine: { show: false },
  };
}

export function valueAxis(theme: Theme, name?: string) {
  const colors = chartPalette(theme);
  return {
    type: 'value' as const,
    name,
    nameTextStyle: { color: colors.muted, align: 'left' as const },
    axisLabel: { color: colors.muted },
    axisLine: { show: false },
    axisTick: { show: false },
    splitLine: { lineStyle: { color: colors.grid } },
  };
}

export function timeZoom() {
  return [
    { type: 'inside' as const, start: 0, end: 100, zoomOnMouseWheel: true, moveOnMouseMove: true },
    {
      type: 'slider' as const,
      start: 0,
      end: 100,
      height: 24,
      bottom: 4,
      borderColor: 'transparent',
      brushSelect: true,
    },
  ];
}
