// Pin zone positions: same zone grid on every attack and defense view.
// Usage: node tools/pin-layout.mjs <likec4-export.json> <snapshot-dir>
// Takes LikeC4's own automatic layout (from `likec4 export json`), moves each zone frame and everything
// inside it to a fixed slot in ZONE_ROWS, keeps arrows that stay inside a zone, redraws arrows that
// cross zones as one curve between the two boxes, and writes LikeC4 manual-layout snapshots
// (<view>.likec4.snap), which `likec4 build` and `likec4 gen react` then use instead of auto layout.
// Must run on an export made WITHOUT existing snapshots, or it would re-pin its own output.
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs'

const [exportPath, outDir] = process.argv.slice(2)
const ZONE_ROWS = [ // fixed slots, top to bottom, left to right
  ['people', 'inputs'],
  ['front-door'],
  ['agent-core'],
  ['supply', 'model', 'data'],
  ['actions', 'observability'],
]
const GAP_X = 80
const GAP_Y = 110

const zones = JSON.parse(readFileSync('data/components.json', 'utf8')).zones
const zoneByName = Object.fromEntries(zones.map(z => [z.name, z.id]))
const views = JSON.parse(readFileSync(exportPath, 'utf8')).views

rmSync(outDir, { recursive: true, force: true })
mkdirSync(outDir, { recursive: true })

