export const MAX_SAMPLES = 30;

interface SparklineProps {
  values: number[];
  max?: number;
  color: string;
  fill: string;
}

export function Sparkline({
  values,
  max = 100,
  color,
  fill,
}: SparklineProps) {
  const width = 260;
  const height = 56;
  const safeMax = Math.max(max, 1);

  if (values.length < 2) {
    return (
      <div className="flex h-14 w-full items-center justify-center rounded-lg border border-dashed border-zinc-200 text-[11px] text-zinc-400 dark:border-zinc-800 dark:text-zinc-500">
        Collecting samples…
      </div>
    );
  }

  const step = width / (MAX_SAMPLES - 1);
  const startOffset = (MAX_SAMPLES - values.length) * step;

  const points = values.map((v, i) => {
    const x = startOffset + i * step;
    const y = height - (Math.min(Math.max(v, 0), safeMax) / safeMax) * (height - 6) - 3;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const linePath = `M ${points.join(" L ")}`;
  const areaPath = `${linePath} L ${(startOffset + (values.length - 1) * step).toFixed(1)},${height} L ${startOffset.toFixed(1)},${height} Z`;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-14 w-full overflow-visible">
      <path d={areaPath} fill={fill} />
      <path d={linePath} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}
