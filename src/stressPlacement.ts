import type { Chains, Side } from './stressEngine.ts'

// A node whose id starts with this is a deletion's route rather than sequence,
// placed as an arch over the backbone.
export const ROUTE_ID = '\u0000deletion:'

// Where the stress engine starts an anchored graph. The backbone lies straight
// along x at drawn length (its seeds). Every other node belongs to a piece: a
// connected set of unplaced nodes, anchored where its links meet chains already
// placed. A piece hangs under the backbone, on the side away from the arches of
// the deletion routes, and one between two points of a placed curve stands on
// that curve.
//
// - A piece longer than its gap is a loop. It leaves the backbone at both feet
//   along straight legs, tangent to the arc of a circle that closes it, so it
//   has no corner and no stem. One under 3.3 times its gap is a plain arc.
// - Loops on one foot share it: a loop with room for another holds it inside,
//   its legs steeper, and those that no loop holds stand side by side, each in
//   its own share of the turn below the foot. Neither can cross the other.
// - A piece near its gap's length follows an arch under it, and a much shorter
//   one is a straight bar, hung deeper the wider the gap so its links leave the
//   lane.
// - One anchor gives a straight tip.
// - Any other piece takes, of the ways it could stand, the first that crosses
//   nothing and touches nothing, else the one with the fewest crossings.
//
// What a spine leaves unplaced becomes pieces anchored on it, so nesting
// recurses. Components with no backbone stay NaN for the engine's random start.

// the least gap between two lanes in drawn units, and what a request asks for
// with `laneGap`, which a drawing at many units a px needs wider
const LANE_GAP = 15
// shares of a piece's lane gap
const MIN_DEPTH = 0.8
const CLEAR = 0.7
// how near its own feet a piece may touch another, a loop's legs opening from
// those of one on its foot, and cross one: under the backbone's own ink no
// crossing shows
const NECK = 1
const LOOP_NECK = 5
const FOOT = 0.5
// how much of its reach a piece keeps clear round it, up to a whole lane gap
const REACH_CLEAR = 1 / 4
const TIP_ANGLE = (25 * Math.PI) / 180
// how deep a deletion arch rises, or an allele hangs, per unit of its gap, and
// at most in lane gaps
const BOW = 0.25
const BOW_CAP = 10
// a loop's legs stand this far either side of its axis
const LEG = Math.PI / 4
// and these, with its axis leaning by these, where the first way is not clear
const LEGS = [45, 60, 70, 35, 25, 15, 8].map(radians)
const LEANS = [0, 15, -15, 30, -30, 45, -45, 60, -60].map(radians)
// the furthest a leg leans from upright, which keeps it off the backbone
const LEAST_RISE = radians(70)
// the turn below a foot that loops side by side share, and how much of its
// share each takes
const FAN = radians(130)
const FAN_SHARE = 0.8
// how many lane gaps longer a loop may be drawn to go round what it holds
const STRETCHES = [2, 4, 6, 8, 12, 16]
// how many orders of placing the pieces are tried
const MOST_ORDERS = 6
const BAR_SLIDES = [0, -1 / 3, 1 / 3, -2 / 3, 2 / 3]
const SIDES: Side[] = [0, 1]

function radians(degrees: number) {
  return (degrees * Math.PI) / 180
}

interface Point {
  x: number
  y: number
}

// a point in a frame's flat space: u along the frame, v out of it
interface UV {
  u: number
  v: number
}

interface Flat {
  at: (t: number) => UV
  length: number
}

type Chord = [Point, Point]

interface Mapped {
  pts: Point[]
  refs: Point[]
  // the straight links a bar hangs by
  links?: Chord[]
}

interface Anchor {
  u: number
  uSide: Side
  v: number
  vSide: Side
  point: Point
  curve: Curve
  t: number
}

interface SpineStep {
  k: number
  enter: Side
}

// The way from one foot of a piece to the other, and what hangs from it
interface Strand {
  spine: SpineStep[]
  // what each node's drawn length and each link is multiplied by, which makes
  // a loop as long as the same sequence of backbone
  stretch: number
  length: number
  tA: number
  tB: number
  rest: number[][]
}

// A piece to be placed: off the backbone a loop with the stance it best takes,
// or any other
type Item =
  | { strand: Strand; stance: Stance; reach: number }
  | { members: number[]; reach: number }

interface Mark {
  met: Conflict
  placed: number
  later: number
  ink: number
  fineInk: number
}

interface Placed {
  strand: Strand
  stance: Stance
}

// How a loop stands on its feet: its legs `leg` to either side of an axis
// leaning `lean` from upright
interface Stance {
  leg: number
  lean: number
}

const UPRIGHT: Stance = { leg: LEG, lean: 0 }
const STANCES: Stance[] = LEANS.flatMap(lean =>
  LEGS.map(leg => ({ leg, lean })),
).filter(({ leg, lean }) => Math.abs(lean) + leg <= LEAST_RISE + 1e-9)
// a loop this many times its gap is an arc whose ends meet the gap at the
// angle upright legs do
const ARC_MOST = 1.5 * Math.PI * Math.SQRT1_2

// What a piece stands on: the curve its feet are on, and `home`, the side of
// the backbone it starts from, 0 where it starts on the backbone
interface Stand {
  frame: Curve
  feet: Point[]
  home: number
  // how near its feet it may touch others, in lane gaps
  neck: number
}

interface Placing {
  stand: Stand
  candidates: Candidate[]
}

function other(side: Side): Side {
  return side ? 0 : 1
}

function unit(a: Point, b: Point): Point {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const m = Math.hypot(dx, dy) || 1
  return { x: dx / m, y: dy / m }
}

function lerp(a: Point, b: Point, f: number): Point {
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }
}

function turn(p: Point, q: Point, r: Point) {
  return (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x)
}

function crosses(a: Point, b: Point, c: Point, d: Point) {
  return turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0
}

function fromSegment(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const length2 = dx * dx + dy * dy
  const f =
    length2 > 0
      ? Math.max(
          0,
          Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length2),
        )
      : 0
  return Math.hypot(p.x - a.x - f * dx, p.y - a.y - f * dy)
}

function centroidOf(pts: Point[]): Point {
  let x = 0
  let y = 0
  for (const p of pts) {
    x += p.x
    y += p.y
  }
  return { x: x / pts.length, y: y / pts.length }
}

function arcLengths(pts: Point[]) {
  const arc = new Float64Array(pts.length)
  for (let i = 1; i < pts.length; i++) {
    arc[i] =
      arc[i - 1]! +
      Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y)
  }
  return arc
}

function polylineLength(pts: Point[]) {
  return arcLengths(pts)[pts.length - 1] ?? 0
}

