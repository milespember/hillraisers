import type { Sect } from './roads'
import survey from '../../../tools/support-fit.json'

// The worker has no ground tiles. tools/support-fit.mjs chooses a layout
// against the corrected terrain and every traffic deck before packaging.
const layouts: Record<string, number> = survey
export interface Pier { offset: number; radius: number; ground: number }
export interface Support {
  owner: number; q: Sect; under: number; piers: Pier[]
  lo: number; hi: number; thickness: number; compact?: boolean
}
export type Survey = (key: string, candidates: Support[]) => number

export function support(owner: number, q: Sect, under: number, piers: Pier[],
                        mid: number, width: number, check?: Survey) {
  const key = [owner, q.s, Math.round(q.x), Math.round(q.z)].join(',')
  const choice = layouts[key] ?? 0
  if (!check && choice < 0) return
  const candidates: Support[] = []
  // Try the full crosshead, then a shallower one. Where only one end
  // conflicts with a neighbouring carriageway, retain a cantilever.
  const add = (legs: Pier[]) => {
    const os = legs.map(p => p.offset)
    const lo = Math.min(...os, mid - width * .225) - 1.15
    const hi = Math.max(...os, mid + width * .225) + 1.15
    const beam = legs.length > 1 || Math.abs(os[0] - mid) > width * .175
    for (const thickness of beam ? [1.45, .8, .45] : [0]) {
      if (legs.some(p => under - thickness <= p.ground)) continue
      const shape = { owner, q, under, piers: legs, lo, hi, thickness }
      candidates.push(shape, { ...shape, compact: true })
      if (!check && candidates.length > choice) return true
    }
    return false
  }
  if (!add(piers) && piers.length > 1) {
    for (const p of piers) if (add([p])) break
  }
  return candidates[check ? check(key, candidates) : choice]
}

export function walkwayPost(q: Sect, check?: Survey) {
  const key = ['walk', Math.round(q.x * 10), Math.round(q.z * 10)].join(',')
  if (!check) return layouts[key] !== -1
  return check(key, [{ owner: -1, q, under: q.y - .5, lo: 0, hi: 0, thickness: 0,
    piers: [{ offset: 0, radius: .28, ground: q.gl }] }]) === 0
}


// One pier may sit on the bank and its partner deep in a cut. Correct
// the individual foot wherever the updated street survey lowered it.
export function footing(x: number, z: number, ground: number) {
  const key = ['base', Math.round(x*10), Math.round(z*10)].join(',')
  return layouts[key] ?? ground
}
