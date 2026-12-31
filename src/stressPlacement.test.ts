import { seedBackbone } from './seedBackbone.ts'
import { chains } from './stressEngine.ts'
import { ROUTE_ID, stressPlacement } from './stressPlacement.ts'

import type { StressNode, StressRequest } from './types.ts'

// drawn units are bp: three backbone nodes of 100 along x, a link apart
const options = {
  nodeLengthPerMegabase: 1_000_000,
  minimumNodeLength: 5,
  nodeSegmentLength: 20,
  edgeLength: 5,
}

function backbone(id: string, x: number): StressNode {
  return { id, length: 100, stable: { rank: 0 }, x, y: 0 }
}

function withAllele(id: string, length: number): StressRequest {
  return {
    graph: {
      nodes: [
        backbone('v1', 0),
        backbone('v2', 105),
        backbone('v3', 210),
        { id, length },
      ],
      edges: [
        { from: 'v1', to: 'v2' },
        { from: 'v2', to: 'v3' },
        { from: 'v1', to: id },
        { from: id, to: 'v3' },
      ],
    },
    options,
  }
}

function placed(request: StressRequest) {
  const c = chains(request)
  const { X, Y } = stressPlacement(c)
  const index = new Map(c.ids.map((id, k) => [id, k]))
  const points = (id: string) => {
    const k = index.get(id)!
    return Array.from({ length: c.count[k]! }, (_, i) => ({
      x: X[c.first[k]! + i]!,
      y: Y[c.first[k]! + i]!,
    }))
  }
  return { points }
}

const polylineLength = (points: { x: number; y: number }[]) =>
  points.reduce(
    (sum, p, i) =>
      i ? sum + Math.hypot(p.x - points[i - 1]!.x, p.y - points[i - 1]!.y) : 0,
    0,
  )

test('an allele that nearly fits its gap hangs as a lens below the backbone', () => {
  const { points } = placed(withAllele('a', 120))
  for (const id of ['v1', 'v2', 'v3']) {
    for (const p of points(id)) {
      expect(p.y).toBe(0)
    }
  }
  const allele = points('a')
  for (const p of allele) {
    expect(p.y).toBeGreaterThanOrEqual(0)
    expect(p.x).toBeGreaterThanOrEqual(100)
    expect(p.x).toBeLessThanOrEqual(210)
  }
  expect(Math.max(...allele.map(p => p.y))).toBeGreaterThan(12)
})

test('an allele much longer than its gap hangs as a teardrop of its own length', () => {
  const { points } = placed(withAllele('a', 600))
  const allele = points('a')
  expect(Math.max(...allele.map(p => p.y))).toBeGreaterThan(100)
  expect(polylineLength(allele) / 600).toBeGreaterThan(0.95)
  expect(polylineLength(allele) / 600).toBeLessThan(1.05)
})

test('a deletion route arches above the backbone', () => {
  const route = `${ROUTE_ID}0`
  const { points } = placed(withAllele(route, 50))
  for (const p of points(route)) {
    expect(p.y).toBeLessThan(0)
  }
})

test('a component with no backbone stays unplaced', () => {
  const request = withAllele('a', 120)
  request.graph.nodes.push({ id: 'z', length: 40 })
  const { X } = stressPlacement(chains(request))
  expect(Number.isNaN(X[X.length - 1]!)).toBe(true)
  expect(Number.isNaN(X[0]!)).toBe(false)
})

const segmentsCross = (
  p: { x: number; y: number }[],
  q: { x: number; y: number }[],
) => {
  const side = (
    a: { x: number; y: number },
    b: { x: number; y: number },
    c: { x: number; y: number },
  ) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
  for (let i = 1; i < p.length; i++) {
    for (let j = 1; j < q.length; j++) {
      const [a, b, c, d] = [p[i - 1]!, p[i]!, q[j - 1]!, q[j]!]
      if (
        side(a, b, c) * side(a, b, d) < 0 &&
        side(c, d, a) * side(c, d, b) < 0
      ) {
        return true
      }
    }
  }
  return false
}

test('loops off either side of a short backbone node hang without crossing', () => {
  const request: StressRequest = {
    graph: {
      nodes: [
        backbone('v1', 0),
        { ...backbone('v2', 105), length: 5 },
        backbone('v3', 115),
        { id: 'a', length: 150 },
        { id: 'b', length: 45 },
      ],
      edges: [
        { from: 'v1', to: 'v2' },
        { from: 'v2', to: 'v3' },
        { from: 'v1', to: 'a' },
        { from: 'a', to: 'v2' },
        { from: 'v2', to: 'b' },
        { from: 'b', to: 'v3' },
      ],
    },
    options,
  }
  const { points } = placed(request)
  expect(segmentsCross(points('a'), points('b'))).toBe(false)
})

