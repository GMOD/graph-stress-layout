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
// - Loops near one another are weighed together and stand side by side, leaning
//   and narrowed to make room, and one goes round another only where side by side
//   they would cross, as two between one pair of feet do.
// - A piece near its gap's length follows an arch under it, and a much shorter
//   one is a straight bar, hung deeper the wider the gap so its links leave the
//   lane.
// - One anchor gives a straight tip.
// - Any other piece takes, of the ways it could stand, the first that crosses
//   nothing and touches nothing, else the one with the fewest crossings.
//
// What a spine leaves unplaced becomes pieces anchored on it, so nesting
// recurses. Components with no backbone stay NaN for the engine's random start.

// the gap between two lanes in drawn units where the request states no pane, and
// the most one keeps that is too small to be seen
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
const LEAST_RISE = radians(76)
// How long a loop of no bases would be drawn, in px, so that one of a few can be
// seen. Every loop is that much longer than its bases, so the longer of
// two is the one of more bases
const LEAST_LOOP_PX = 40
// The stances loops near each other are weighed at together, how many loops at
// most, and what one inside another counts for beside the lean and the narrowing
// that would stand it alongside
const PLAN_LEGS = [45, 38, 32, 26, 21, 17, 14, 11].map(radians)
const PLAN_LEANS = [
  0, 10, -10, 20, -20, 30, -30, 40, -40, 50, -50, 62, -62,
].map(radians)
const MOST_PLANNED = 12
// how far a leg may lean from upright at no cost, past which it lies along the
// backbone and what is drawn on it is over what is drawn there, and what one at
// the furthest counts for
const EASY_RISE = radians(60)
const FLAT_LEG = 3
// what is clear by this much at a pose's few points is clear all along it
const PLAN_CLEAR = 1.1
// how many orders of taking them are tried
const MOST_STARTS = 60
const NESTED = 3
// and what a loop with none of the room its name needs counts for
const NAMELESS = 5
// how much room, in lane gaps, a loop's name needs beside it
const NAME_GAP = 4
// how deep a loop hangs per unit of its length at those stances, at the most
const LOOP_DEPTH = 0.43
// the share of the room a drawing has that its arches may take, however much its
// loops are drawn in (flattenArches)
const ARCH_ROOM = 0.35
// how much smaller than its backbone alone a drawing is fitted before its lines
// are spaced again for it
const REFITTED_FROM = 1.2
// how many orders of placing the pieces are tried
const MOST_ORDERS = 6
// how many points and pieces of line may be weighed against each other to find
// where the pieces of one order go. A count and not a time, so a drawing is the
// same wherever it is laid out. Past it a piece hangs the first way it could
const MOST_WEIGHED = 20_000_000
// a point laid on a curve costs about as much as this many pieces of line looked at
const POINT_WEIGHS = 8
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
  // the bases along it, and how long its own nodes and links draw
  bases: number
  own: number
  // what each node's drawn length and each link is multiplied by, which makes
  // a loop as long as the same sequence of backbone
  stretch: number
  length: number
  tA: number
  tB: number
  rest: number[][]
}

type Sized = Pick<Strand, 'bases' | 'own' | 'tA' | 'tB'>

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
  LEGS.map(leg => (leg === LEG && lean === 0 ? UPRIGHT : { leg, lean })),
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

