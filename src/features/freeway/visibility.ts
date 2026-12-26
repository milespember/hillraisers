/** Density selects drivers, never a percentage of the pixels of a car.
 * Hold the decision for one encounter even if the daylight setting changes.
 * A gap in observations (e.g. a map jump) starts a fresh encounter. */
export class Encounters {
  private seen: Uint32Array
  private active: Uint8Array
  constructor(count: number) {
    this.seen = new Uint32Array(count)
    this.active = new Uint8Array(count)
  }
  include(car: number, frame: number, nearby: boolean, rank: number, share: number) {
    if (!nearby) return rank < share
    const last = this.seen[car]
    if (!last || last < frame - 1) this.active[car] = Number(rank < share)
    this.seen[car] = frame
    return !!this.active[car]
  }
}