// arc angle theta in (0, 2pi) with L/c = theta / (2 sin(theta/2))
function arcAngle(ratio: number) {
  let lo = 1e-6
  let hi = 2 * Math.PI - 1e-6
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2
    if (mid / (2 * Math.sin(mid / 2)) < ratio) {
      lo = mid
    } else {
      hi = mid
    }
  }
  return (lo + hi) / 2
}

// arc length of the circular arc with chord c and sagitta s
function archLength(c: number, s: number) {
  if (c < 1e-9) {
    return Math.PI * s
  }
  const R = ((c * c) / 4 + s * s) / (2 * s)
  const theta = 2 * Math.asin(Math.min(1, c / (2 * R)))
  return R * (s > R ? 2 * Math.PI - theta : theta)
}

// from (0, 0) to (c, 0) in `length` along a circular arc
function arcFlat(c: number, length: number): Flat {
  const theta = arcAngle(length / c)
  const R = length / theta
  const cv = -R * Math.cos(theta / 2)
  return {
    at: t => {
      const a = t / R - theta / 2
      return { u: c / 2 + R * Math.sin(a), v: cv + R * Math.cos(a) }
    },
    length,
  }
}

// From (0, 0) to (c, 0) in `length` along two straight legs and the arc of the
// circle both touch. Undefined where a leg would have to run backwards, the
// circle being too small to reach from foot to foot.
function loopFlat(
  c: number,
  length: number,
  { leg, lean }: Stance,
): Flat | undefined {
  const out = lean - leg
  const back = lean + leg
  // along each leg from its foot, and from the leg to the circle's centre
  const p = { u: Math.sin(out), v: Math.cos(out) }
  const q = { u: Math.sin(back), v: Math.cos(back) }
  const np = { u: p.v, v: -p.u }
  const nq = { u: -q.v, v: q.u }
  // s p + R np = (c, 0) + t q + R nq, so the legs are s = s0 + s1 R and
  // t = t0 + t1 R
  const det = q.u * p.v - p.u * q.v
  const solve = (u: number, v: number) => ({
    s: (q.u * v - u * q.v) / det,
    t: (p.u * v - u * p.v) / det,
  })
  const k0 = solve(c, 0)
  const k1 = solve(nq.u - np.u, nq.v - np.v)
  const sweep = Math.PI + 2 * leg
  const R = (length - k0.s - k0.t) / (k1.s + k1.t + sweep)
  const s = k0.s + k1.s * R
  const t = k0.t + k1.t * R
  if (!(R > 0) || s < 0 || t < 0) {
    return undefined
  }
  const centre = { u: s * p.u + R * np.u, v: s * p.v + R * np.v }
  return {
    at: d => {
      if (d <= s) {
        return { u: p.u * d, v: p.v * d }
      }
      if (d >= length - t) {
        return { u: c + q.u * (length - d), v: q.v * (length - d) }
      }
      const a = (d - s) / R
      const cos = Math.cos(a)
      const sin = Math.sin(a)
      return {
        u: centre.u + R * (p.u * sin - np.u * cos),
        v: centre.v + R * (p.v * sin - np.v * cos),
      }
    },
    length,
  }
}

// How far the circle of a loop of `length` on one foot stands from the foot,
// and its radius
function circleOf(length: number, leg: number) {
  const radius = length / (2 / Math.tan(leg) + Math.PI + 2 * leg)
  return { radius, away: radius / Math.sin(leg) }
}

// How deep an arch stands over a gap of `c`
function archDepth(c: number, gap: number) {
  return Math.max(MIN_DEPTH * gap, Math.min(BOW * c, BOW_CAP * gap))
}

function lineFlat(
  u0: number,
  v0: number,
  du: number,
  dv: number,
  length: number,
): Flat {
  return { at: t => ({ u: u0 + du * t, v: v0 + dv * t }), length }
}

const sideKey = (k: number, s: Side) => k * 2 + s

// A placed curve: dense samples with cumulative arc length and outward normals.
class Curve {
  readonly arc: Float64Array
  readonly total: number

  constructor(
    readonly pts: Point[],
    readonly normals: Point[],
    readonly straight = false,
  ) {
    this.arc = arcLengths(pts)
    this.total = this.arc[pts.length - 1] ?? 0
  }

  private segment(t: number) {
    const { arc } = this
    let lo = 1
    let hi = arc.length - 1
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (arc[mid]! < t) {
        lo = mid + 1
      } else {
        hi = mid
      }
    }
    return lo
  }

  private fraction(i: number, t: number) {
    const span = this.arc[i]! - this.arc[i - 1]!
    return span > 0 ? (t - this.arc[i - 1]!) / span : 0
  }

  pointAt(t: number): Point {
    const { pts } = this
    const last = pts.length - 1
    if (last === 0) {
      return { ...pts[0]! }
    }
    if (t <= 0) {
      const d = unit(pts[0]!, pts[1]!)
      return { x: pts[0]!.x + d.x * t, y: pts[0]!.y + d.y * t }
    }
    if (t >= this.total) {
      const d = unit(pts[last - 1]!, pts[last]!)
      const r = t - this.total
      return { x: pts[last]!.x + d.x * r, y: pts[last]!.y + d.y * r }
    }
    const i = this.segment(t)
    return lerp(pts[i - 1]!, pts[i]!, this.fraction(i, t))
  }

  normalAt(t: number): Point {
    const { normals } = this
    if (normals.length === 1 || t <= 0) {
      return normals[0]!
    }
    if (t >= this.total) {
      return normals[normals.length - 1]!
    }
    const i = this.segment(t)
    const { x, y } = lerp(normals[i - 1]!, normals[i]!, this.fraction(i, t))
    const m = Math.hypot(x, y) || 1
    return { x: x / m, y: y / m }
  }
}

// A polyline's outward normals: the perpendicular pointing away from its
// centroid where the shape is fat enough to say, else the frame's own outward.
function outwardNormals(pts: Point[], outRef: Point[]): Point[] {
  const centroid = centroidOf(pts)
  return pts.map((p, i) => {
    const t = unit(
      pts[Math.max(0, i - 1)]!,
      pts[Math.min(pts.length - 1, i + 1)]!,
    )
    const n = { x: -t.y, y: t.x }
    const rx = p.x - centroid.x
    const ry = p.y - centroid.y
    const rm = Math.hypot(rx, ry)
    const dot = n.x * rx + n.y * ry
    const ref = outRef[i]!
    const sign =
      rm > 1e-9 && Math.abs(dot) > 0.3 * rm
        ? Math.sign(dot)
        : Math.sign(n.x * ref.x + n.y * ref.y) || 1
    return { x: n.x * sign, y: n.y * sign }
  })
}

