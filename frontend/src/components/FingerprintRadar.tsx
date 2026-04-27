/**
 * Spider/radar chart for the 8 most human-readable style dimensions.
 * Pure SVG — no charting library dependency.
 */

interface FingerprintRadarProps {
  features: Record<string, number>  // values in [0, 1]
  label?: string
}

const AXES = [
  'aggression',
  'blunder_rate',
  'opening_diversity',
  'endgame_accuracy',
  'time_pressure',
  'complexity',
  'exchange_rate',
  'eval_loss',
]

const CX = 120
const CY = 120
const R = 90

function axisPoint(i: number, total: number, r: number) {
  const angle = (Math.PI * 2 * i) / total - Math.PI / 2
  return { x: CX + r * Math.cos(angle), y: CY + r * Math.sin(angle) }
}

export function FingerprintRadar({ features, label }: FingerprintRadarProps) {
  const points = AXES.map((key, i) => {
    const val = Math.max(0, Math.min(1, features[key] ?? 0))
    return axisPoint(i, AXES.length, val * R)
  })

  const polygon = points.map((p) => `${p.x},${p.y}`).join(' ')

  return (
    <svg viewBox="0 0 240 240" className="w-full max-w-xs">
      {/* grid rings */}
      {[0.25, 0.5, 0.75, 1].map((t) => {
        const ring = AXES.map((_, i) => axisPoint(i, AXES.length, t * R))
        return (
          <polygon
            key={t}
            points={ring.map((p) => `${p.x},${p.y}`).join(' ')}
            fill="none"
            stroke="#374151"
            strokeWidth="1"
          />
        )
      })}

      {/* axis lines + labels */}
      {AXES.map((key, i) => {
        const outer = axisPoint(i, AXES.length, R)
        const labelPt = axisPoint(i, AXES.length, R + 14)
        return (
          <g key={key}>
            <line x1={CX} y1={CY} x2={outer.x} y2={outer.y} stroke="#4b5563" strokeWidth="1" />
            <text
              x={labelPt.x}
              y={labelPt.y}
              textAnchor="middle"
              dominantBaseline="middle"
              fontSize="9"
              fill="#9ca3af"
            >
              {key.replace(/_/g, ' ')}
            </text>
          </g>
        )
      })}

      {/* data polygon */}
      <polygon points={polygon} fill="#7c3aed44" stroke="#7c3aed" strokeWidth="2" />

      {label && (
        <text x={CX} y={CY} textAnchor="middle" dominantBaseline="middle" fontSize="10" fill="#c4b5fd">
          {label}
        </text>
      )}
    </svg>
  )
}
