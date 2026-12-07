import { useEffect, useId, useMemo, useRef, useState } from "react";
import { formatCompactMoney, formatMoney } from "../lib/format";
import { useLocale } from "../i18n";

interface BalancePoint {
  age: number;
  assets: number;
}

interface BalanceMarker {
  age: number;
  label: string;
}

export function BalanceChart({ data, markers = [] }: { data: BalancePoint[]; markers?: BalanceMarker[] }) {
  const { t } = useLocale();
  const gradientId = useId();
  const glowId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(720);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const height = 290;
  const margin = { top: 24, right: 20, bottom: 36, left: width < 500 ? 54 : 72 };
  const innerWidth = Math.max(1, width - margin.left - margin.right);
  const innerHeight = height - margin.top - margin.bottom;
  const maxAssets = Math.max(1, ...data.map((point) => point.assets));
  const minAge = data[0]?.age ?? 0;
  const maxAge = data.at(-1)?.age ?? minAge + 1;
  const x = (age: number) => margin.left + ((age - minAge) / Math.max(1, maxAge - minAge)) * innerWidth;
  const y = (assets: number) => margin.top + innerHeight - (assets / maxAssets) * innerHeight;
  const path = data.map((point, index) => `${index === 0 ? "M" : "L"}${x(point.age).toFixed(2)},${y(point.assets).toFixed(2)}`).join(" ");
  const areaPath = data.length > 0
    ? `${path} L${x(data[data.length - 1].age).toFixed(2)},${(margin.top + innerHeight).toFixed(2)} L${x(data[0].age).toFixed(2)},${(margin.top + innerHeight).toFixed(2)} Z`
    : "";
  const yTicks = maxAssets <= 1 ? [0] : [0, 0.25, 0.5, 0.75, 1].map((ratio) => ratio * maxAssets);
  const xTicks = useMemo(() => {
    const count = width < 500 ? 4 : 6;
    return Array.from({ length: count }, (_, index) => minAge + ((maxAge - minAge) * index) / (count - 1));
  }, [maxAge, minAge, width]);

  useEffect(() => {
    if (!containerRef.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(280, Math.floor(entry.contentRect.width))));
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  const handlePointerMove = (clientX: number, rect: DOMRect) => {
    if (data.length === 0) return;
    const relX = clientX - rect.left;
    const ratio = Math.max(0, Math.min(1, (relX - margin.left) / innerWidth));
    const targetAge = minAge + ratio * (maxAge - minAge);
    let nearest = 0;
    let bestDist = Infinity;
    for (let i = 0; i < data.length; i += 1) {
      const dist = Math.abs(data[i].age - targetAge);
      if (dist < bestDist) {
        bestDist = dist;
        nearest = i;
      }
    }
    setHoveredIndex(nearest);
  };

  const hovered = hoveredIndex !== null ? data[hoveredIndex] ?? null : null;
  const tooltipX = hovered ? x(hovered.age) : 0;
  const tooltipAlignRight = tooltipX > width * 0.65;

  return (
    <div ref={containerRef} className="chart-wrap">
      {hovered && (
        <div
          className="chart-tooltip"
          style={{
            left: `${Math.max(12, Math.min(width - 170, tooltipAlignRight ? tooltipX - 168 : tooltipX + 12))}px`,
            top: "8px"
          }}
        >
          <span>{t.chart.ageLabel(hovered.age)}</span>
          <strong>{formatMoney(hovered.assets)}</strong>
        </div>
      )}
      <svg
        className="balance-chart"
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-labelledby="balance-chart-title balance-chart-desc"
        onMouseMove={(e) => handlePointerMove(e.clientX, e.currentTarget.getBoundingClientRect())}
        onMouseLeave={() => setHoveredIndex(null)}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#059669" stopOpacity="0.28" />
            <stop offset="65%" stopColor="#0891b2" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#0891b2" stopOpacity="0" />
          </linearGradient>
          <filter id={glowId} x="-10%" y="-20%" width="120%" height="140%">
            <feGaussianBlur stdDeviation="2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <title id="balance-chart-title">{t.chart.title}</title>
        <desc id="balance-chart-desc">{t.chart.desc(t.chart.ageLabel(minAge), formatMoney(data[0]?.assets ?? 0), t.chart.ageLabel(maxAge), formatMoney(data.at(-1)?.assets ?? 0))}</desc>
        {yTicks.map((tick) => (
          <g key={tick}>
            <line className="chart-grid" x1={margin.left} x2={width - margin.right} y1={y(tick)} y2={y(tick)} />
            <text className="chart-label" x={margin.left - 10} y={y(tick) + 4} textAnchor="end">{formatCompactMoney(tick)}</text>
          </g>
        ))}
        {xTicks.map((tick) => (
          <text key={tick} className="chart-label" x={x(tick)} y={height - 10} textAnchor={tick === minAge ? "start" : tick === maxAge ? "end" : "middle"}>
            {t.chart.ageLabel(tick)}
          </text>
        ))}
        {areaPath && <path className="chart-area" d={areaPath} fill={`url(#${gradientId})`} />}
        <path className="chart-line" d={path} filter={`url(#${glowId})`} />
        {markers.filter((marker) => marker.age >= minAge && marker.age <= maxAge).map((marker) => (
          <g key={marker.label}>
            <line className="chart-marker-line" x1={x(marker.age)} x2={x(marker.age)} y1={margin.top} y2={margin.top + innerHeight} />
            <text className="chart-marker-label" x={x(marker.age)} y={margin.top - 8} textAnchor="middle">{marker.label}</text>
          </g>
        ))}
        {data.filter((_, index) => index % Math.max(1, Math.floor(data.length / 8)) === 0 || index === data.length - 1).map((point) => (
          <circle key={point.age} className="chart-point" cx={x(point.age)} cy={y(point.assets)} r="4">
            <title>{t.chart.pointTip(t.chart.ageLabel(point.age), formatMoney(point.assets))}</title>
          </circle>
        ))}
        {hovered && (
          <g className="chart-crosshair">
            <line x1={x(hovered.age)} x2={x(hovered.age)} y1={margin.top} y2={margin.top + innerHeight} />
            <circle cx={x(hovered.age)} cy={y(hovered.assets)} r="6" />
          </g>
        )}
      </svg>
    </div>
  );
}
