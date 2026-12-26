import type { Solid } from './world';

// A conservative empty-space test for the repeated probes during crew and
// police planning. Wrapping cells can give false positives, which just run
// the usual collision loop. A possible contact must keep the full Set order:
// one correction can push the probe into another body outside its first cell.
const CELL = 2, WIDTH = 256, MASK = WIDTH - 1, REACH = 1.5;
const index = (i: number, j: number) => (i & MASK) * WIDTH + (j & MASK);

export class MovingGrid {
  private occupied = new Uint8Array(WIDTH * WIDTH);
  private active = false;

  // Only valid while city features are stationary. Rebuild even when the
  // set hasn't changed: traffic moves, and rail proxies can jump a long way.
  begin(bodies: Set<Solid>) {
    this.active = false;
    if (bodies.size < 16) return;
    this.occupied.fill(0);
    for (const { x, z, r } of bodies) {
      // Fall back to the original loop for unexpected geometry.
      if (!(Math.abs(x) < 1e9 && Math.abs(z) < 1e9 && r >= 0 && r <= 32)) return;
      const extent = r + REACH;
      const x0 = Math.floor((x - extent) / CELL), x1 = Math.floor((x + extent) / CELL);
      const z0 = Math.floor((z - extent) / CELL), z1 = Math.floor((z + extent) / CELL);
      for (let i = x0; i <= x1; i++) {
        for (let j = z0; j <= z1; j++) this.occupied[index(i, j)] = 1;
      }
    }
    this.active = true;
  }

  end() { this.active = false; }

  mayHit(x: number, z: number, r: number) {
    return !this.active || r > REACH ||
      this.occupied[index(Math.floor(x / CELL), Math.floor(z / CELL))] !== 0;
  }
}
