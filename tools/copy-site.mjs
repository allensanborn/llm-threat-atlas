// Assemble dist/: the hand-written site, the graph, and the source PDF + figures beside the LikeC4 build in dist/c4.
import { cpSync, mkdirSync, readFileSync } from 'node:fs'
mkdirSync('dist/data', { recursive: true })
cpSync('site', 'dist', { recursive: true })
cpSync('data/graph.json', 'dist/data/graph.json')
cpSync('source', 'dist/source', { recursive: true })
// each model's rendered chart, at the path its check.json names
for (const [key, mc] of Object.entries(JSON.parse(readFileSync('data/model-checks.json', 'utf8')))) {
  mkdirSync(`dist/models/${key}`, { recursive: true })
  cpSync(mc.chart, `dist/${mc.chart}`)
}
console.log('dist/ assembled')