test('a short allele over a wide gap hangs deeper than one over a narrow gap', () => {
  const narrow = Math.max(
    ...placed(withAllele('a', 60))
      .points('a')
      .map(p => p.y),
  )
  const request = withAllele('a', 60)
  request.graph.nodes[1] = backbone('v2', 505)
  request.graph.nodes[2] = backbone('v3', 1010)
  request.graph.nodes[1].length = 500
  const wide = Math.max(
    ...placed(request)
      .points('a')
      .map(p => p.y),
  )
  expect(wide).toBeGreaterThan(narrow + 50)
})

test('a second loop over the same gap nests inside the first, feet at the anchors, neither above the backbone', () => {
  const request = withAllele('a', 600)
  request.graph.nodes.push({ id: 'b', length: 400 })
  request.graph.edges.push({ from: 'v1', to: 'b' }, { from: 'b', to: 'v3' })
  const { points } = placed(request)
  const a = points('a')
  const b = points('b')
  expect(segmentsCross(a, b)).toBe(false)
  for (const loop of [a, b]) {
    expect(Math.hypot(loop[0]!.x - 100, loop[0]!.y)).toBeLessThan(15)
    expect(Math.hypot(loop.at(-1)!.x - 210, loop.at(-1)!.y)).toBeLessThan(15)
    for (const p of loop) {
      expect(p.y).toBeGreaterThanOrEqual(-1e-6)
    }
  }
})

type Allele = [id: string, length: number, from: string, to: string]

// a reference of [id, length] nodes in a row, each allele linked from the end
// of one reference node to the start of another
function bubbles(
  reference: [string, number][],
  alleles: Allele[],
  nodeLengthPerMegabase = 1_000_000,
): StressRequest {
  let start = 0
  const nodes: StressNode[] = reference.map(([id, length]) => {
    const node = { id, length, stable: { rank: 0, start } }
    start += length
    return node
  })
  return seedBackbone({
    graph: {
      nodes: [
        ...nodes,
        ...alleles.map(([id, length], i) => ({
          id,
          length,
          stable: { rank: i + 1 },
        })),
      ],
      edges: [
        ...reference
          .slice(1)
          .map(([id], i) => ({ from: reference[i]![0], to: id })),
        ...alleles.flatMap(([id, , from, to]) => [
          { from, to: id },
          { from: id, to },
        ]),
      ],
    },
    options: { ...options, nodeLengthPerMegabase },
  })
}

const distanceToSegment = (
  p: { x: number; y: number },
  a: { x: number; y: number },
  b: { x: number; y: number },
) => {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const f = Math.max(
    0,
    Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)),
  )
  return Math.hypot(p.x - a.x - f * dx, p.y - a.y - f * dy)
}

// every allele's two links pass more than `clear` from every other allele's
// nodes and cross neither those nodes nor their links
function expectLinksClear(
  request: StressRequest,
  alleles: Allele[],
  clear = 10,
) {
  const { points } = placed(request)
  const drawn = alleles.map(([id, , from, to]) => {
    const pts = points(id)
    const a = points(from).at(-1)!
    const b = points(to)[0]!
    return {
      id,
      pts,
      links: [
        [a, pts[0]!],
        [pts.at(-1)!, b],
      ],
      path: [a, ...pts, b],
    }
  })
  for (const s of drawn) {
    for (const t of drawn.filter(other => other !== s)) {
      for (const [a, b] of s.links) {
        expect(segmentsCross([a!, b!], t.path)).toBe(false)
        for (const p of t.pts) {
          expect(distanceToSegment(p, a!, b!)).toBeGreaterThan(clear)
        }
      }
    }
  }
  return points
}

const lowest = (pts: { y: number }[]) =>
  pts.reduce((m, p) => Math.min(m, p.y), Infinity)
const highest = (pts: { y: number }[]) =>
  pts.reduce((m, p) => Math.max(m, p.y), -Infinity)

// chr3:162.77-162.92 Mb in HPRC v2.1's GRCh38 rGFA, at the scale the graph
// track drew it: 15 bp of HG02523 replace 114 kb of GRCh38, and 2.3 kb of
// HG01981 replace the 21.9 kb in the middle of that
const nestedDeletions: Allele[] = [
  ['outer', 15, 'left', 'right'],
  ['inner', 2279, 'outer.start', 'outer.end'],
]

