export const chartTheme = {
  series: [
    'var(--color-chart-1)',
    'var(--color-chart-2)',
    'var(--color-chart-3)',
    'var(--color-chart-4)',
    'var(--color-chart-5)',
    'var(--color-chart-6)',
  ],
  grid: {
    stroke: 'var(--color-border)',
    strokeDasharray: '3 5',
  },
  axis: {
    stroke: 'var(--color-text-muted)',
    tick: {
      fill: 'var(--color-text-muted)',
      fontFamily: 'var(--font-body)',
      fontSize: 'var(--font-size-xs)',
    },
  },
  tooltip: {
    contentStyle: {
      border: '1px solid var(--color-border)',
      borderRadius: 'var(--radius-md)',
      color: 'var(--color-text)',
      background: 'var(--color-surface)',
      boxShadow: 'var(--shadow-card)',
      fontFamily: 'var(--font-body)',
      fontSize: 'var(--font-size-sm)',
    },
    labelStyle: {
      color: 'var(--color-text)',
      fontWeight: 600,
    },
    itemStyle: {
      color: 'var(--color-text-muted)',
    },
  },
} as const
