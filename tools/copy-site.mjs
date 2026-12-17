// Assemble dist/: the hand-written site, the graph, and the source PDF + figures beside the LikeC4 build in dist/c4.
import { cpSync, mkdirSync } from 'node:fs'
mkdirSync('dist/data', { recursive: true })
cpSync('site', 'dist', { recursive: true })
cpSync('data/graph.json', 'dist/data/graph.json')
cpSync('source', 'dist/source', { recursive: true })
console.log('dist/ assembled')
