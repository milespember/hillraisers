/** Shared by the motorcycle game, lane planner and bicycle simulation.
 * Only one intersection can host the player's crew at a time. */
export interface Takeover {
  x: number; z: number; y: number; node: number; radius: number;
}

interface Tape {
  px: Float32Array; pz: Float32Array; head: number;
}

// Both planners sample their own lanes at one metre intervals. Look for
// entry on the actual turn, not a ray through the vehicle's current heading.
// The returned coordinate is the furthest the front bumper may travel.
export function stopLine(area: Takeover, path: Tape, heights: Float32Array,
                         nose: number, padding: number, look: number): number {
  const mask = path.px.length - 1, first = Math.floor(nose);
  const end = Math.min(path.head - 1, first + look);
  const radius = area.radius + padding;
  let nearest = Infinity;
  for (let i = first; i <= end; i++) {
    const k = i & mask;
    const dx = path.px[k] - area.x, dz = path.pz[k] - area.z;
    const d2 = dx * dx + dz * dz;
    if (i === first && d2 > (look + radius + 6) ** 2) return Infinity;
    // A rider's height is NaN on ordinary streets and explicit on decks.
    if (Math.abs(heights[k] - area.y) > 4.2) continue;
    if (i === first && d2 < area.radius ** 2) return Infinity; // already committed
    if (d2 < radius ** 2 && d2 < nearest && i > first)
      return Math.max(nose, i - 1.35);
    nearest = Math.min(nearest, d2);
  }
  return Infinity;
}