// the flat curve carried into the frame from arc length tA, outward by sign,
// sampled every `step` at most
function mapFlat(
  frame: Curve,
  tA: number,
  sign: number,
  flat: Flat,
  step: number,
): Mapped {
  const n = Math.max(
    1,
    Math.ceil(flat.length / Math.min(step, Math.max(flat.length / 24, 0.5))),
  )
  const pts: Point[] = []
  const refs: Point[] = []
  for (let i = 0; i <= n; i++) {
    const { u, v } = flat.at((flat.length * i) / n)
    const q = frame.pointAt(tA + u)
    const nr = frame.normalAt(tA + u)
    const ox = nr.x * sign
    const oy = nr.y * sign
    pts.push({ x: q.x + ox * v, y: q.y + oy * v })
    refs.push({ x: ox, y: oy })
  }
  return { pts, refs }
}

// A candidate drawing, sampled coarsely for the clearance check and at full
// density once chosen
type Candidate = ((step: number) => Mapped) & { slid?: boolean }

// the flat curve whose image in a curved frame has the asked length, within
// a tenth of a percent or six tries
function fitted(
  frame: Curve,
  tA: number,
  sign: number,
  make: (length: number) => Flat,
  length: number,
  step: number,
): Mapped {
  let flatLength = length
  let mapped = mapFlat(frame, tA, sign, make(flatLength), step)
  if (frame.straight) {
    return mapped
  }
  for (let i = 0; i < 6; i++) {
    const got = polylineLength(mapped.pts)
    if (!(got > 0) || Math.abs(got / length - 1) < 1e-3) {
      break
    }
    flatLength *= length / got
    mapped = mapFlat(frame, tA, sign, make(flatLength), step)
  }
  return mapped
}

function depths(from: number, n: number, gap: number) {
  return Array.from({ length: n }, (_, i) => from + (i * gap) / 2)
}

function spanOf(anchors: Anchor[]) {
  if (anchors.length === 0) {
    return Infinity
  }
  let lo = Infinity
  let hi = -Infinity
  for (const a of anchors) {
    lo = Math.min(lo, a.point.x)
    hi = Math.max(hi, a.point.x)
  }
  return hi - lo
}

function cellKey(gx: number, gy: number) {
  return (gx * 73856093) ^ (gy * 19349663)
}

interface Segment {
  a: Point
  b: Point
  curve: Curve
  link: boolean
}

// What a drawing runs into: how often two pieces cross, which reads as if they
// joined, how often a bare link crosses one, and at how many points two come
// too near
interface Conflict {
  crossings: number
  linkCrossings: number
  touches: number
}

const NOTHING: Conflict = { crossings: 0, linkCrossings: 0, touches: 0 }

const plus = (a: Conflict, b: Conflict): Conflict => ({
  crossings: a.crossings + b.crossings,
  linkCrossings: a.linkCrossings + b.linkCrossings,
  touches: a.touches + b.touches,
})

const worse = (a: Conflict, b: Conflict) =>
  a.crossings - b.crossings ||
  a.linkCrossings - b.linkCrossings ||
  a.touches - b.touches

// The curves placed so far, as segments no longer than half a cell, so that
// what comes within a cell of a point lies in the cells around it
class Ink {
  private readonly cells = new Map<number, Segment[]>()
  private readonly lists: Segment[][] = []

  constructor(readonly cell: number) {}

  get size() {
    return this.lists.length
  }

  // Takes back what was added since it was `size`
  trim(size: number) {
    while (this.lists.length > size) {
      this.lists.pop()!.pop()
    }
  }

  add(pts: Point[], curve: Curve, link = false) {
    const step = this.cell / 4
    const longest = this.cell / 2
    let a = pts[0]!
    for (let i = 1; i < pts.length; i++) {
      const b = pts[i]!
      const length = Math.hypot(b.x - a.x, b.y - a.y)
      if (length >= step || i === pts.length - 1) {
        const n = Math.max(1, Math.ceil(length / longest))
        for (let k = 0; k < n; k++) {
          this.put({
            a: lerp(a, b, k / n),
            b: lerp(a, b, (k + 1) / n),
            curve,
            link,
          })
        }
        a = b
      }
    }
  }

  private put(segment: Segment) {
    const { a, b } = segment
    const key = cellKey(
      Math.floor((a.x + b.x) / 2 / this.cell),
      Math.floor((a.y + b.y) / 2 / this.cell),
    )
    const list = this.cells.get(key) ?? []
    if (list.length === 0) {
      this.cells.set(key, list)
    }
    list.push(segment)
    this.lists.push(list)
  }

  // What a path from foot to foot runs into: another curve it crosses, or one
  // it comes within a lane of. It may lie along the curve it stands on but not
  // cross it. Counts no further than `most` crossings
  meets(
    pts: Point[],
    { frame, feet, neck }: Stand,
    gap: number,
    most: number,
  ): Conflict {
    const clear = CLEAR * gap
    let crossings = 0
    let linkCrossings = 0
    let touches = 0
    for (let i = 1; i < pts.length && crossings <= most; i++) {
      const from = pts[i - 1]!
      const to = pts[i]!
      const mid = lerp(from, to, 0.5)
      let off = Infinity
      for (const foot of feet) {
        off = Math.min(off, Math.hypot(mid.x - foot.x, mid.y - foot.y))
      }
      if (off < FOOT * gap) {
        continue
      }
      const lowX = Math.min(from.x, to.x)
      const highX = Math.max(from.x, to.x)
      const lowY = Math.min(from.y, to.y)
      const highY = Math.max(from.y, to.y)
      let touched = off <= neck * gap
      const cx = Math.floor(mid.x / this.cell)
      const cy = Math.floor(mid.y / this.cell)
      for (let gx = cx - 1; gx <= cx + 1; gx++) {
        for (let gy = cy - 1; gy <= cy + 1; gy++) {
          for (const { a, b, curve, link } of this.cells.get(cellKey(gx, gy)) ??
            []) {
            if (
              (a.x < lowX && b.x < lowX) ||
              (a.x > highX && b.x > highX) ||
              (a.y < lowY && b.y < lowY) ||
              (a.y > highY && b.y > highY)
                ? false
                : crosses(from, to, a, b)
            ) {
              crossings += link ? 0 : 1
              linkCrossings += link ? 1 : 0
            }
            if (!touched && curve !== frame && fromSegment(mid, a, b) < clear) {
              touched = true
              touches++
            }
          }
        }
      }
    }
    return { crossings, linkCrossings, touches }
  }
}

// How far across a strand is drawn: its gap, or about the circle it closes
const reachOf = ({ length, tA, tB }: Strand) => Math.max(tB - tA, length / 3)

// The stances a loop of `length` may try: all but those that would close it
// narrower than two lanes, its legs lying on each other
const stancesFor = (length: number, gap: number) =>
  STANCES.filter((way, i) => i === 0 || circleOf(length, way.leg).radius >= gap)