test('a deletion nested in a longer one hangs as its own detour, clear of the outer links', () => {
  const points = expectLinksClear(
    bubbles(
      [
        ['left', 28_766],
        ['outer.start', 13_608],
        ['inner.gap', 21_916],
        ['outer.end', 78_692],
        ['right', 11_259],
      ],
      nestedDeletions,
      710,
    ),
    nestedDeletions,
  )
  expect(lowest(points('outer'))).toBeGreaterThan(highest(points('inner')) + 10)
})

test('a deletion sharing its left anchor with a shorter one inside it hangs clear of that one', () => {
  expectLinksClear(
    bubbles(
      [
        ['left', 50],
        ['m1', 60],
        ['m2', 140],
        ['right', 50],
      ],
      [
        ['outer', 5, 'left', 'right'],
        ['inner', 5, 'left', 'm2'],
      ],
    ),
    [
      ['outer', 5, 'left', 'right'],
      ['inner', 5, 'left', 'm2'],
    ],
  )
})

test('three deletions nested off centre hang with no link through another allele', () => {
  const alleles: Allele[] = [
    ['outermost', 5, 'left', 'right'],
    ['mid', 5, 'a', 'd'],
    ['inner', 5, 'b', 'c'],
  ]
  expectLinksClear(
    bubbles(
      [
        ['left', 50],
        ['a', 10],
        ['b', 10],
        ['g', 15],
        ['c', 56],
        ['d', 500],
        ['right', 50],
      ],
      alleles,
    ),
    alleles,
  )
})

test('equal alleles over one gap hang stacked under its centre', () => {
  const { points } = placed(
    bubbles(
      [
        ['v1', 100],
        ['v2', 590],
        ['v3', 100],
      ],
      [
        ['p', 5, 'v1', 'v3'],
        ['q', 5, 'v1', 'v3'],
      ],
    ),
  )
  const p = points('p')
  const q = points('q')
  for (const allele of [p, q]) {
    expect((allele[0]!.x + allele.at(-1)!.x) / 2).toBeCloseTo(400)
  }
  expect(Math.abs(lowest(p) - lowest(q))).toBeGreaterThanOrEqual(15)
})

test('a deletion over one that dropped to clear its own links hangs below it, its links crossing none', () => {
  const alleles: Allele[] = [
    ['outer', 5, 'left', 'right'],
    ['inner', 5, 'a', 'd'],
    ['innermost', 5, 'b', 'c'],
    ['beside', 5, 'p', 'a'],
  ]
  const points = expectLinksClear(
    bubbles(
      [
        ['left', 50],
        ['p', 10],
        ['q', 5],
        ['a', 30],
        ['b', 5],
        ['g', 10],
        ['c', 5],
        ['d', 5],
        ['right', 50],
      ],
      alleles,
    ),
    alleles,
    0,
  )
  expect(lowest(points('outer'))).toBeGreaterThan(highest(points('inner')))
})

// Testing each link against every bar's links placed before it took 11-19 s
// here
test('a bar tests its links only against the links that can reach them, not every bar placed', () => {
  const n = 16_000
  const reference: [string, number][] = []
  const alleles: Allele[] = []
  for (let i = 0; i <= n; i++) {
    reference.push([`a${i}`, 10])
    if (i < n) {
      reference.push([`g${i}`, 5])
      alleles.push([`x${i}`, 1, `a${i}`, `a${i + 1}`])
    }
  }
  const { points } = placed(bubbles(reference, alleles))
  let centred = 0
  for (let i = 0; i < n; i++) {
    const [p, q] = points(`x${i}`)
    const left = points(`a${i}`).at(-1)!
    const right = points(`a${i + 1}`)[0]!
    if (
      Math.abs(p!.y - q!.y) < 0.01 &&
      p!.y > 8 &&
      p!.y < 12.01 &&
      Math.abs(p!.x + q!.x - left.x - right.x) < 1e-3
    ) {
      centred++
    }
  }
  expect(centred).toBe(n)
})

interface Point {
  x: number
  y: number
}

// a way from the end of one node to the start of another, through `ids`
type Way = [id: string, length: number, from: string, to: string]

// A cut at the scale a graph of thousands of nodes is drawn at, tens of units to
// a px: its reference nodes, the ways off it and the skips over it
function cutAtScale(
  reference: [string, number][],
  ways: Way[],
  skips: Way[] = [],
  laneGap = 600,
) {
  const request = bubbles(reference, [
    ...ways,
    ...skips.map(([id, ...rest]): Way => [`${ROUTE_ID}${id}`, ...rest]),
  ])
  const across = reference.reduce((sum, [, length]) => sum + length, 0)
  const pane = {
    width: across,
    height: 10 * across,
    lanePx: laneGap,
  }
  request.options = { ...request.options, pane, loopsToScale: true }
  const { points } = placed(request)
  // each way from foot to foot, the nodes it leaves and enters included
  const path = ([id, , from, to]: Way) => [
    points(from).at(-1)!,
    ...points(id),
    points(to)[0]!,
  ]
  return {
    ways: ways.map(path),
    skips: skips.map(([id, ...rest]) => path([`${ROUTE_ID}${id}`, ...rest])),
  }
}

