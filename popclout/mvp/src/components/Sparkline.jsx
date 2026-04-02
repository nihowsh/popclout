export default function Sparkline({ data, color = '#c5fe00', width = 100, height = 32 }) {
  if (!data || data.length < 2) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const points = data
    .map((v, i) => {
      const x = (i / (data.length - 1)) * width;
      const y = height - ((v - min) / range) * height;
      return `${x},${y}`;
    })
    .join(' ');

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      <polyline
        points={points}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// Vertical bar chart like the prototype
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