// The ways a loop of `length` between feet `c` apart could stand to one side of
// the frame. One too short for legs is an arc, at least as deep as an arch over
// the same gap
function loops(
  frame: Curve,
  tA: number,
  sign: number,
  c: number,
  length: number,
  gap: number,
  ways: readonly Stance[],
): Candidate[] {
  if (length < ARC_MOST * c) {
    const L = Math.max(length, archLength(c, archDepth(c, gap)))
    return [step => fitted(frame, tA, sign, l => arcFlat(c, l), L, step)]
  }
  return ways.flatMap(way => {
    const flat = loopFlat(c, length, way)
    return flat ? [(step: number) => mapFlat(frame, tA, sign, flat, step)] : []
  })
}

// How each loop on the backbone would best stand. Loops on one pair of feet
// share it: one that another has room for goes inside it, its legs that much
// steeper, and those left stand side by side. Between feet a lane or more apart
// they can only go one inside the other.
function stances(strands: Strand[], gap: number): Placed[] {
  const groups: Strand[][] = []
  for (const strand of strands.toSorted((a, b) => a.tA - b.tA)) {
    let i = groups.length - 1
    while (i >= 0 && Math.abs(groups[i]![0]!.tB - strand.tB) >= gap) {
      i = strand.tA - groups[i]![0]!.tA < gap ? i - 1 : -1
    }
    const group =
      i >= 0 && strand.tA - groups[i]![0]!.tA < gap ? groups[i] : undefined
    if (group) {
      group.push(strand)
    } else {
      groups.push([strand])
    }
  }
  const spanOfGroup = ([s]: Strand[]) => s!.tB - s!.tA
  return groups
    .map(group => group.toSorted((a, b) => b.length - a.length))
    .flatMap(group => {
      const apart = spanOfGroup(group) >= gap
      // the least fan that holds them all: with more side by side each has less
      // room, so what fits is asked again
      let nests: Strand[][] = []
      for (let side = 1; side <= group.length; side++) {
        const leg = legOf(side)
        nests = Array.from({ length: side }, () => [])
        const fits = group.every(strand => {
          const nest = nests.find(
            held => held.length === 0 || apart || holds(held, strand, leg, gap),
          )
          nest?.push(strand)
          return nest !== undefined
        })
        if (fits) {
          break
        }
      }
      const leg = legOf(nests.length)
      return nests.flatMap((nest, j) =>
        nest.map((strand, i) => ({
          strand,
          stance: {
            leg: leg * (1 - i / nest.length),
            lean: FAN * ((j + 0.5) / nests.length - 0.5),
          },
        })),
      )
    })
}

const legOf = (side: number) =>
  side === 1 ? LEG : (FAN_SHARE * FAN) / (2 * side)

// Whether the innermost loop of a nest has room for one more inside it, whose
// steeper legs keep it between the legs of the other
function holds(nest: Strand[], strand: Strand, leg: number, gap: number) {
  const n = nest.length + 1
  const outer = circleOf(nest.at(-1)!.length, leg * (1 - (n - 2) / n))
  const inner = circleOf(strand.length, leg * (1 - (n - 1) / n))
  return (
    inner.away <= outer.away ||
    inner.away - outer.away + inner.radius + gap * CLEAR <= outer.radius
  )
}

class Placer {
  private readonly points: (Point[] | undefined)[]
  // each placed point's arc length along its curve
  private readonly params: (number[] | undefined)[]
  private readonly curves: (Curve | undefined)[]
  private readonly links: [number, Side][][][]
  private readonly route: boolean[]
  // what a piece at least a lane gap across keeps clear of, and what smaller
  // ones do
  private readonly ink: Ink
  private readonly fineInk: Ink
  private readonly laneGap: number
  // the nodes placed, in order, what they ran into, and the small pieces to
  // place once the rest are
  private readonly placed: number[] = []
  private readonly later: { members: number[]; centre: Point }[] = []
  private met = NOTHING
  private trying = false
  // how long a base of backbone is drawn, the links between its nodes included
  private readonly perBase: number
  readonly backbone: Curve

  constructor(private readonly c: Chains) {
    const { ids, first, count, per, seedX, seedY, backbone, link, bp } = c
    const N = ids.length
    this.laneGap = Math.max(LANE_GAP, c.laneGap)
    this.ink = new Ink(this.laneGap)
    this.fineInk = this.laneGap > LANE_GAP ? new Ink(LANE_GAP) : this.ink
    this.points = Array.from({ length: N }, () => undefined)
    this.params = Array.from({ length: N }, () => undefined)
    this.curves = Array.from({ length: N }, () => undefined)
    this.links = c.links.map((sides, k) =>
      sides.map(out => out.filter(([v]) => v !== k)),
    )
    this.route = ids.map(id => id.startsWith(ROUTE_ID))
    let min = Infinity
    let max = -Infinity
    let bases = 0
    let drawn = 0
    for (let k = 0; k < N; k++) {
      const start = first[k]!
      if (backbone[start] === 0 || Number.isNaN(seedX[start])) {
        continue
      }
      min = Math.min(min, seedX[start]!)
      max = Math.max(max, seedX[start]! + per[k]! * (count[k]! - 1))
      bases += bp[k]!
      drawn += per[k]! * (count[k]! - 1) + link
    }
    this.backbone = new Curve(
      [
        { x: min, y: 0 },
        { x: max, y: 0 },
      ],
      [
        { x: 0, y: 1 },
        { x: 0, y: 1 },
      ],
      true,
    )
    this.perBase = bases > 0 ? drawn / bases : 0
    for (let k = 0; k < N; k++) {
      const start = first[k]!
      if (backbone[start] === 0 || Number.isNaN(seedX[start])) {
        continue
      }
      const pts: Point[] = []
      const ts: number[] = []
      for (let i = 0; i < count[k]!; i++) {
        const x = seedX[start]! + i * per[k]!
        pts.push({ x, y: seedY[start]! })
        ts.push(x - min)
      }
      this.points[k] = pts
      this.params[k] = ts
      this.curves[k] = this.backbone
    }
  }

  static hasBackbone(c: Chains) {
    for (let k = 0; k < c.ids.length; k++) {
      const start = c.first[k]!
      if (c.backbone[start]! !== 0 && !Number.isNaN(c.seedX[start])) {
        return true
      }
    }
    return false
  }

