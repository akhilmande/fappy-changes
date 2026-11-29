// Dependency-free SVG charts for the admin dashboard. recharts 3.x is
// mis-bundled by Vite 8's rolldown dep-optimizer ("require_isUnsafeProperty is
// not a function"), so we render the handful of charts we need by hand.
// data: [{ label, value }]. type: "bar" | "line".
const W = 600;
const H = 200;
const PAD = { top: 10, right: 10, bottom: 22, left: 42 };

function MiniChart({ data, type = "line", color = "#57beff", valuePrefix = "" }) {
  if (!data || data.length === 0) {
    return <p className="muted">No data in this period.</p>;
  }

  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const maxValue = Math.max(...data.map((d) => d.value), 1);
  // Round the axis top up to a friendly number so gridlines land on integers.
  const axisMax = niceCeil(maxValue);

  const x = (i) =>
    PAD.left + (data.length === 1 ? innerW / 2 : (i / (data.length - 1)) * innerW);
  const y = (v) => PAD.top + innerH - (v / axisMax) * innerH;

  const gridLines = [0, 0.5, 1].map((f) => ({
    y: PAD.top + innerH - f * innerH,
    value: axisMax * f,
  }));

  const barWidth = Math.max(Math.min((innerW / data.length) * 0.6, 36), 2);

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      style={{ width: "100%", height: "auto", display: "block" }}
      role="img"
    >
      {gridLines.map((g) => (
        <g key={g.y}>
          <line x1={PAD.left} x2={W - PAD.right} y1={g.y} y2={g.y} stroke="var(--border-main)" strokeDasharray="3 3" />
          <text x={PAD.left - 6} y={g.y + 4} textAnchor="end" fontSize="10" fill="var(--muted-text)">
            {valuePrefix}{formatTick(g.value)}
          </text>
        </g>
      ))}

      {type === "bar" ? (
        data.map((d, i) => (
          <rect
            key={d.label}
            x={x(i) - barWidth / 2}
            y={y(d.value)}
            width={barWidth}
            height={Math.max(PAD.top + innerH - y(d.value), 0)}
            rx="3"
            fill={color}
          >
            <title>{`${d.label}: ${valuePrefix}${d.value.toLocaleString()}`}</title>
          </rect>
        ))
      ) : (
        <>
          <polyline
            fill="none"
            stroke={color}
            strokeWidth="2"
            points={data.map((d, i) => `${x(i)},${y(d.value)}`).join(" ")}
          />
          {data.map((d, i) => (
            <circle key={d.label} cx={x(i)} cy={y(d.value)} r="3.5" fill={color}>
              <title>{`${d.label}: ${valuePrefix}${d.value.toLocaleString()}`}</title>
            </circle>
          ))}
        </>
      )}

      {/* X labels: first, middle, last — enough orientation without clutter. */}
      {[0, Math.floor((data.length - 1) / 2), data.length - 1]
        .filter((v, i, arr) => arr.indexOf(v) === i)
        .map((i) => (
          <text key={i} x={x(i)} y={H - 6} textAnchor="middle" fontSize="10" fill="var(--muted-text)">
            {data[i].label}
          </text>
        ))}
    </svg>
  );
}

const niceCeil = (v) => {
  const mag = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 2.5, 5, 10]) {
    if (v <= m * mag) return m * mag;
  }
  return 10 * mag;
};

const formatTick = (v) =>
  v >= 1000 ? `${Number((v / 1000).toFixed(1))}k` : Number(v.toFixed(1)).toLocaleString();

export default MiniChart;
