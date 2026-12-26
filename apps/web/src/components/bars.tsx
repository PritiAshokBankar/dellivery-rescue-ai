'use client';
/** Horizontal bars: one hue, one number at the end of each bar. Every value is visible, so the chart is its own table. */
export function Bars({ rows, detail, unit = '' }: { rows: { name: string; value: number }[]; detail?: (name: string) => string; unit?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-1 px-5 py-4">{rows.map((r) => (
      <li key={r.name} title={detail?.(r.name)} className="grid grid-cols-[minmax(90px,140px)_1fr] items-center gap-3 rounded py-1 text-[13px] hover:bg-canvas"><span className="truncate text-ink-soft">{r.name}</span>
        <span className="flex items-center gap-2"><span className="h-4 min-w-[2px] rounded-r bg-brand-500" style={{ width: `${(r.value / max) * 82}%` }} /><span className="font-medium">{r.value.toLocaleString('en-IN')}{unit}</span></span></li>
    ))}</ul>
  );
}
