// A node as the engine takes it. `length` is in bp, drawn at the request's
// `nodeLengthPerMegabase`, or `drawn` units long where that is given, and `bp`
// its bases where `length` was changed to draw it. A node of rank 0 is the reference backbone, `start`
// its reference position, and an optional `x`/`y` is where its chain starts: a
// backbone seeded along x is held straight and in order.
export interface StressNode {
  id: string
  length: number
  bp?: number
  drawn?: number
  x?: number
  y?: number
  stable?: { rank: number; start?: number }
}

// A link leaves the END of `from` read `fromStrand` and arrives at the START of
// `to` read `toStrand`. An id ending in `+` or `-` is a node read that way, so a
// strand that disagrees with it enters the other side.
export interface StressEdge {
  from: string
  to: string
  fromStrand?: '+' | '-'
  toStrand?: '+' | '-'
}

// `options` carries the drawn scale (`nodeLengthPerMegabase`,
// `minimumNodeLength`, `nodeSegmentLength`, `edgeLength`) and, unless
// StressOptions says otherwise, `quality` (0-4), `seed` and
// `componentSeparation`. `maximumNodeSegments` is the most pieces one node is
// laid in, however long it is drawn. `pane` is what an anchored drawing is laid out for.
// `loopsToScale` draws a loop as long as its bases of backbone, however many
// short nodes it is cut into, and `unitsPerBase` is how long a base of backbone
// is where the request seeds it at its bases and not end to end.
export interface StressRequest {
  graph: {
    nodes: StressNode[]
    edges: StressEdge[]
  }
  options: Record<string, unknown> & {
    pane?: StressPane
    loopsToScale?: boolean
    unitsPerBase?: number
  }
}

// The room a drawing is fitted to, in px, and how far apart two lines are drawn
// there to read as two. `unitsPerPx` where the scale is the host's: loops then
// come in to the height, at one share of their length
export interface StressPane {
  width: number
  height: number
  lanePx: number
  unitsPerPx?: number
}

export interface NodeSegment {
  x: number
  y: number
}

export interface LayoutResult {
  nodePositions: Record<string, NodeSegment[]>
}
