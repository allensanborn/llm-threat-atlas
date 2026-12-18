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
  let y = 0
  for (const r of rows) {
    let x = (maxW - rowWidth(r)) / 2
    for (const gr of r) {
      delta[gr.id] = [Math.round(x - gr.x), Math.round(y - gr.y)]
      x += gr.width + GAP_X
    }
    y += Math.max(...r.map(gr => gr.height)) + GAP_Y
  }

  // move every node with its top-level frame
  const top = id => (byId[id].parent ? top(byId[id].parent) : id)
  const shift = (bb, [dx, dy]) => bb && Object.assign(bb, { x: bb.x + dx, y: bb.y + dy })
  for (const n of v.nodes) {
    const d = delta[top(n.id)]
    shift(n, d)
    shift(n.labelBBox, d)
  }

  // arrows: inside one zone keep their shape; across zones redraw between the moved boxes
  const pairCount = {}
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
    const cx = n => n.x + n.width / 2
    const cy = n => n.y + n.height / 2
    let p0, p3, c1, c2
    if (t.y >= s.y + s.height) { // target below
      p0 = [cx(s) + off, s.y + s.height]; p3 = [cx(t) + off, t.y]
      const d = (p3[1] - p0[1]) / 2; c1 = [p0[0], p0[1] + d]; c2 = [p3[0], p3[1] - d]
    } else if (t.y + t.height <= s.y) { // target above
      p0 = [cx(s) + off, s.y]; p3 = [cx(t) + off, t.y + t.height]
      const d = (p0[1] - p3[1]) / 2; c1 = [p0[0], p0[1] - d]; c2 = [p3[0], p3[1] + d]
    } else { // side by side
      const right = t.x > s.x
      p0 = [right ? s.x + s.width : s.x, cy(s) + off]; p3 = [right ? t.x : t.x + t.width, cy(t) + off]
      const d = (p3[0] - p0[0]) / 2; c1 = [p0[0] + d, p0[1]]; c2 = [p3[0] - d, p3[1]]
    }
    e.points = [p0, c1, c2, p3].map(p => p.map(Math.round))
    if (e.labelBBox) { // label at the curve's midpoint
      const mx = (p0[0] + 3 * c1[0] + 3 * c2[0] + p3[0]) / 8
      const my = (p0[1] + 3 * c1[1] + 3 * c2[1] + p3[1]) / 8
      Object.assign(e.labelBBox, { x: Math.round(mx - e.labelBBox.width / 2), y: Math.round(my - e.labelBBox.height / 2) })
    }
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