// how deep along `a`-`b` it meets the line through `c` and `d`
function depthOfCrossing(a: Point, b: Point, c: Point, d: Point) {
  const before = turn(c, d, a)
  return a.y + ((b.y - a.y) * before) / (before - turn(c, d, b))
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

// An arc from foot to foot as long as asked, or as deep as a line needs to be
// clear of the one it stands on
const bowFlat = (c: number, length: number, gap: number) =>
  arcFlat(c, Math.max(length, archLength(c, MIN_DEPTH * gap)))

// How deep an arch stands over a gap of `c`
function archDepth(c: number, gap: number, room = Infinity) {
  return Math.max(
    MIN_DEPTH * gap,
    Math.min(BOW * c, BOW_CAP * gap, ARCH_ROOM * room),
  )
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
    return 0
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
  // the points and pieces of line `meets` has weighed
  weighed = 0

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
    this.weighed += POINT_WEIGHS * pts.length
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
          const near = this.cells.get(cellKey(gx, gy)) ?? []
          this.weighed += near.length
          for (const { a, b, curve, link } of near) {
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
// the frame. Upright, one too short for legs that far apart is an arc
function loops(
  frame: Curve,
  tA: number,
  sign: number,
  c: number,
  length: number,
  gap: number,
  ways: readonly Stance[],
): Candidate[] {
  const arc: Candidate[] =
    length < ARC_MOST * c
      ? [step => fitted(frame, tA, sign, l => bowFlat(c, l, gap), length, step)]
      : []
  return ways.flatMap(way => {
    if (way === UPRIGHT) {
      const upright = arc.length ? undefined : loopFlat(c, length, way)
      return upright
        ? [(step: number) => mapFlat(frame, tA, sign, upright, step)]
        : arc
    }
    const flat = loopFlat(c, length, way)
    return flat ? [(step: number) => mapFlat(frame, tA, sign, flat, step)] : []
  })
}

// A stance a loop on the backbone could take, as a line from foot to foot
interface Pose {
  stance: Stance
  line: Point[]
  // how far it leans and narrows from upright, and how flat a leg of it lies
  bend: number
  lo: number
  hi: number
  // what it keeps clear round it
  gap: number
  runs: Run[]
}

// Segments `from` to `to` of a pose's line and the box they are in, by which
// what is out of reach of them all is passed over at once
interface Run {
  from: number
  to: number
  minX: number
  maxX: number
  minY: number
  maxY: number
}

// samples of a pose's line, and how many segments a run of it has
const POSE_POINTS = 36
const RUN = 6

function runsOf(line: Point[]) {
  const runs: Run[] = []
  for (let from = 1; from < line.length; from += RUN) {
    const to = Math.min(from + RUN, line.length)
    const run = {
      from,
      to,
      minX: Infinity,
      maxX: -Infinity,
      minY: Infinity,
      maxY: -Infinity,
    }
    for (let i = from - 1; i < to; i++) {
      const { x, y } = line[i]!
      run.minX = Math.min(run.minX, x)
      run.maxX = Math.max(run.maxX, x)
      run.minY = Math.min(run.minY, y)
      run.maxY = Math.max(run.maxY, y)
    }
    runs.push(run)
  }
  return runs
}

// how near a run the point (x, y) could be, at the least
const outOf = (run: Run, x: number, y: number) =>
  Math.max(run.minX - x, x - run.maxX, run.minY - y, y - run.maxY)

function posesOf(strand: Strand, lane: number): Pose[] {
  const { length, tA, tB } = strand
  const gap = Math.min(lane, reachOf(strand) * REACH_CLEAR)
  const c = tB - tA
  return PLAN_LEANS.flatMap(lean =>
    PLAN_LEGS.map(leg => (leg === LEG && lean === 0 ? UPRIGHT : { leg, lean })),
  )
    .flatMap((stance): Pose[] => {
      const { leg, lean } = stance
      const upright = stance === UPRIGHT
      const shape =
        upright && length < ARC_MOST * c
          ? bowFlat(c, length, gap)
          : Math.abs(lean) + leg <= LEAST_RISE + 1e-9 &&
              (upright || circleOf(length, leg).radius >= gap)
            ? loopFlat(c, length, stance)
            : undefined
      if (!shape) {
        return []
      }
      const line = Array.from({ length: POSE_POINTS + 1 }, (_, i) => {
        const { u, v } = shape.at((shape.length * i) / POSE_POINTS)
        return { x: tA + u, y: v }
      })
      const lo = line.reduce((m, p) => Math.min(m, p.x), Infinity) - gap
      const hi = line.reduce((m, p) => Math.max(m, p.x), -Infinity) + gap
      const flat = Math.max(0, Math.abs(lean) + leg - EASY_RISE)
      const bend =
        (1 - leg / LEG) ** 2 +
        (lean / LEAST_RISE) ** 2 +
        FLAT_LEG * (flat / (LEAST_RISE - EASY_RISE)) ** 2
      return [{ stance, line, bend, lo, hi, gap, runs: runsOf(line) }]
    })
    .sort((a, b) => a.bend - b.bend)
}

// whether `p` is inside the loop a line closes
function inside(p: Point, line: Point[]) {
  let within = false
  for (let i = 0, j = line.length - 1; i < line.length; j = i++) {
    const a = line[i]!
    const b = line[j]!
    if (
      a.y > p.y !== b.y > p.y &&
      p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x
    ) {
      within = !within
    }
  }
  return within
}

// How far short of the room its name needs beside it a loop comes: for one round
// another, on its right, so that what they have to spare is in one place, and for
// two alongside, where they come nearest past their feet
function tightness(p: Pose, q: Pose, gap: number, nested: boolean) {
  const a = p.line
  const b = q.line
  if (nested) {
    const side = Math.abs(rightOf(a) - rightOf(b))
    return Math.max(0, 1 - side / (NAME_GAP * gap))
  }
  let least = NAME_GAP * gap
  for (const at of a) {
    if (offFeet(at.x, at.y, a) > LOOP_NECK * gap) {
      for (const run of q.runs) {
        if (outOf(run, at.x, at.y) < least) {
          for (let j = run.from; j < run.to; j++) {
            least = Math.min(least, fromSegment(at, b[j - 1]!, b[j]!))
          }
        }
      }
    }
  }
  return 1 - least / (NAME_GAP * gap)
}

// how far (x, y) is from the nearer foot of a pose's line
const offFeet = (x: number, y: number, line: Point[]) =>
  Math.min(
    Math.hypot(x - line[0]!.x, y),
    Math.hypot(x - line[line.length - 1]!.x, y),
  )

const rightOf = (line: Point[]) =>
  line.reduce((most, { x }) => Math.max(most, x), -Infinity)

// What two poses cost beside each other: most for a crossing, less for each
// sample too near, and least for one inside the other, which leaves the less room
// round it the larger a `share` of the other's length it is, and nothing where
// its feet are `between` the other's and it can hang nowhere else
function clash(p: Pose, q: Pose, share: number, between: boolean) {
  const gap = Math.min(p.gap, q.gap)
  if (p.hi < q.lo || q.hi < p.lo) {
    return 0
  }
  const clear = PLAN_CLEAR * CLEAR * gap
  let crossings = 0
  let near = 0
  const a = p.line
  const b = q.line
  for (let i = 1; i < a.length; i++) {
    const from = a[i - 1]!
    const to = a[i]!
    const midY = (from.y + to.y) / 2
    const midX = (from.x + to.x) / 2
    const lowX = Math.min(from.x, to.x)
    const highX = Math.max(from.x, to.x)
    if (highX < q.lo || lowX > q.hi) {
      continue
    }
    const lowY = Math.min(from.y, to.y)
    const highY = Math.max(from.y, to.y)
    const mid = { x: midX, y: midY }
    const free = offFeet(midX, midY, a) > LOOP_NECK * gap
    let closest = Infinity
    for (const run of q.runs) {
      if (
        run.maxX >= lowX &&
        run.minX <= highX &&
        run.maxY >= lowY &&
        run.minY <= highY
      ) {
        for (let j = run.from; j < run.to; j++) {
          const c = b[j - 1]!
          const d = b[j]!
          crossings +=
            crosses(from, to, c, d) &&
            depthOfCrossing(from, to, c, d) >= FOOT * gap
              ? 1
              : 0
        }
      }
      if (free && closest > clear && outOf(run, midX, midY) < clear) {
        for (let j = run.from; j < run.to; j++) {
          closest = Math.min(closest, fromSegment(mid, b[j - 1]!, b[j]!))
        }
      }
    }
    near += closest < clear ? 1 : 0
  }
  const middle = POSE_POINTS / 2
  const nested = inside(a[middle]!, b) || inside(b[middle]!, a)
  return (
    crossings * 1e6 +
    near * 1e3 +
    tightness(p, q, gap, nested) * (nested ? NAMELESS : 1) +
    (nested && !between ? NESTED * share ** 2 : 0)
  )
}

// How each loop on the backbone would best stand. Loops near enough to run into
// one another are weighed together: of the ways they can all stand, the one with
// the fewest crossings, then the one that keeps them apart, then the one with
// least leaning, narrowing and going one inside the other. More than a few are
// left to find their places one after another
function stances(strands: Strand[], gap: number): Placed[] {
  const clusters: Strand[][] = []
  let end = -Infinity
  const reached = (s: Strand) => ({
    lo: s.tA - s.length / 2,
    hi: s.tB + s.length / 2,
  })
  for (const strand of strands.toSorted(
    (a, b) => reached(a).lo - reached(b).lo,
  )) {
    const { lo, hi } = reached(strand)
    if (lo < end) {
      clusters.at(-1)!.push(strand)
    } else {
      clusters.push([strand])
    }
    end = Math.max(end, hi)
  }
  return clusters.flatMap(cluster =>
    cluster.length > MOST_PLANNED
      ? cluster.map(strand => ({ strand, stance: UPRIGHT }))
      : planned(cluster, gap),
  )
}

// The poses that together cost least, of those found from many starts: the loops
// taken in one order after another, each to the pose that costs least beside
// those before it, and then each pair of them to the two that cost least beside
// the rest, until no pair can do better
function planned(cluster: Strand[], gap: number): Placed[] {
  const weighed = cluster
    .toSorted((a, b) => b.length - a.length)
    .map(strand => ({ strand, poses: posesOf(strand, gap) }))
    .filter(({ poses }) => poses.length > 0)
  const costs = weighed.map(({ poses, strand }, i) =>
    weighed.slice(0, i).map(before => ({
      width: poses.length,
      share: strand.length / before.strand.length,
      between: isBetween(strand, before.strand, gap),
      known: new Float64Array(poses.length * before.poses.length).fill(-1),
    })),
  )
  const cost = (i: number, a: number, j: number, b: number): number => {
    if (i < j) {
      return cost(j, b, i, a)
    }
    const { width, share, between, known } = costs[i]![j]!
    const at = b * width + a
    if (known[at]! < 0) {
      known[at] = clash(
        weighed[i]!.poses[a]!,
        weighed[j]!.poses[b]!,
        share,
        between,
      )
    }
    return known[at]!
  }
  let best = Infinity
  let chosen = weighed.map(() => 0)
  for (const order of ordersOf(weighed.length)) {
    const found = settled(
      weighed.map(({ poses, strand }) =>
        poses.map(
          ({ bend }) => (bend * strand.length) / weighed[0]!.strand.length,
        ),
      ),
      order,
      cost,
    )
    if (found.sum < best) {
      best = found.sum
      chosen = found.poses
    }
  }
  return weighed.map(({ strand, poses }, i) => ({
    strand,
    stance: poses[chosen[i]!]!.stance,
  }))
}

const isBetween = (inner: Strand, outer: Strand, gap: number) =>
  inner.tA - outer.tA > gap && outer.tB - inner.tB > gap

// Every order of `n` where they are few, and else that many of them
function ordersOf(n: number) {
  const orders = [Array.from({ length: n }, (_, i) => i)]
  let all = 1
  for (let k = 2; k <= n; k++) {
    all *= k
  }
  const seen = new Set([orders[0]!.join(' ')])
  let state = 1
  for (let tried = 0; tried < 20 * MOST_STARTS; tried++) {
    if (orders.length >= Math.min(all, MOST_STARTS)) {
      break
    }
    const order = [...orders[0]!]
    for (let k = n - 1; k > 0; k--) {
      state = (Math.imul(state, 1103515245) + 12345) >>> 0
      const swap = (state >>> 16) % (k + 1)
      const held = order[k]!
      order[k] = order[swap]!
      order[swap] = held
    }
    const key = order.join(' ')
    if (!seen.has(key)) {
      seen.add(key)
      orders.push(order)
    }
  }
  return orders
}

const least = (sums: number[]) =>
  sums.reduce((at, sum, i) => (sum < sums[at]! ? i : at), 0)

function settled(
  bends: number[][],
  order: number[],
  cost: (i: number, a: number, j: number, b: number) => number,
) {
  const poses = bends.map(() => -1)
  // what each pose of loop `i` costs beside every loop placed but `apart`
  const beside = (i: number, apart: number) =>
    bends[i]!.map((bend, a) => {
      let sum = bend
      for (let j = 0; j < poses.length; j++) {
        sum +=
          j === i || j === apart || poses[j]! < 0 ? 0 : cost(i, a, j, poses[j]!)
      }
      return sum
    })
  for (const i of order) {
    poses[i] = least(beside(i, -1))
  }
  for (let better = true, round = 0; better && round < bends.length; round++) {
    better = false
    for (let i = 1; i < bends.length; i++) {
      for (let j = 0; j < i; j++) {
        const one = beside(i, j)
        const two = beside(j, i)
        const floor = two[least(two)]!
        let best =
          one[poses[i]!]! +
          two[poses[j]!]! +
          cost(i, poses[i]!, j, poses[j]!) -
          1e-9
        one.forEach((alone, a) => {
          for (let b = 0; b < two.length && alone + floor < best; b++) {
            const apart = alone + two[b]!
            const sum = apart < best ? apart + cost(i, a, j, b) : Infinity
            if (sum < best) {
              best = sum
              poses[i] = a
              poses[j] = b
              better = true
            }
          }
        })
      }
    }
  }
  const sum = poses.reduce(
    (total, a, i) =>
      poses
        .slice(0, i)
        .reduce((t, b, j) => t + cost(i, a, j, b), total + bends[i]![a]!),
    0,
  )
  return { poses, sum }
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
  private readonly fineGap: number
  private readonly leastLoop: number
  // the nodes placed, in order, what they ran into, and the small pieces to
  // place once the rest are
  private readonly placed: number[] = []
  private readonly later: { members: number[]; centre: Point }[] = []
  private met = NOTHING
  private trying = false
  // what may be weighed in all before the search for clear places ends
  private mostWeighed = Infinity
  // how long a base of backbone is drawn, the links between its nodes included,
  // and the share of that a base of a loop is drawn at
  private readonly perBase: number
  private share = 1
  readonly backbone: Curve

  constructor(
    private readonly c: Chains,
    laneGap: number,
    // how far up and down together the drawing may reach
    private readonly room: number,
    unitsPerPx: number,
  ) {
    const { ids, first, count, per, seedX, seedY, backbone, link, bp } = c
    const N = ids.length
    this.laneGap = laneGap
    this.fineGap = Math.min(LANE_GAP, laneGap)
    this.leastLoop = LEAST_LOOP_PX * unitsPerPx
    this.ink = new Ink(this.laneGap)
    this.fineInk = this.fineGap < laneGap ? new Ink(this.fineGap) : this.ink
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
    this.perBase = c.perBase ?? (bases > 0 ? drawn / bases : 0)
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
        for (const beside of this.besideIt(
          this.fullest(members, anchors, strand),
        )) {
          hung.push(beside)
        }
      } else {
        others.push({ members, reach })
      }
    }
    const byReach = (a: Item, b: Item) => a.reach - b.reach
    this.placeAll(arches.sort(byReach))
    this.flattenArches(hung)
    const risen = this.placed.reduce(
      (top, k) => this.points[k]!.reduce((t, p) => Math.max(t, -p.y), top),
      0,
    )
    this.fitTo(hung, risen)
    const loopsFirst = stances(hung, this.laneGap)
      .map(p => ({ ...p, reach: reachOf(p.strand) }))
      .sort((a, b) => b.strand.length - a.strand.length)
    others.sort(byReach)
    this.placeBest([
      // a long loop first, and shorter ones where it leaves room
      [...loopsFirst, ...others],
      // or what is narrow first, and wide ones round it
      [...loopsFirst, ...others].sort(byReach),
    ])
    small.sort((a, b) => a.length - b.length)
    this.startSearch()
    for (const members of small) {
      this.placePiece(members)
    }
    // which grows as they are placed
    for (const { members, centre } of this.later) {
      this.placePiece(members, centre)
    }
  }

  // Draws in the arches, all that is placed so far, as far as the longest loop
  // needs: to the height left over where that loop hangs at its full length, which
  // is its bases at the px a base of the backbone is drawn at, and the least a loop
  // is drawn at. A loop hangs LOOP_DEPTH of its length deep. Arches lower than that
  // stay as placed, and none is drawn in below ARCH_ROOM of the height, where the
  // loops are drawn in instead (fitTo).
  //
  // An arch is placed deeper until it is clear of the others, and two from one foot
  // never are: at the dog's ASIP skips of 417 and 223 bp from one base took 134 px
  // of 163, and an insertion of 1.5 kb lay flat along the backbone in what was left.
  // At UGT2B17 the loops are at their full length beside an arch of 156 px of 245.
  //
  // Arches over one stretch are drawn in by one factor, so none crosses another
  // that did not. Nothing stands on an arch (isArch), so only its points and its
  // ink move
  private flattenArches(hung: Strand[]) {
    const deepest = hung.reduce(
      (depth, { bases }) =>
        Math.max(depth, LOOP_DEPTH * (bases * this.perBase + this.leastLoop)),
      0,
    )
    const most = Math.max(ARCH_ROOM * this.room, this.room - deepest)
    const arches = [...new Set(this.placed.map(k => this.curves[k]!))]
      .map(curve => ({
        curve,
        lo: curve.pts.reduce((m, p) => Math.min(m, p.x), Infinity),
        hi: curve.pts.reduce((m, p) => Math.max(m, p.x), -Infinity),
        top: curve.pts.reduce((m, p) => Math.max(m, -p.y), 0),
      }))
      .sort((a, b) => a.lo - b.lo)
    const drawnIn = new Map<Curve, (p: Point) => Point>()
    for (let i = 0; i < arches.length;) {
      let { hi, top } = arches[i]!
      let end = i + 1
      for (; end < arches.length && arches[end]!.lo <= hi; end++) {
        hi = Math.max(hi, arches[end]!.hi)
        top = Math.max(top, arches[end]!.top)
      }
      const by = Math.min(1, most / top)
      for (const { curve } of arches.slice(i, end)) {
        drawnIn.set(curve, ({ x, y }) => ({ x, y: y * by }))
      }
      i = end
    }
    for (const k of this.placed) {
      this.points[k] = this.points[k]!.map(drawnIn.get(this.curves[k]!)!)
    }
    this.ink.trim(0)
    for (const [curve, flat] of drawnIn) {
      this.ink.add(curve.pts.map(flat), curve)
    }
  }

  // Every loop drawn at one share of its length, the largest at which the
  // longest hangs in the room the arches leave
  private fitTo(hung: Strand[], risen: number) {
    if (this.room === Infinity) {
      return
    }
    const most = (this.room - risen) / LOOP_DEPTH - this.leastLoop
    const longest = hung.reduce((l, { bases }) => Math.max(l, bases), 0)
    this.share = Math.min(1, Math.max(0, most) / (longest * this.perBase || 1))
    for (const strand of hung) {
      Object.assign(strand, this.sizeOf(strand))
    }
  }

  // How long a way is drawn: where loops are to scale, as long as its bases of
  // backbone and the least a loop needs, but its own length where it is too short
  // to be seen, and else its nodes' own lengths. Its share takes none
  // under the length of an arch over its gap, or its own to scale where that is
  // less: a 215 kb one over 33 kb came in shorter than the gap and lay along
  // the bar
  private sizeOf({ bases, own, tA, tB }: Sized) {
    const whole = bases * this.perBase
    const floor = this.leastLoop
    const c = tB - tA
    const length = !this.c.toScale
      ? own
      : whole < this.laneGap / 2
        ? Math.min(own, floor)
        : Math.max(
            whole * this.share + floor,
            Math.min(
              whole,
              archLength(c, archDepth(c, this.laneGap, this.room)),
            ),
          )
    return { length, stretch: length / own }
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
      // one that ran out weighed less than it needed to, and another would too
      if (blamed.size === 0 || !this.searches) {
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

  private get weighed() {
    return this.ink === this.fineInk
      ? this.ink.weighed
      : this.ink.weighed + this.fineInk.weighed
  }

  private get searches() {
    return this.weighed < this.mostWeighed
  }

  private startSearch() {
    this.mostWeighed = this.weighed + MOST_WEIGHED
  }

  // the items that met something where they were placed
  private placeAll(items: Item[]) {
    this.startSearch()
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
    let own = 0
    let bases = 0
    for (const k of members) {
      own += this.drawn(k)
      bases += this.c.bp[k]!
    }
    const span = spanOf(anchors)
    const { length } = this.sizeOf({ bases, own, tA: 0, tB: span })
    return Math.max(span, length / 3)
  }

  // What hangs from a strand: the longest loops first, then narrow pieces
  // before wide ones. What is too small to run into anything waits
  private placeRest(rest: number[][], centre: Point) {
    const subs = rest.map(members => {
      const span = spanOf(this.anchorsOf(members))
      const drawn = 3 * this.reachOfPiece(members, [])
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

  extent() {
    let minX = Infinity
    let maxX = -Infinity
    let minY = Infinity
    let maxY = -Infinity
    for (const pts of this.points) {
      for (const { x, y } of pts ?? []) {
        minX = Math.min(minX, x)
        maxX = Math.max(maxX, x)
        minY = Math.min(minY, y)
        maxY = Math.max(maxY, y)
      }
    }
    return { width: maxX - minX, height: maxY - minY }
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

  private toScale(k: number) {
    return this.c.bp[k]! * this.perBase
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
      this.fineGap,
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
    const [first] = candidates
    if (first && !this.searches) {
      return first(gap / 8)
    }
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
      if (worse(met, NOTHING) === 0 || !this.searches) {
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
    const on = new Set(spine.map(({ k }) => k))
    return {
      spine,
      bases,
      own,
      ...this.sizeOf({ bases, own, tA: A.t, tB: B.t }),
      tA: A.t,
      tB: B.t,
      rest: this.componentsOf(members.filter(k => !on.has(k))),
    }
  }

  // The way through a loop that carries the most bases, from whichever foot of it
  // to whichever other and over no node twice, and the widest of two that carry as
  // many. At the dog's ASIP 23 haplotypes put 1,532 bp in at one base and another
  // enters the same bases 81 bp before it: stood on the outermost feet, the loop
  // was that one's, and the first 68 bp of the rest lay backwards from foot to foot
  private fullest(members: number[], anchors: Anchor[], widest: Strand) {
    const own = new Set(members)
    let best = widest
    for (const from of anchors) {
      // the bases to each node by the way of fewest nodes, as spinePath goes, and a
      // map gives what is added to it as it is read
      const carried = new Map([
        [sideKey(from.u, from.uSide), this.c.bp[from.u]!],
      ])
      for (const [at, bases] of carried) {
        for (const [v, side] of this.links[at >> 1]![at % 2 ? 0 : 1]!) {
          if (own.has(v) && !carried.has(sideKey(v, side))) {
            carried.set(sideKey(v, side), bases + this.c.bp[v]!)
          }
        }
      }
      for (const to of anchors) {
        const bases = carried.get(sideKey(to.u, other(to.uSide))) ?? 0
        // strandOf reads a way from its first foot on the backbone, and back from
        // the other the one of fewest nodes may be another
        const way =
          from.t <= to.t && bases > best.bases
            ? this.strandOf(members, [from, to])
            : undefined
        if (
          way &&
          new Set(way.spine.map(({ k }) => k)).size === way.spine.length
        ) {
          best = way
        }
      }
    }
    return best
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
      // by its bases, which a short node drawn long is no further from a foot for
      let b = 0
      const bases = strand.spine.reduce(
        (sum, { k }) => sum + this.toScale(k),
        0,
      )
      for (const { k, enter } of strand.spine) {
        const end = d + strand.stretch * this.drawn(k)
        const past = b + this.toScale(k)
        for (const [side, along, based] of [
          [enter, d, b],
          [other(enter), end, past],
        ] as const) {
          if (Math.min(along, based) < near) {
            at.set(sideKey(k, side), strand.tA)
          } else if (Math.min(strand.length - along, bases - based) < near) {
            at.set(sideKey(k, side), strand.tB)
          }
        }
        d = end + strand.stretch * this.c.link
        b = past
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
      for (const p of pts) {
        all.push(p)
      }
      t += step * (count[k]! - 1) + link * stretch
    }
    return all
  }

  // The ways a loop on the backbone could hang from it, the wanted one first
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
      candidates: [...place(length, [stance, ...stancesFor(length, gap)])],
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
      candidates: stancesFor(length, gap).flatMap(way =>
        [1, -1].flatMap(sign => place(sign, length, [way])),
      ),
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
      depths(archDepth(c, gap, this.room), 12, gap).map(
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
      const d0 = archDepth(c - bar, gap, this.room)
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
      bases: 0,
      own: length,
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

// Initial positions per point, NaN where the placement reached nothing. Lines
// are kept apart for the size the drawing is shown at: at the pane's units a px
// where it states them, and else at those its width gives the backbone, or its
// height the whole drawing where that is smaller by a fifth or more
export function stressPlacement(c: Chains) {
  const X = new Float64Array(c.n).fill(NaN)
  const Y = new Float64Array(c.n).fill(NaN)
  if (!Placer.hasBackbone(c)) {
    return { X, Y }
  }
  const { pane } = c
  const stated = pane?.unitsPerPx
  const place = (unitsPerPx: number) => {
    const at = new Placer(
      c,
      pane ? pane.lanePx * unitsPerPx : LANE_GAP,
      pane && stated !== undefined ? pane.height * unitsPerPx : Infinity,
      unitsPerPx,
    )
    at.run()
    return at
  }
  const alone = pane ? lengthOfBackbone(c) / pane.width : 0
  let placer = place(stated ?? alone)
  if (pane && stated === undefined) {
    const { width, height } = placer.extent()
    const whole = Math.max(width / pane.width, height / pane.height)
    if (whole > REFITTED_FROM * alone) {
      placer = place(whole)
    }
  }
  placer.write(X, Y)
  return { X, Y }
}

function lengthOfBackbone({ backbone, seedX }: Chains) {
  let min = Infinity
  let max = -Infinity
  for (let i = 0; i < seedX.length; i++) {
    if (backbone[i] !== 0 && !Number.isNaN(seedX[i])) {
      min = Math.min(min, seedX[i]!)
      max = Math.max(max, seedX[i]!)
    }
  }
  return max - min
}
