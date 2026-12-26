// A patrol plans up to 46 m ahead. Include a margin for the interval
// between traffic updates and the length of buses crossing its path.
type Point = { x: number; z: number };
export function nearPatrol(groups: Point[][] | undefined, x: number, z: number) {
  if (!groups) return false;
  for (const group of groups) for (const unit of group) {
    const dx = unit.x - x, dz = unit.z - z;
    if (dx * dx + dz * dz < 60 * 60) return true;
  }
  return false;
}
