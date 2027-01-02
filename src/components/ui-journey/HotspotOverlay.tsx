import type { JourneyHotspot } from "./types";

interface HotspotOverlayProps {
  hotspots: JourneyHotspot[];
  screenWidth: number;
  selectedEdgeId?: string | null;
  compact?: boolean;
}

export function HotspotOverlay({
  hotspots,
  screenWidth,
  selectedEdgeId,
  compact = false,
}: HotspotOverlayProps) {
  if (hotspots.length === 0 || screenWidth <= 0) return null;

  const r = compact
    ? Math.max(36, screenWidth / 18)
    : Math.max(24, screenWidth / 34);
  const strokeW = compact
    ? Math.max(6, screenWidth / 130)
    : Math.max(4, screenWidth / 220);

  return (
    <>
      {hotspots.map((spot) => {
        const active = selectedEdgeId === spot.edgeId;
        const fillColor = active ? "#0ea5e9" : "#10b981";
        const glowColor = active
          ? "rgba(14, 165, 233, 0.35)"
          : "rgba(16, 185, 129, 0.3)";
        const boxFill = active
          ? "rgba(14, 165, 233, 0.28)"
          : "rgba(16, 185, 129, 0.2)";
        const b = spot.bounds;

        return (
          <g key={spot.edgeId}>
            {b && b.width > 0 && b.height > 0 && (
              <rect
                x={b.left}
                y={b.top}
                width={b.width}
                height={b.height}
                rx={Math.max(8, screenWidth / 90)}
                fill={boxFill}
                stroke={fillColor}
                strokeWidth={active ? strokeW * 1.4 : strokeW}
              />
            )}
            <circle cx={spot.x} cy={spot.y} r={r * 1.42} fill={glowColor} />
            <circle
              cx={spot.x}
              cy={spot.y}
              r={r}
              fill={fillColor}
              stroke="#ffffff"
              strokeWidth={strokeW}
            />
            <text
              x={spot.x}
              y={spot.y}
              textAnchor="middle"
              dominantBaseline="central"
              fill="#ffffff"
              fontWeight="bold"
              fontSize={r * 1.15}
            >
              {spot.stepNumber}
            </text>
          </g>
        );
      })}
    </>
  );
}
