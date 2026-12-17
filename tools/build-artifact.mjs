// Build the claude.ai Artifact bundle from dist/: one fragment index.html (CSS+JS inlined, no doctype/html/head/body),
// c4.html (single-file LikeC4 app), data/graph.json, source PDF. Usage: ART=<outdir> node tools/build-artifact.mjs  (run `npm run build` first)
import { readFileSync, writeFileSync, mkdirSync, cpSync, rmSync } from 'node:fs'
import { execSync } from 'node:child_process'
const out = process.env.ART ?? '.scratch/artifact'
const tmp = '.scratch/c4-single'
const inl = s => s.replaceAll('</script', '<\\/script') // keep inline JS from closing its tag
// U+FFFD and NUL appear only inside LikeC4's JS template literals; the escape is equivalent there and the Artifact host rejects the raw char
const esc = s => s.replaceAll('\uFFFD', '\\uFFFD').replaceAll('\x00', '\\x00') // NUL too: router cache keys
mkdirSync(`${out}/data`, { recursive: true }); mkdirSync(`${out}/source`, { recursive: true })
rmSync(tmp, { recursive: true, force: true })
execSync(`likec4 build model -o ${tmp} --output-single-file --use-hash-history -t 'LLM Threat Atlas'`, { stdio: 'inherit' })
writeFileSync(`${out}/c4.html`, esc(readFileSync(`${tmp}/index.html`, 'utf8')))
cpSync('dist/data/graph.json', `${out}/data/graph.json`)
cpSync('dist/source/owasp-top-10-llm-applications-2026.pdf', `${out}/source/owasp-top-10-llm-applications-2026.pdf`)

const c4 = s => s.replaceAll('c4/#/', 'c4.html#/')
const html = readFileSync('dist/index.html', 'utf8')
const body = html.match(/<body>([\s\S]*)<\/body>/)[1].replace(/<script[^>]*src=[^>]*><\/script>/g, '')
const title = html.match(/<title>[\s\S]*?<\/title>/)[0]
const css = readFileSync('dist/style.css', 'utf8')
const views = readFileSync('dist/island.js', 'utf8') // React island; sets window.LikeC4Island
const app = readFileSync('dist/app.js', 'utf8')
writeFileSync(`${out}/index.html`,
  `${title}\n<style>\n${css}\n</style>\n${c4(body)}\n<script type="module">\n${esc(inl(views))}\n</script>\n<script type="module">\n${inl(c4(app))}\n</script>\n`)
console.log(`artifact written to ${out}`)