let pinned = 0
for (const v of Object.values(views)) {
  const groups = v.nodes.filter(n => n.kind === '@group')
  // only views whose top-level frames are all zones (attack and defense views)
  if (!groups.length || !groups.every(gr => zoneByName[gr.title] && !gr.parent)) continue
  const byId = Object.fromEntries(v.nodes.map(n => [n.id, n]))
  const zoneOfGroup = Object.fromEntries(groups.map(gr => [zoneByName[gr.title], gr]))

  // slot each present zone into its row, rows stacked, each row centred on the widest
  const rows = ZONE_ROWS.map(row => row.map(z => zoneOfGroup[z]).filter(Boolean)).filter(r => r.length)
  const rowWidth = r => r.reduce((s, gr) => s + gr.width, 0) + GAP_X * (r.length - 1)
  const maxW = Math.max(...rows.map(rowWidth))
  const delta = {} // group id -> [dx, dy]
  const rowOf = {} // group id -> row index
  const rowBox = [] // row index -> { top, bottom }
  let y = 0
  rows.forEach((r, i) => {
    let x = (maxW - rowWidth(r)) / 2
    for (const gr of r) {
      delta[gr.id] = [Math.round(x - gr.x), Math.round(y - gr.y)]
      rowOf[gr.id] = i
      x += gr.width + GAP_X
    }
    const h = Math.max(...r.map(gr => gr.height))
    rowBox.push({ top: y, bottom: y + h })
    y += h + GAP_Y
  })

  // move every node with its top-level frame
  const top = id => (byId[id].parent ? top(byId[id].parent) : id)
  const shift = (bb, [dx, dy]) => bb && Object.assign(bb, { x: bb.x + dx, y: bb.y + dy })
  for (const n of v.nodes) {
    const d = delta[top(n.id)]
    shift(n, d)
    shift(n.labelBBox, d)
  }

  // arrows: inside one zone keep their shape; across zones redraw between the moved boxes.
  // Adjacent rows (or neighbouring zones in a row) get one curve, which only crosses the gap between them.
  // Anything further travels through the gaps: into the gap next to the source row, along a side
  // channel outside the grid, back in through the gap next to the target row. Each routed arrow takes
  // its own lane, and its label sits on the side channel, clear of the boxes.
  const cx = n => n.x + n.width / 2
  const cy = n => n.y + n.height / 2
  const gutterBelow = i => rowBox[i].bottom + GAP_Y / 2
  const gutterAbove = i => rowBox[i].top - GAP_Y / 2
  const between = (zs, zt) => { // zones strictly between two zones of the same row
    const [a, b] = [byId[zs], byId[zt]].sort((p, q) => p.x - q.x)
    return groups.some(gr => rowOf[gr.id] === rowOf[zs] && gr.x > a.x && gr.x < b.x)
  }
  const bezier = (...pts) => [pts[0], ...pts.slice(1).flatMap((p, i) => { // straight runs as a cubic chain
    const a = pts[i]
    return [[a[0] + (p[0] - a[0]) / 3, a[1] + (p[1] - a[1]) / 3], [a[0] + 2 * (p[0] - a[0]) / 3, a[1] + 2 * (p[1] - a[1]) / 3], p]
  })]
  const placeLabel = (e, [x, y]) => e.labelBBox && Object.assign(e.labelBBox, { x: Math.round(x - e.labelBBox.width / 2), y: Math.round(y - e.labelBBox.height / 2) })
  const pairCount = {}
  const lanes = { left: 0, right: 0, gutter: {} }
  for (const e of v.edges) {
    const zs = top(e.source)
    const zt = top(e.target)
    if (zs === zt) {
      const [dx, dy] = delta[zs]
      e.points = e.points.map(([px, py]) => [px + dx, py + dy])
      shift(e.labelBBox, delta[zs])
      continue
    }
    const key = [e.source, e.target].sort().join('|')
    const k = (pairCount[key] = (pairCount[key] ?? 0) + 1) - 1
    const off = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 36 // spread parallel arrows
    const s = byId[e.source]
    const t = byId[e.target]
    const rs = rowOf[zs]
    const rt = rowOf[zt]
    const gutterLane = y0 => { const n = (lanes.gutter[y0] = (lanes.gutter[y0] ?? 0) + 1) - 1; return y0 + ((n % 2 ? 1 : -1) * Math.ceil(n / 2) * 10) }
    let pts
    let label
    if (Math.abs(rt - rs) === 1 || (rs === rt && !between(zs, zt))) { // neighbours: one curve
      let p0, p3, c1, c2
      if (rt > rs) {
        p0 = [cx(s) + off, s.y + s.height]; p3 = [cx(t) + off, t.y]
        const d = (p3[1] - p0[1]) / 2; c1 = [p0[0], p0[1] + d]; c2 = [p3[0], p3[1] - d]
      } else if (rt < rs) {
        p0 = [cx(s) + off, s.y]; p3 = [cx(t) + off, t.y + t.height]
        const d = (p0[1] - p3[1]) / 2; c1 = [p0[0], p0[1] - d]; c2 = [p3[0], p3[1] + d]
      } else {
        const right = t.x > s.x
        p0 = [right ? s.x + s.width : s.x, cy(s) + off]; p3 = [right ? t.x : t.x + t.width, cy(t) + off]
        const d = (p3[0] - p0[0]) / 2; c1 = [p0[0] + d, p0[1]]; c2 = [p3[0] - d, p3[1]]
      }
      pts = [p0, c1, c2, p3]
      label = [(p0[0] + 3 * c1[0] + 3 * c2[0] + p3[0]) / 8, (p0[1] + 3 * c1[1] + 3 * c2[1] + p3[1]) / 8]
    } else if (rs === rt) { // same row, zones in between: dip through the gap below the row
      const gy = gutterLane(gutterBelow(rs))
      const a = [cx(s) + off, s.y + s.height]
      const b = [cx(t) + off, t.y + t.height]
      pts = bezier(a, [a[0], gy], [b[0], gy], b)
      label = [(a[0] + b[0]) / 2, gy]
    } else { // several rows apart: gap, side channel, gap
      const down = rt > rs
      const side = (cx(s) + cx(t)) / 2 < maxW / 2 ? 'left' : 'right'
      const lane = lanes[side]++
      const xc = side === 'left' ? -60 - lane * 26 : maxW + 60 + lane * 26
      const y1 = gutterLane(down ? gutterBelow(rs) : gutterAbove(rs))
      const y2 = gutterLane(down ? gutterAbove(rt) : gutterBelow(rt))
      const a = [cx(s) + off, down ? s.y + s.height : s.y]
      const b = [cx(t) + off, down ? t.y : t.y + t.height]
      pts = bezier(a, [a[0], y1], [xc, y1], [xc, y2], [b[0], y2], b)
      label = [xc, y1 + (y2 - y1) * (0.25 + 0.25 * (lane % 3))] // stagger so neighbouring lanes' labels don't stack
    }
    e.points = pts.map(p => p.map(Math.round))
    placeLabel(e, label)
  }

  // bounds around everything that moved
  const boxes = [...v.nodes, ...v.edges.map(e => e.labelBBox).filter(Boolean)]
  const pts = v.edges.flatMap(e => e.points)
  const minX = Math.min(...boxes.map(b => b.x), ...pts.map(p => p[0]))
  const minY = Math.min(...boxes.map(b => b.y), ...pts.map(p => p[1]))
  const maxX = Math.max(...boxes.map(b => b.x + b.width), ...pts.map(p => p[0]))
  const maxY = Math.max(...boxes.map(b => b.y + b.height), ...pts.map(p => p[1]))
  v.bounds = { x: minX, y: minY, width: maxX - minX, height: maxY - minY }

  writeFileSync(`${outDir}/${v.id}.likec4.snap`, JSON.stringify(v))
  pinned++
}
console.log(`pin-layout: ${pinned} views pinned to the zone grid`)