  run() {
    const free: number[] = []
    for (let k = 0; k < this.points.length; k++) {
      if (!this.points[k]) {
        free.push(k)
      }
    }
    const hung: Strand[] = []
    const arches: Item[] = []
    const others: Item[] = []
    const small: number[][] = []
    const pieces = this.componentsOf(free)
      .map(members => ({ members, anchors: this.anchorsOf(members) }))
      .filter(p => p.anchors.length)
    for (const { members, anchors } of pieces) {
      const reach = this.reachOfPiece(members, anchors)
      const strand = this.strandOf(members, anchors)
      if (reach < this.laneGap) {
        small.push(members)
      } else if (strand && this.isArch(strand)) {
        arches.push({ members, reach })
      } else if (strand && this.isLoop(strand)) {
        hung.push(...this.besideIt(strand))
      } else {
        others.push({ members, reach })
      }
    }
    const byReach = (a: Item, b: Item) => a.reach - b.reach
    this.placeAll(arches.sort(byReach))
    const planned = stances(hung, this.laneGap)
      .map(p => ({ ...p, reach: reachOf(p.strand) }))
      .sort((a, b) => b.strand.length - a.strand.length)
    others.sort(byReach)
    this.placeBest([
      // a long loop first, and shorter ones where it leaves room
      [...planned, ...others],
      // or what is narrow first, and wide ones round it
      [...planned, ...others].sort(byReach),
    ])
    small.sort((a, b) => a.length - b.length)
    for (const members of small) {
      this.placePiece(members)
    }
    // which grows as they are placed
    for (const { members, centre } of this.later) {
      this.placePiece(members, centre)
    }
  }

  // Places every piece in the order that leaves the fewest crossings: the ones
  // given, then what met something in the best of those before the rest
  private placeBest(orders: Item[][]) {
    const start = this.mark()
    let best: { order: Item[]; met: Conflict } | undefined
    let last: Item[] = []
    for (let i = 0; i < orders.length && i < MOST_ORDERS; i++) {
      this.undo(start)
      last = orders[i]!
      const blamed = this.placeAll(last)
      const met = this.met
      if (!best || worse(met, best.met) < 0) {
        best = { order: last, met }
      }
      if (blamed.size === 0) {
        break
      }
      if (i === orders.length - 1) {
        orders.push([
          ...last.filter(item => blamed.has(item)),
          ...last.filter(item => !blamed.has(item)),
        ])
      }
    }
    if (best && best.order !== last) {
      this.undo(start)
      this.placeAll(best.order)
    }
  }

  // the items that met something where they were placed
  private placeAll(items: Item[]) {
    const blamed = new Set<Item>()
    for (const item of items) {
      const before = this.met
      if ('strand' in item) {
        this.placeStrand(item.strand, this.onBackbone(item.strand, item.stance))
      } else {
        this.placePiece(item.members)
      }
      if (worse(this.met, before) > 0) {
        blamed.add(item)
      }
    }
    return blamed
  }

  // Where the placement stands, to come back to
  private mark(): Mark {
    return {
      met: this.met,
      placed: this.placed.length,
      later: this.later.length,
      ink: this.ink.size,
      fineInk: this.fineInk.size,
    }
  }

  private undo({ met, placed, later, ink, fineInk }: Mark) {
    this.met = met
    while (this.placed.length > placed) {
      this.points[this.placed.pop()!] = undefined
    }
    this.later.length = later
    this.ink.trim(ink)
    this.fineInk.trim(fineInk)
  }

  private reachOfPiece(members: number[], anchors: Anchor[]) {
    let drawn = 0
    for (const k of members) {
      drawn += this.drawn(k)
    }
    return Math.max(spanOf(anchors), drawn / 3)
  }

  // What hangs from a strand: the longest loops first, then narrow pieces
  // before wide ones. What is too small to run into anything waits
  private placeRest(rest: number[][], centre: Point) {
    const subs = rest.map(members => {
      const span = spanOf(this.anchorsOf(members))
      const drawn = members.reduce((s, k) => s + this.drawn(k), 0)
      return { members, span, drawn, loop: drawn > span }
    })
    subs.sort((a, b) =>
      a.loop && b.loop
        ? b.drawn - a.drawn
        : a.loop !== b.loop
          ? Number(b.loop) - Number(a.loop)
          : a.span - b.span,
    )
    for (const { members, span, drawn } of subs) {
      if (Math.max(span, drawn / 3) < this.laneGap) {
        this.later.push({ members, centre })
      } else {
        this.placePiece(members, centre)
      }
    }
  }

  write(X: Float64Array, Y: Float64Array) {
    const { first } = this.c
    this.points.forEach((pts, k) => {
      pts?.forEach((p, i) => {
        X[first[k]! + i] = p.x
        Y[first[k]! + i] = p.y
      })
    })
  }

  private drawn(k: number) {
    return this.c.per[k]! * (this.c.count[k]! - 1)
  }

  private endIndex(k: number, side: Side) {
    return side ? this.c.count[k]! - 1 : 0
  }

  private isLoop({ length, tA, tB }: Strand) {
    return length > tB - tA + 1e-6
  }

  // Whether a strand is a skip: a deletion's route, or an allele with routes to
  // either side that is short beside its gap
  private isArch({ spine, rest, tA, tB }: Strand) {
    const own = spine.reduce(
      (sum, { k }) => sum + (this.route[k] === true ? 0 : this.drawn(k)),
      0,
    )
    return (
      rest.length === 0 &&
      own < (tB - tA) / 2 &&
      spine.some(({ k }) => this.route[k] === true)
    )
  }

  // How much a piece keeps clear round it: a lane, or where it reaches less
  // far than a few lanes a share of its reach
  private gapOf(strand: Strand) {
    return Math.max(
      LANE_GAP,
      Math.min(reachOf(strand) * REACH_CLEAR, this.laneGap),
    )
  }

  private inkOf(strand: Strand) {
    return reachOf(strand) < this.laneGap ? this.fineInk : this.ink
  }

  // How often a path passes from one side of the backbone to the other, `home`
  // being the side it starts from where it does not start on the backbone. What
  // happens under the backbone's own ink does not show
  private passesBackbone(pts: Point[], home: number, gap: number) {
    let side = home
    let passes = 0
    for (const { y } of pts) {
      const now = Math.abs(y) < FOOT * gap ? side : Math.sign(y)
      passes += side !== 0 && now !== side ? 1 : 0
      side = now
    }
    return passes
  }