// the times two paths cross further than `foot` from the backbone
function crossings(p: Point[], q: Point[], foot = 0) {
  let n = 0
  for (let i = 1; i < p.length; i++) {
    for (let j = 1; j < q.length; j++) {
      n +=
        Math.abs(p[i]!.y) > foot &&
        segmentsCross([p[i - 1]!, p[i]!], [q[j - 1]!, q[j]!])
          ? 1
          : 0
    }
  }
  return n
}

function expectApart(loops: Point[][]) {
  loops.forEach((loop, i) => {
    for (const p of loop) {
      expect(p.y).toBeGreaterThan(-1e-6)
    }
    for (const next of loops.slice(i + 1)) {
      expect(crossings(loop, next, 100)).toBe(0)
    }
  })
}

const length = (points: Point[]) => polylineLength(points)

test('an insertion hung from the first node of another at its base stands beside it, below a skip, as CYP2D6 has', () => {
  const { ways, skips } = cutAtScale(
    [
      ['left', 18_000],
      ['mid', 20_000],
      ['right', 12_000],
    ],
    [
      ['once', 25_000, 'mid', 'right'],
      ['again', 24_000, 'mid', 'once'],
    ],
    [['gene', 22_000, 'left', 'right']],
  )
  expectApart(ways)
  for (const loop of ways) {
    expect(crossings(loop, skips[0]!, 100)).toBe(0)
  }
  // two of a size, side by side at about one depth
  const [once, again] = ways.map(loop => highest(loop))
  expect(once! / again!).toBeGreaterThan(0.8)
  expect(once! / again!).toBeLessThan(1.25)
})

// drawn at the least length a node has, that first node put the second insertion
// two lanes down the leg of the first, whence it lay along the backbone
test('and so it does where the first node is drawn long for its bases, as on a graph of few nodes', () => {
  const request = bubbles(
    [
      ['left', 300],
      ['right', 100],
    ],
    [
      ['base', 5, 'left', 'once'],
      ['once', 270, 'base', 'right'],
      ['again', 270, 'base', 'once'],
    ],
  )
  request.options = {
    ...request.options,
    pane: { width: 400, height: 400, lanePx: 12 },
  }
  const { points } = placed(request)
  const [once, again] = ['once', 'again'].map(points)
  expect(crossings(once!, again!, 30)).toBe(0)
  expect(highest(again!) / highest(once!)).toBeGreaterThan(0.8)
  expect(highest(again!) / highest(once!)).toBeLessThan(1.25)
})

test('a short insertion on the feet of a long one goes inside it, as RHD has', () => {
  const { ways } = cutAtScale(
    [
      ['left', 115_000],
      ['box', 1_000],
      ['right', 40_000],
    ],
    [
      ['short', 26_000, 'left', 'right'],
      ['long', 86_000, 'left', 'right'],
    ],
    [],
    1_800,
  )
  expectApart(ways)
  const [short, long] = ways
  expect(highest(short!)).toBeLessThan(highest(long!))
  const xs = (points: Point[]) => points.map(p => p.x)
  expect(Math.min(...xs(short!))).toBeGreaterThan(Math.min(...xs(long!)))
  expect(Math.max(...xs(short!))).toBeLessThan(Math.max(...xs(long!)))
})

test('five loops of a size on one foot stand side by side and none crosses another', () => {
  const { ways } = cutAtScale(
    [
      ['left', 40_000],
      ['right', 40_000],
    ],
    ['a', 'b', 'c', 'd', 'e'].map((id): Way => [id, 20_000, 'left', 'right']),
  )
  expectApart(ways)
})

// C4's loops left their foot 14 degrees off the backbone, the exons on them over
// those on it, where there was room to hang lower
test('of three loops on one foot none lies along the backbone, as C4 has', () => {
  const { ways } = cutAtScale(
    [
      ['left', 60_000],
      ['right', 60_000],
    ],
    ['a', 'b', 'c'].map((id): Way => [id, 30_000, 'left', 'right']),
  )
  expectApart(ways)
  for (const loop of ways) {
    for (const [foot, on] of [
      [loop[0]!, loop[3]!],
      [loop.at(-1)!, loop.at(-4)!],
    ] as const) {
      const off = Math.atan2(on.y - foot.y, Math.abs(on.x - foot.x))
      expect((off * 180) / Math.PI).toBeGreaterThan(25)
    }
  }
})

