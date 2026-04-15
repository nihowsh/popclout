export default function Sparkline({ data, color, width = 100, height = 32 }) {
  if (!data || data.length < 2) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;

  const isUp = data[data.length - 1] >= data[0];
  const lineColor = color || (isUp ? '#c5fe00' : '#ff6e84');

  const points = data.map((v, i) => {
    const x = (i / (data.length - 1)) * width;
    const y = height - ((v - min) / range) * (height - 4) - 2;
    return `${x},${y}`;
  });
  const areaPoints = `0,${height} ${points.join(' ')} ${width},${height}`;
  const gradId = `spark-${Math.random().toString(36).slice(2, 8)}`;

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={lineColor} stopOpacity="0.2" />
          <stop offset="100%" stopColor={lineColor} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={areaPoints} fill={`url(#${gradId})`} />
      <polyline
        points={points.join(' ')}
        fill="none"
        stroke={lineColor}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx={(data.length - 1) / (data.length - 1) * width}
        cy={height - ((data[data.length - 1] - min) / range) * (height - 4) - 2}
        r="2"
        fill={lineColor}
      />
    </svg>
  );
}

export function BarSparkline({ data, color = '#c5fe00', width = 96, height = 48 }) {
  if (!data || data.length < 2) return null;
  const max = Math.max(...data);
  const barWidth = width / data.length - 2;

  return (
    <div className="flex items-end gap-0.5" style={{ width, height }}>
      {data.slice(-5).map((v, i) => (
        <div
          key={i}
          className="rounded-full"
          style={{
            width: Math.max(3, barWidth),
            height: `${Math.max(15, (v / max) * 100)}%`,
            backgroundColor: color,
            opacity: 0.4 + (i / 5) * 0.6,
          }}
        />
      ))}
    </div>
  );
}
