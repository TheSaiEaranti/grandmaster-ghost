interface EvalBarProps {
  evalCp: number | null
}

export function EvalBar({ evalCp }: EvalBarProps) {
  const cp = evalCp ?? 0
  const clamped = Math.max(-1000, Math.min(1000, cp))
  const whitePct = ((clamped + 1000) / 2000) * 90 + 5

  const abs = Math.abs(cp)
  const pawns = (abs / 100).toFixed(1)
  const showLabel = abs >= 15  // only show when there's a meaningful advantage

  return (
    <div className="flex flex-col h-full w-full items-center gap-0.5">
      {/* Black advantage label — top */}
      <div className="h-5 flex items-center justify-center w-full shrink-0">
        {showLabel && cp < 0 && (
          <span className="text-[10px] font-bold text-gray-200 bg-gray-800 px-1 rounded leading-none">
            +{pawns}
          </span>
        )}
      </div>

      {/* Bar */}
      <div className="flex flex-col flex-1 w-full rounded overflow-hidden border border-gray-700 min-h-0">
        <div
          className="bg-gray-900 transition-all duration-500 shrink-0"
          style={{ height: `${100 - whitePct}%` }}
        />
        <div
          className="bg-white transition-all duration-500 shrink-0"
          style={{ height: `${whitePct}%` }}
        />
      </div>

      {/* White advantage label — bottom */}
      <div className="h-5 flex items-center justify-center w-full shrink-0">
        {showLabel && cp > 0 && (
          <span className="text-[10px] font-bold text-gray-200 bg-gray-800 px-1 rounded leading-none">
            +{pawns}
          </span>
        )}
      </div>
    </div>
  )
}