test('a loop is as long as the same bases of a backbone cut into short nodes', () => {
  // 100 nodes of 1 bp each draw at 5 units and a link of 5
  const reference: [string, number][] = [
    ['left', 5_000],
    ...Array.from({ length: 1_000 }, (_, i): [string, number] => [`s${i}`, 1]),
    ['right', 5_000],
  ]
  const request = bubbles(reference, [['ins', 4_000, 'left', 's0']])
  request.options = { ...request.options, loopsToScale: true }
  const { points } = placed(request)
  const drawn = points('right').at(-1)!.x - points('left')[0]!.x
  const perBase = drawn / 11_000
  expect(length(points('ins')) / (4_000 * perBase)).toBeGreaterThan(0.99)
  expect(length(points('ins')) / (4_000 * perBase)).toBeLessThan(1.01)
})

test('a loop runs from the backbone and back with no corner', () => {
  const { ways } = cutAtScale(
    [
      ['left', 40_000],
      ['right', 40_000],
    ],
    [['ins', 30_000, 'left', 'right']],
  )
  const loop = ways[0]!
  expect(Math.abs(loop[1]!.y)).toBeLessThan(10)
  expect(Math.abs(loop.at(-2)!.y)).toBeLessThan(10)
  const headings = loop
    .slice(2, -1)
    .map((p, i) => Math.atan2(p.y - loop[i + 1]!.y, p.x - loop[i + 1]!.x))
  headings.slice(1).forEach((h, i) => {
    const turned = Math.abs(h - headings[i]!)
    expect(Math.min(turned, 2 * Math.PI - turned)).toBeLessThan(0.05)
  })
})

test('a loop of more bases is drawn longer, and one of a few no longer than it needs to be seen, whatever it hangs beside', () => {
  const { ways } = cutAtScale(
    [
      ['left', 80_000],
      ['mid', 6_000],
      ['right', 40_000],
    ],
    [
      ['small', 900, 'left', 'mid'],
      ['long', 71_000, 'mid', 'right'],
      ['short', 22_000, 'mid', 'right'],
    ],
    [],
    300,
  )
  expectApart(ways)
  const [small, long, short] = ways.map(length)
  expect(small!).toBeLessThan(900 + 45)
  expect(long! - short!).toBeGreaterThan(48_000)
  expect(long! - short!).toBeLessThan(50_000)
})

test('on a scale the host states, loops come in to the height at one share of their length', () => {
  const request = bubbles(
    [
      ['left', 40_000],
      ['right', 40_000],
    ],
    [
      ['long', 80_000, 'left', 'right'],
      ['short', 40_000, 'left', 'right'],
    ],
  )
  const pane = { width: 1000, height: 200, lanePx: 14, unitsPerPx: 80 }
  request.options = { ...request.options, pane, loopsToScale: true }
  const { points } = placed(request)
  const [long, short] = [points('long'), points('short')]
  expect(highest(long)).toBeLessThan(200 * 80)
  expect(highest(short)).toBeLessThan(200 * 80)
  const least = 40 * 80
  expect((length(long) - least) / (length(short) - least)).toBeCloseTo(2, 1)
})

test('a loop of more bases than the stretch it stands over bows as an arch does, however short its share, as chr7:102.5 Mb has', () => {
  const request = bubbles(
    [
      ['left', 100_000],
      ['mid', 33_000],
      ['right', 200_000],
    ],
    [
      ['over', 215_000, 'left', 'right'],
      ['longest', 900_000, 'right', 'right'],
    ],
  )
  const pane = { width: 1000, height: 300, lanePx: 14, unitsPerPx: 80 }
  request.options = { ...request.options, pane, loopsToScale: true }
  const over = placed(request).points('over')
  // three lanes clear of the backbone, where it lay within one
  expect(highest(over)).toBeGreaterThan(3 * 14 * 80)
  expect(highest(over)).toBeLessThan(300 * 80)
})

test('a node is laid in no more pieces than asked for, however long it is drawn', () => {
  const request = bubbles(
    [
      ['left', 100_000],
      ['right', 100_000],
    ],
    [['huge', 500_000, 'left', 'right']],
  )
  request.options = { ...request.options, maximumNodeSegments: 40 }
  const { points } = placed(request)
  expect(points('huge')).toHaveLength(41)
  expect(points('left').length).toBeLessThanOrEqual(41)
})