  private conflict(
    { pts, links }: Mapped,
    stand: Stand,
    gap: number,
    ink: Ink,
    most: number,
  ): { path: Conflict; links: Conflict } {
    const { frame, feet, home, neck } = stand
    const path = ink.meets(pts, stand, gap, most)
    path.crossings += this.passesBackbone(pts, home, gap)
    if (frame !== this.backbone) {
      const clear = CLEAR * gap
      for (const p of pts) {
        path.touches +=
          Math.abs(p.y) < clear &&
          feet.every(f => Math.hypot(p.x - f.x, p.y - f.y) > neck * gap)
            ? 1
            : 0
      }
    }
    let hung = NOTHING
    for (const [a, b] of links ?? []) {
      const n = Math.max(
        1,
        Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / ((gap * CLEAR) / 2)),
      )
      const line = Array.from({ length: n + 1 }, (_, i) => lerp(a, b, i / n))
      const met = ink.meets(line, stand, gap, Infinity)
      hung = plus(hung, {
        crossings: 0,
        linkCrossings: met.crossings + met.linkCrossings,
        touches: met.touches,
      })
    }
    return { path, links: hung }
  }

  // The first candidate that meets nothing, else the first of those that meet
  // least. A bar is slid off its middle only where the bar itself is clear and
  // its links are not. `follow` lays a candidate and what hangs from it, to
  // count what that meets too
  private choose(
    candidates: Candidate[],
    stand: Stand,
    gap: number,
    ink: Ink,
    follow?: (mapped: Mapped) => void,
  ) {
    const step = (gap * CLEAR) / 2
    let best: { candidate: Candidate; own: Conflict; met: Conflict } | undefined
    let centreClear = false
    for (const candidate of candidates) {
      const slid = candidate.slid === true
      if (slid && !centreClear) {
        continue
      }
      const mapped = candidate(step)
      const { path, links } = this.conflict(
        mapped,
        stand,
        gap,
        ink,
        best?.met.crossings ?? Infinity,
      )
      if (!slid) {
        centreClear = worse(path, NOTHING) === 0
      }
      const own = plus(path, links)
      let met = own
      if (follow && (!best || worse(own, best.met) < 0)) {
        const start = this.mark()
        this.met = own
        follow(mapped)
        met = this.met
        this.undo(start)
      }
      if (!best || worse(met, best.met) < 0) {
        best = { candidate, own, met }
      }
      if (worse(met, NOTHING) === 0) {
        break
      }
    }
    this.met = plus(this.met, best!.own)
    return best!.candidate(gap / 8)
  }

  private anchorsOf(members: number[]): Anchor[] {
    const set = new Set(members)
    const out: Anchor[] = []
    for (const u of members) {
      for (const uSide of SIDES) {
        for (const [v, vSide] of this.links[u]![uSide]!) {
          const pts = this.points[v]
          if (set.has(v) || !pts) {
            continue
          }
          const i = this.endIndex(v, vSide)
          out.push({
            u,
            uSide,
            v,
            vSide,
            point: pts[i]!,
            curve: this.curves[v]!,
            t: this.params[v]![i]!,
          })
        }
      }
    }
    return out
  }

  private componentsOf(members: number[]) {
    const set = new Set(members)
    const seen = new Set<number>()
    const comps: number[][] = []
    for (const s of members) {
      if (seen.has(s)) {
        continue
      }
      const queue = [s]
      seen.add(s)
      for (const u of queue) {
        for (const side of SIDES) {
          for (const [v] of this.links[u]![side]!) {
            if (set.has(v) && !seen.has(v)) {
              seen.add(v)
              queue.push(v)
            }
          }
        }
      }
      comps.push(queue)
    }
    return comps
  }

  // side-consistent BFS over (node, entered side) within the piece; without a
  // target, the path to the farthest state
  private spinePath(
    members: number[],
    from: number,
    fromSide: Side,
    to?: number,
    toExitSide?: Side,
  ): SpineStep[] | undefined {
    const set = new Set(members)
    const reached = (k: number, s: Side) => k === to && other(s) === toExitSide
    const prev = new Map<number, number>([[sideKey(from, fromSide), -1]])
    const queue: [number, Side][] = [[from, fromSide]]
    let far: [number, Side] = [from, fromSide]
    for (const [k, s] of queue) {
      far = [k, s]
      if (to !== undefined && reached(k, s)) {
        break
      }
      for (const [v, t] of this.links[k]![other(s)]!) {
        if (!set.has(v) || prev.has(sideKey(v, t))) {
          continue
        }
        prev.set(sideKey(v, t), sideKey(k, s))
        queue.push([v, t])
      }
    }
    if (to !== undefined && !reached(far[0], far[1])) {
      return undefined
    }
    const path: SpineStep[] = []
    for (let cur = sideKey(far[0], far[1]); cur !== -1; cur = prev.get(cur)!) {
      path.push({ k: cur >> 1, enter: cur % 2 === 1 ? 1 : 0 })
    }
    return path.reverse()
  }

  private loosePath(members: number[], from: number, to: number) {
    const set = new Set(members)
    const prev = new Map<number, number>([[from, -1]])
    const side = new Map<number, Side>([[from, 0]])
    const queue = [from]
    for (const k of queue) {
      if (k === to) {
        break
      }
      for (const s of SIDES) {
        for (const [v, t] of this.links[k]![s]!) {
          if (!set.has(v) || prev.has(v)) {
            continue
          }
          prev.set(v, k)
          side.set(v, t)
          queue.push(v)
        }
      }
    }
    const path: SpineStep[] = []
    for (let cur = to; cur !== -1; cur = prev.get(cur)!) {
      path.push({ k: cur, enter: side.get(cur)! })
    }
    return path.reverse()
  }

  private spineLength(spine: SpineStep[]) {
    const { link } = this.c
    return spine.reduce((s, { k }) => s + this.drawn(k) + link, link)
  }

  // The way through a piece from its first foot to its last, both on one curve,
  // drawn as long as its bases of backbone, or at its nodes' own lengths where
  // those are longer. Undefined where the piece has one foot
  private strandOf(members: number[], anchors: Anchor[]): Strand | undefined {
    const sorted = anchors.toSorted((a, b) => a.t - b.t)
    const A = sorted[0]!
    const last = sorted.at(-1)!
    const apart = last.t - A.t >= 1e-9
    const B = apart
      ? last
      : sorted.find(b => b.u !== A.u || b.uSide !== A.uSide)
    if (!B) {
      return undefined
    }
    const spine =
      this.spinePath(members, A.u, A.uSide, B.u, B.uSide) ??
      this.loosePath(members, A.u, B.u)
    const own = this.spineLength(spine)
    const bases = spine.reduce((sum, { k }) => sum + this.c.bp[k]!, 0)
    const length = Math.max(own, bases * this.perBase)
    const on = new Set(spine.map(({ k }) => k))
    return {
      spine,
      stretch: length / own,
      length,
      tA: A.t,
      tB: B.t,
      rest: this.componentsOf(members.filter(k => !on.has(k))),
    }
  }

  // A loop on the backbone and the loops off it that start and end at its own
  // feet: a second insertion at one base that the graph hangs from the first
  // one's end nodes. Each stands on the backbone as the first does
  private besideIt(first: Strand): Strand[] {
    const near = this.laneGap
    const strands = [first]
    // where on the backbone the ends of nodes near the strands' feet are
    const at = new Map<number, number>()
    for (const strand of strands) {
      let d = strand.stretch * this.c.link
      for (const { k, enter } of strand.spine) {
        const end = d + strand.stretch * this.drawn(k)
        for (const [side, along] of [
          [enter, d],
          [other(enter), end],
        ] as const) {
          if (along < near) {
            at.set(sideKey(k, side), strand.tA)
          } else if (strand.length - along < near) {
            at.set(sideKey(k, side), strand.tB)
          }
        }
        d = end + strand.stretch * this.c.link
      }
      strand.rest = strand.rest.filter(members => {
        const beside = this.standsOn(members, at, strand)
        if (beside) {
          strands.push(beside)
        }
        return !beside
      })
    }
    return strands
  }

  private standsOn(
    members: number[],
    at: ReadonlyMap<number, number>,
    { tA, tB }: Strand,
  ) {
    const own = new Set(members)
    const anchors: Anchor[] = []
    for (const u of members) {
      for (const uSide of SIDES) {
        for (const [v, vSide] of this.links[u]![uSide]!) {
          if (own.has(v)) {
            continue
          }
          const t =
            this.curves[v] === this.backbone
              ? this.params[v]![this.endIndex(v, vSide)]
              : at.get(sideKey(v, vSide))
          if (t === undefined) {
            return undefined
          }
          const point = this.backbone.pointAt(t)
          anchors.push({ u, uSide, v, vSide, point, curve: this.backbone, t })
        }
      }
    }
    const strand = anchors.length ? this.strandOf(members, anchors) : undefined
    return strand &&
      this.isLoop(strand) &&
      reachOf(strand) >= this.laneGap &&
      Math.abs(strand.tA - tA) < this.laneGap &&
      Math.abs(strand.tB - tB) < this.laneGap
      ? strand
      : undefined
  }

  // the spine's chains along the curve from arc length t0, at their own
  // spacing times `stretch`, or a route's times `routeStretch`
  private layAlong(
    spine: SpineStep[],
    curve: Curve,
    t0: number,
    stretch: number,
    routeStretch = stretch,
  ) {
    const { count, per, link } = this.c
    let t = t0
    const all: Point[] = []
    for (const { k, enter } of spine) {
      const step = per[k]! * (this.route[k] === true ? routeStretch : stretch)
      const pts: Point[] = []
      const ts: number[] = []
      for (let i = 0; i < count[k]!; i++) {
        pts.push(curve.pointAt(t + i * step))
        ts.push(t + i * step)
      }
      if (enter === 1) {
        pts.reverse()
        ts.reverse()
      }
      this.points[k] = pts
      this.params[k] = ts
      this.curves[k] = curve
      this.placed.push(k)
      all.push(...pts)
      t += step * (count[k]! - 1) + link * stretch
    }
    return all
  }

  // The ways a loop on the backbone could hang from it, the wanted one first,
  // and last those that are longer
  private onBackbone(strand: Strand, stance: Stance): Placing {
    const { length, tA, tB } = strand
    const frame = this.backbone
    const gap = this.gapOf(strand)
    const place = (L: number, ways: readonly Stance[]) =>
      loops(frame, tA, 1, tB - tA, L, gap, ways)
    return {
      stand: {
        frame,
        feet: [frame.pointAt(tA), frame.pointAt(tB)],
        home: 0,
        neck: LOOP_NECK,
      },
      candidates: [
        ...place(length, [stance, ...stancesFor(length, gap)]),
        ...STRETCHES.flatMap(n => place(length + n * gap, [stance])),
      ],
    }
  }

  // The ways a loop between two points of a loop could stand: each stance out
  // from it and in from it, and last out but longer. One much longer than its gap stands on the
  // chord between its feet, and one near its gap's length follows the curve
  private onLoop(strand: Strand, curve: Curve): Placing {
    const { length, tA, tB } = strand
    const gap = this.gapOf(strand)
    const feet: [Point, Point] = [curve.pointAt(tA), curve.pointAt(tB)]
    const c = Math.hypot(feet[1].x - feet[0].x, feet[1].y - feet[0].y)
    const outward = curve.normalAt((tA + tB) / 2)
    const stands = length > ARC_MOST * (tB - tA)
    const along =
      c > 1e-6 ? unit(feet[0], feet[1]) : { x: outward.y, y: -outward.x }
    const facing = along.y * outward.x - along.x * outward.y > 0 ? 1 : -1
    const normal = { x: along.y * facing, y: -along.x * facing }
    const frame = stands
      ? new Curve(
          [
            feet[0],
            {
              x: feet[0].x + along.x * Math.max(c, 1),
              y: feet[0].y + along.y * Math.max(c, 1),
            },
          ],
          [normal, normal],
          true,
        )
      : curve
    const place = (sign: number, L: number, ways: readonly Stance[]) =>
      stands
        ? loops(frame, 0, sign, c, L, gap, ways)
        : loops(frame, tA, sign, tB - tA, L, gap, ways)
    const y = centroidOf(curve.pts).y
    return {
      // one that stands on its own legs may touch no part of the loop it is on
      stand: { frame, feet, home: Math.sign(y), neck: 2 * NECK },
      candidates: [
        ...stancesFor(length, gap).flatMap(way =>
          [1, -1].flatMap(sign => place(sign, length, [way])),
        ),
        ...STRETCHES.flatMap(n => place(1, length + n * gap, [UPRIGHT])),
      ],
    }
  }

  // Lays a strand the way that meets least, counting what the longer pieces
  // hanging from it would then meet
  private placeStrand(strand: Strand, { stand, candidates }: Placing) {
    const gap = this.gapOf(strand)
    const ink = this.inkOf(strand)
    const lay = (mapped: Mapped) => {
      const stretch =
        (strand.stretch * polylineLength(mapped.pts)) / strand.length
      this.lay(strand, mapped, this.c.link * stretch, stretch, ink)
    }
    const follow = (mapped: Mapped) => {
      this.trying = true
      lay(mapped)
      this.trying = false
    }
    const looks =
      !this.trying &&
      strand.rest.some(m => this.reachOfPiece(m, []) >= this.laneGap)
    lay(this.choose(candidates, stand, gap, ink, looks ? follow : undefined))
  }

  private lay(
    { spine, rest }: Pick<Strand, 'spine' | 'rest'>,
    mapped: Mapped,
    start: number,
    stretch: number,
    ink: Ink,
  ) {
    const curve = new Curve(mapped.pts, outwardNormals(mapped.pts, mapped.refs))
    this.layAlong(spine, curve, start, stretch)
    ink.add(mapped.pts, curve)
    for (const link of mapped.links ?? []) {
      ink.add(link, curve, true)
    }
    this.placeRest(rest, centroidOf(mapped.pts))
  }

  // Lays a strand along an arch from foot to foot: its nodes at their own
  // length in the middle, and any routes that lead to them stretched to fill it
  private layArch(strand: Strand, mapped: Mapped, ink: Ink) {
    const { link } = this.c
    const { spine, stretch } = strand
    const total = polylineLength(mapped.pts)
    const routes = spine.reduce(
      (sum, { k }) => sum + (this.route[k] === true ? this.drawn(k) : 0),
      0,
    )
    const rest = this.spineLength(spine) - routes
    if (routes > 0) {
      const curve = new Curve(
        mapped.pts,
        outwardNormals(mapped.pts, mapped.refs),
      )
      const most = Math.min(1, total / (2 * rest))
      this.layAlong(
        spine,
        curve,
        link * most,
        most,
        (total - rest * most) / routes,
      )
      ink.add(mapped.pts, curve)
      this.placeRest(strand.rest, centroidOf(mapped.pts))
    } else {
      const own = strand.length - 2 * link * stretch
      this.lay(strand, mapped, (total - own) / 2, stretch, ink)
    }
  }

  private placePiece(members: number[], parent?: Point) {
    const { link } = this.c
    const anchors = this.anchorsOf(members)
    if (anchors.length === 0) {
      return
    }
    const shared = anchors.every(a => a.curve === anchors[0]!.curve)
      ? anchors[0]!.curve
      : undefined
    let frame: Curve
    let sign = 1
    let on = anchors
    if (shared) {
      frame = shared
    } else {
      // A piece between curves hangs on the chord, and its links stay long.
      // Relaxing just these pieces over their links with the rest held
      // stretched the junction nodes across the gap instead: on the KIV-2
      // eight-haplotype cut, chain length error 0.3% to 57% and node
      // crossings 22 to 48. Hanging the piece on the curve with most anchors
      // more than doubled that cut's link crossings.
      const sorted = anchors.toSorted(
        (a, b) => a.point.x - b.point.x || a.point.y - b.point.y,
      )
      const a = sorted[0]!.point
      const b = sorted.at(-1)!.point
      const chord = Math.hypot(b.x - a.x, b.y - a.y)
      const u = chord > 1e-9 ? unit(a, b) : { x: 1, y: 0 }
      const n = { x: -u.y, y: u.x }
      const mid = lerp(a, b, 0.5)
      sign = anchors.some(x => x.curve === this.backbone)
        ? Math.sign(n.y) || 1
        : !parent || (mid.x - parent.x) * n.x + (mid.y - parent.y) * n.y >= 0
          ? 1
          : -1
      frame = new Curve(
        [a, chord > 1e-9 ? b : { x: a.x + 1, y: a.y }],
        [n, n],
        true,
      )
      on = sorted.map(x => ({
        ...x,
        t: (x.point.x - a.x) * u.x + (x.point.y - a.y) * u.y,
      }))
    }
    const strand = this.strandOf(members, on)
    const home = frame === this.backbone ? 0 : 1
    if (!strand) {
      this.placeTip(members, on[0]!, frame, sign, home)
      return
    }
    const { spine, length: L, tA, tB, rest, stretch } = strand
    const c = tB - tA
    const gap = this.gapOf(strand)
    const ink = this.inkOf(strand)
    const feet = [frame.pointAt(tA), frame.pointAt(tB)]
    const stand = { frame, feet, home, neck: NECK }
    const arches = (side: number) =>
      depths(archDepth(c, gap), 12, gap).map(
        d => (step: number) =>
          mapFlat(frame, tA, side, arcFlat(c, archLength(c, d)), step),
      )
    if (this.isArch(strand)) {
      const side = frame === this.backbone ? -1 : sign
      this.layArch(strand, this.choose(arches(side), stand, gap, ink), ink)
    } else if (this.isLoop(strand)) {
      this.placeStrand(
        strand,
        shared === this.backbone
          ? this.onBackbone(strand, UPRIGHT)
          : shared
            ? this.onLoop(strand, shared)
            : {
                stand,
                candidates: [sign, -sign].flatMap(side =>
                  loops(frame, tA, side, c, L, gap, stancesFor(L, gap)),
                ),
              },
      )
    } else if (L > c / 2) {
      // near as long as its gap
      this.layArch(strand, this.choose(arches(sign), stand, gap, ink), ink)
    } else {
      const bar = L - 2 * link * stretch
      const d0 = archDepth(c - bar, gap)
      const room = (c - bar) / 2
      const hang = (d: number, slide: number) => (step: number) =>
        fitted(
          frame,
          tA,
          sign,
          length =>
            lineFlat(c / 2 + slide * room - length / 2, d, 1, 0, length),
          bar,
          step,
        )
      const linked = (d: number, slide: number): Candidate =>
        Object.assign(
          (step: number): Mapped => {
            const hung = hang(d, slide)(step)
            return {
              ...hung,
              links: [
                [feet[0]!, hung.pts[0]!],
                [hung.pts.at(-1)!, feet[1]!],
              ],
            }
          },
          { slid: slide !== 0 },
        )
      const mapped = this.choose(
        depths(d0, 12, gap).flatMap(d =>
          BAR_SLIDES.map(slide => linked(d, slide)),
        ),
        stand,
        gap,
        ink,
      )
      this.lay({ spine, rest }, mapped, 0, stretch, ink)
    }
  }

  private placeTip(
    members: number[],
    anchor: Anchor,
    frame: Curve,
    sign: number,
    home: number,
  ) {
    const { count, link } = this.c
    const spine = this.spinePath(members, anchor.u, anchor.uSide)!
    const on = new Set(spine.map(({ k }) => k))
    const length = this.spineLength(spine)
    const strand: Strand = {
      spine,
      stretch: 1,
      length,
      tA: anchor.t,
      tB: anchor.t,
      rest: this.componentsOf(members.filter(k => !on.has(k))),
    }
    // on past the end of the node it leaves
    const next = anchor.vSide
      ? Math.max(0, count[anchor.v]! - 2)
      : Math.min(1, count[anchor.v]! - 1)
    const dirU = anchor.t >= this.params[anchor.v]![next]! ? 1 : -1
    const gap = this.gapOf(strand)
    const ink = this.inkOf(strand)
    const mapped = this.choose(
      [TIP_ANGLE, ...LEGS].flatMap(angle =>
        [dirU, -dirU].map(
          way => (step: number) =>
            fitted(
              frame,
              anchor.t,
              sign,
              l => lineFlat(0, 0, way * Math.cos(angle), Math.sin(angle), l),
              length,
              step,
            ),
        ),
      ),
      { frame, feet: [anchor.point], home, neck: NECK },
      gap,
      ink,
    )
    this.lay(strand, mapped, link * strand.stretch, strand.stretch, ink)
  }
}

// Initial positions per point, NaN where the placement reached nothing.
export function stressPlacement(c: Chains) {
  const X = new Float64Array(c.n).fill(NaN)
  const Y = new Float64Array(c.n).fill(NaN)
  if (Placer.hasBackbone(c)) {
    const placer = new Placer(c)
    placer.run()
    placer.write(X, Y)
  }
  return { X, Y }
}