// A cut on a host's ruler, a unit to a bp and to a px, in the 163 px a graph track
// has: the reference cut at `cuts`, each node of it named by the base it starts at,
// skips over it from one cut to another, and what is off it with its links
function onRuler(
  cuts: number[],
  skips: [id: string, from: number, to: number][],
  inserted: [id: string, length: number][] = [],
  links: [from: string, to: string, toStrand?: '-'][] = [],
) {
  const starts = [0, ...cuts]
  const reference = starts.map((start, i) => ({
    id: String(start),
    start,
    bp: (starts[i + 1] ?? start + 500) - start,
  }))
  const before = (at: number) => String(starts[starts.indexOf(at) - 1]!)
  const { points } = placed({
    graph: {
      nodes: [
        ...reference.map(({ id, start, bp }) => ({
          id,
          length: bp,
          bp,
          drawn: bp,
          x: start,
          y: 0,
          stable: { rank: 0, start },
        })),
        ...inserted.map(([id, bp]) => ({ id, length: bp, bp, drawn: bp })),
        ...skips.map(([id, a, b]) => ({
          id: ROUTE_ID + id,
          length: Math.max(4, (b - a) / 4),
        })),
      ],
      edges: [
        ...cuts.map(at => ({ from: before(at), to: String(at) })),
        ...links.map(([from, to, toStrand = '+' as const]) => ({
          from,
          to,
          fromStrand: '+' as const,
          toStrand,
        })),
        ...skips.flatMap(([id, a, b]) => [
          { from: before(a), to: ROUTE_ID + id },
          { from: ROUTE_ID + id, to: String(b) },
        ]),
      ],
    },
    options: {
      nodeLengthPerMegabase: 1_000_000,
      minimumNodeLength: 1,
      nodeSegmentLength: 3,
      edgeLength: 2,
      pane: { width: 1308, height: 163, lanePx: 14, unitsPerPx: 1 },
      loopsToScale: true,
      unitsPerBase: 1,
    },
  })
  return { points, top: (id: string) => -lowest(points(ROUTE_ID + id)) }
}

// the same with insertions far to the right, each from and to one base: `loop0` of
// the first length, and so on
const besideLoops = (
  lengths: number[],
  cuts: number[],
  skips: [string, number, number][],
) => {
  const feet = lengths.map((_, i) => 3000 * (i + 1))
  const before = [cuts.at(-1)!, ...feet]
  return onRuler(
    [...cuts, ...feet],
    skips,
    lengths.map((bp, i) => [`loop${i}`, bp]),
    feet.flatMap((foot, i): [string, string][] => [
      [String(before[i]), `loop${i}`],
      [`loop${i}`, String(foot)],
    ]),
  )
}

// and with one longer than the height can show, which leaves the arches their least
const besideLong = (cuts: number[], skips: [string, number, number][]) =>
  besideLoops([5000], cuts, skips)

test('two skips from one foot take no more of the height than one, and leave the rest to a loop, as ASIP has', () => {
  const beside = (skips: [string, number, number][]) =>
    onRuler(
      [500, 723, 878, 917, 959],
      skips,
      [['ins', 1500]],
      [
        ['723', 'ins'],
        ['ins', '959'],
      ],
    )
  const one = beside([['outer', 500, 917]])
  const both = beside([
    ['inner', 500, 723],
    ['outer', 500, 917],
  ])
  expect(both.top('outer')).toBeCloseTo(0.35 * 163, 0)
  expect(both.top('inner')).toBeLessThan(both.top('outer') / 2)
  expect(length(both.points('ins'))).toBeCloseTo(length(one.points('ins')), 0)
  expect(highest(both.points('ins'))).toBeGreaterThan(80)
})

test('a skip clear of two that are drawn in keeps its own height', () => {
  const skips: [string, number, number][] = [
    ['inner', 500, 723],
    ['outer', 500, 917],
    ['apart', 1200, 1290],
  ]
  const cuts = [500, 723, 917, 1200, 1290]
  const alone = besideLong(cuts, skips.slice(2)).top('apart')
  expect(alone).toBeCloseTo(90 / 4, 0)
  expect(besideLong(cuts, skips).top('apart')).toBeCloseTo(alone, 6)
})

test('a skip that starts under one drawn in is drawn in with it', () => {
  const across: [string, number, number] = ['across', 850, 1000]
  const cuts = [500, 723, 850, 917, 1000]
  const both = besideLong(cuts, [
    ['inner', 500, 723],
    ['outer', 500, 917],
    across,
  ])
  const alone = besideLong(cuts, [across]).top('across')
  expect(both.top('outer')).toBeCloseTo(0.35 * 163, 0)
  expect(both.top('across')).toBeLessThan(alone * 0.9)
})

test('a short skip goes no higher for where an arch over it stood before it was drawn in', () => {
  for (const [from, to] of [
    [706, 716],
    [906, 910],
  ] as const) {
    const { top } = besideLong(
      [500, from, to, 723, 917].sort((a, b) => a - b),
      [
        ['inner', 500, 723],
        ['outer', 500, 917],
        ['short', from, to],
      ],
    )
    expect(top('short')).toBeLessThan(14)
  }
})

test('a short skip that nearly fills one a little longer stands clear over it', () => {
  const { top } = onRuler(
    [500, 501, 511, 516],
    [
      ['longer', 500, 516],
      ['short', 501, 511],
    ],
  )
  expect(top('short')).toBeGreaterThan(top('longer') + 14)
})

const fromOneFoot: [string, number, number][] = [
  ['inner', 500, 723],
  ['outer', 500, 917],
]

test('skips are drawn in as far as the longest loop needs to hang at its full length, and no further', () => {
  const cuts = [500, 723, 917]
  const alone = onRuler(cuts, fromOneFoot)
  const beside = besideLoops([20, 150, 20], cuts, fromOneFoot)
  // 150 px of bases and the 40 a loop is drawn at the least, 0.43 of that deep
  const full = 150 + 40
  expect(alone.top('outer')).toBeGreaterThan(163 - 0.43 * full + 20)
  expect(beside.top('outer')).toBeCloseTo(163 - 0.43 * full, 0)
  expect(length(beside.points('loop1')) / full).toBeCloseTo(1, 1)
})

test('skips beside a loop that has its full length already stay as they were placed, as UGT2B17 has', () => {
  const cuts = [500, 723, 917]
  const alone = onRuler(cuts, fromOneFoot)
  const beside = besideLoops([20], cuts, fromOneFoot)
  expect(alone.top('outer')).toBeGreaterThan(0.6 * 163)
  for (const id of ['inner', 'outer']) {
    expect(beside.top(id)).toBeCloseTo(alone.top(id), 6)
  }
})

test('a loop stands where the way through it of most bases does, and a way into it from elsewhere moves neither foot, as ASIP has', () => {
  const { points } = onRuler(
    [500, 581],
    [],
    [
      ['head', 68],
      ['rest', 1464],
    ],
    [
      ['500', 'head'],
      ['head', 'rest'],
      ['0', 'rest'],
      ['rest', '581'],
    ],
  )
  const [head, rest] = [points('head'), points('rest')]
  expect(head[0]!.x).toBeCloseTo(581, 0)
  expect(rest.at(-1)!.x).toBeCloseTo(581, 0)
  // and the loop goes on from one to the other, away from the backbone
  const [end, start] = [head.at(-1)!, rest[0]!]
  expect(Math.hypot(end.x - start.x, end.y - start.y)).toBeLessThan(4)
  expect(start.y).toBeGreaterThan(5)
})

test('of two ways of as many bases a loop stands on the feet further apart', () => {
  const { points } = onRuler(
    [500, 581],
    [],
    [['ins', 1464]],
    [
      ['0', 'ins'],
      ['500', 'ins'],
      ['ins', '581'],
    ],
  )
  expect(points('ins')[0]!.x).toBeCloseTo(500, -1)
  expect(points('ins').at(-1)!.x).toBeCloseTo(581, -1)
})

test('of four ways into a loop the longest is its foot, a way being as long as the one of fewest nodes', () => {
  const { points } = onRuler(
    [500, 540, 560, 581, 620],
    [],
    [
      ['least', 50],
      ['long', 300],
      ['short', 100],
      ['detour', 600],
      ['rest', 1000],
    ],
    [
      ['540', 'least'],
      ['least', 'rest'],
      ['500', 'long'],
      ['long', 'rest'],
      ['560', 'short'],
      ['short', 'rest'],
      ['short', 'detour'],
      ['detour', 'rest'],
      ['0', 'rest'],
      ['rest', '620'],
    ],
  )
  // the loop is well down its first leg where the longest way in ends
  expect(points('long')[0]!.x).toBeCloseTo(540, -1)
  expect(points('long').at(-1)!.y).toBeGreaterThan(60)
  expect(points('rest')[0]!.y).toBeGreaterThan(60)
})

test('a way that comes back to the backbone and leaves it again is not one through a loop', () => {
  const { points } = onRuler(
    [500, 540, 581],
    [],
    [
      ['p', 1000],
      ['q', 1000],
      ['r', 100],
    ],
    [
      ['0', 'p'],
      ['p', 'r'],
      ['r', '581'],
      ['p', '500'],
      ['500', 'q'],
      ['q', '540'],
      ['q', 'r'],
    ],
  )
  const last = points('r').at(-1)!
  expect(Math.hypot(last.x - 581, last.y)).toBeLessThan(4)
})

test('a way that turns back through a node it came by is not one through a loop', () => {
  // h, g and back out of h as it was entered, as where an inversion joins them
  const { points } = onRuler(
    [500, 540, 581],
    [],
    [
      ['h+', 1000],
      ['g+', 300],
      ['out', 100],
    ],
    [
      ['0', 'h+'],
      ['500', 'h+'],
      ['h+', 'g+'],
      ['g+', 'h+', '-'],
      ['h+', 'out'],
      ['out', '581'],
    ],
  )
  expect(points('h+')[0]!.x).toBeCloseTo(500, -1)
  expect(points('out').at(-1)!.x).toBeCloseTo(581, -1)
  expect(length(points('h+')) / length(points('out'))).toBeCloseTo(10, -1)
})

test('a way is as long as it is drawn, though read from its other foot it would go round by more bases', () => {
  const { points } = onRuler(
    [500, 540, 581],
    [],
    [
      ['q', 250],
      ['p', 50],
      ['less', 100],
      ['more', 600],
      ['rest', 1000],
    ],
    [
      ['0', 'p'],
      ['p', 'less'],
      ['p', 'more'],
      ['more', 'rest'],
      ['less', 'rest'],
      ['500', 'q'],
      ['q', 'rest'],
      ['rest', '581'],
    ],
  )
  expect(points('q')[0]!.x).toBeCloseTo(540, -1)
  expect(points('q').at(-1)!.y).toBeGreaterThan(60)
  expect(points('rest')[0]!.y).toBeGreaterThan(60)
})

// Tomato chr5:38,432,301-38,432,658, 0.26 bp a px: 34,419 bp of one haplotype go
// on from a 1 bp node at the foot of another's loop, and are 137,676 px long at
// the scale of the reference. Each of the loop's 40 stances weighed 16 ways for
// them, in up to six orders, and the track had not drawn after 110 s
test('a search for clear places ends, and what is left hangs at its own length from its own foot', () => {
  const request: StressRequest = {
    graph: {
      nodes: [
        {
          id: 'before',
          length: 6505,
          bp: 6505,
          drawn: 198.3232,
          x: -153.11,
          y: 0,
          stable: { rank: 0, start: 38427012 },
        },
        {
          id: 'gap',
          length: 4,
          bp: 4,
          drawn: 0.122,
          x: 45.213,
          y: 0,
          stable: { rank: 0, start: 38433517 },
        },
        {
          id: 'after',
          length: 1363,
          bp: 1363,
          drawn: 41.5549,
          x: 45.335,
          y: 0,
          stable: { rank: 0, start: 38433521 },
        },
        { id: 'foot', length: 1, bp: 1, drawn: 0.0305, x: 38.164, y: 30 },
        { id: 'loop', length: 320, bp: 320, drawn: 9.7561, x: 99.325, y: 30 },
        {
          id: 'tail',
          length: 34419,
          bp: 34419,
          drawn: 1049.3598,
          x: 40.664,
          y: 60,
        },
      ],
      edges: [
        { from: 'foot', to: 'loop' },
        { from: 'foot', to: 'tail' },
        { from: 'loop', to: 'after' },
        { from: 'before', to: 'foot' },
        { from: 'before', to: 'gap' },
        { from: 'gap', to: 'after' },
      ],
    },
    options: {
      quality: 2,
      linearLayout: false,
      nodeLengthPerMegabase: 11733.783910635502,
      minimumNodeLength: 5,
      edgeLength: 0.015243902439024388,
      nodeSegmentLength: 0.04573170731707316,
      componentSeparation: 15,
      rotateComponents: false,
      engine: 'stress',
      pane: {
        width: 1308,
        height: 163,
        unitsPerPx: 0.007621951219512194,
        lanePx: 15.57962477583986,
      },
      loopsToScale: true,
      unitsPerBase: 0.03048780487804878,
      maximumNodeSegments: 544,
    },
  }
  const { points } = placed(request)
  const tail = points('tail')
  const [foot] = points('foot')
  expect(polylineLength(tail)).toBeGreaterThan(0.98 * 1049.36)
  expect(polylineLength(tail)).toBeLessThan(1.02 * 1049.36)
  const off = Math.min(
    ...[tail[0]!, tail.at(-1)!].map(p =>
      Math.hypot(p.x - foot!.x, p.y - foot!.y),
    ),
  )
  expect(off).toBeLessThan(0.2)
}, 60_000)
