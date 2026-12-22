// LLM Threat Atlas prototype: bullseye navigation + per-risk panel over data/graph.json.
const PDF = 'source/owasp-top-10-llm-applications-2026.pdf'
const g = await (await fetch('data/graph.json')).json()

const risk = Object.fromEntries(g.risks.map(r => [r.risk, r]))
const el = Object.fromEntries(g.elements.map(e => [e.id, e]))
const fw = Object.fromEntries(g.frameworks.map(f => [f.id, f]))
const DASHED = new Set(g.rings.find(r => r.id === 'amplifier').risks)

const h = (tag, attrs = {}, ...kids) => {
  const n = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') n.className = v
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v)
    else if (v !== false && v != null) n.setAttribute(k, v === true ? '' : v)
  }
  for (const k of kids.flat()) if (k != null && k !== false) n.append(k)
  return n
}
const page = p => h('a', { class: 'pg', href: `${PDF}#page=${p}`, target: '_blank', rel: 'noopener', title: `Open PDF page ${p}` }, `p${p}`)
const elName = id => el[id]?.name.replace(/ \(.*\)$/, '') ?? id

// On a narrow screen the panel sits below the rings: bring it into view after a pick.
const revealPanel = () => {
  if (!matchMedia('(max-width: 760px)').matches) return
  const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches
  document.getElementById('panel').scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' })
}

// ---------- bullseye ----------
function chip(id) {
  const r = risk[id]
  return h('button', {
    class: `chip${DASHED.has(id) ? ' dashed' : ''}`, 'data-risk': id, 'aria-pressed': 'false',
    onclick: () => { select(id); revealPanel() },
  }, h('b', {}, id), ' ', r.title)
}
function rings() {
  const [entry, amp, impact] = ['entry', 'amplifier', 'impact'].map(k => g.rings.find(r => r.id === k))
  const ampTop = amp.risks.filter(r => ['LLM08', 'LLM09'].includes(r))
  const ampBottom = amp.risks.filter(r => !ampTop.includes(r))
  document.getElementById('rings').replaceChildren(
    h('div', { class: 'ring ring-entry' },
      h('span', { class: 'ring-label' }, '1 ', entry.name),
      h('div', { class: 'chips' }, entry.risks.map(chip)),
      h('div', { class: 'ring ring-amp' },
        h('span', { class: 'ring-label' }, '2 ', amp.name),
        h('div', { class: 'chips' }, ampTop.map(chip)),
        h('div', { class: 'ring ring-impact' },
          h('span', { class: 'ring-label' }, '3 ', impact.name),
          h('div', { class: 'chips col' }, impact.risks.map(chip))),
        h('div', { class: 'chips' }, ampBottom.map(chip)))))
}

// ---------- panel ----------
function moveText(r) {
  const now = Number(r.risk.slice(3))
  const was = r.name2025 ? `${r.name2025} (LLM${String(r.rank2025).padStart(2, '0')}:2025)` : `LLM${String(r.rank2025).padStart(2, '0')}:2025`
  if (r.rank2025 === now && !r.name2025) return 'Same rank as 2025'
  if (r.name2025) return `Renamed and re-scoped from ${was}`
  return `${r.rank2025 > now ? 'Up' : 'Down'} from ${was}`
}

const tabs = [
  ['spread', 'How it spreads'],
  ['scenarios', 'Attack scenarios'],
  ['defenses', 'Defenses'],
  ['examples', 'Examples'],
  ['frameworks', 'Frameworks'],
]
const IMPACT = { disclosure: 'Data leaks', integrity: 'Wrong or poisoned', 'unauthorized-action': 'Unauthorized action', 'availability-cost': 'Outage or cost' }
const ROLE = { entry: 'Entry', carrier: 'Carrier', impact: 'Impact', persists: 'Stays infected' }

// Zones: the same named groups the diagrams frame (data/components.json); components use their parent's.
const zoneOf = id => el[id]?.zone ?? zoneOf(el[id].parent)
const zoneRank = id => g.zones.findIndex(z => z.id === zoneOf(id))
const zoneName = id => g.zones.find(z => z.id === zoneOf(id)).name

const walk = (r, n) => h('a', { class: 'pg', href: `c4/#/view/${r.risk.toLowerCase()}_${n.toLowerCase()}/`, title: `Step through scenario ${n}` }, n)

// Per element: which roles it plays in this risk's scenarios, and what happens to it there.
// Slice filter for "How it spreads": null = all scenarios; otherwise a subset key from r.subsets
// (computed by tools/build_graph.py), which is also the LikeC4 view id tools/gen-c4.mjs writes.
let harm = null
let shownRisk = null
const subsetOf = r => r.subsets.find(x => x.key === harm) ?? null

function spreadTable(r, sub) {
  const rows = {}
  const row = id => (rows[id] ??= { roles: new Set(), ids: new Set(), what: [] })
  for (const s of r.scenarios.filter(s => !sub || sub.scenarios.includes(s.id.split('-')[1]))) {
    const p = s.path.filter(st => st.from !== st.to)
    if (!p.length) continue
    const n = s.id.split('-')[1]
    const entry = p[0].from === 'attacker' ? p[0].to : p[0].from
    row(entry).roles.add('entry'); row(entry).ids.add(n)
    for (const st of p) {
      if (st.to === 'attacker') continue
      const x = row(st.to); x.ids.add(n); x.what.push([n, st.action])
      if (st.from !== 'attacker') row(st.from).ids.add(n)
    }
    for (const id of s.impact.at) { const x = row(id); x.roles.add('impact'); x.ids.add(n); x.what.push([n, `harm: ${s.impact.what}`]) }
    for (const id of s.persists_in) row(id).roles.add('persists')
  }
  delete rows.attacker
  for (const x of Object.values(rows)) if (!x.roles.size || ![...x.roles].some(k => k !== 'persists')) x.roles.add('carrier')
  // same zone order as the diagram frames, on every page; within a zone, entry before carrier before impact
  const rank = x => (x.roles.has('entry') ? 0 : x.roles.has('impact') ? 2 : 1)
  return Object.entries(rows).sort((a, b) => zoneRank(a[0]) - zoneRank(b[0]) || rank(a[1]) - rank(b[1]))
}

function select(id, tab = 'spread') {
  for (const b of document.querySelectorAll('.chip')) b.setAttribute('aria-pressed', String(b.dataset.risk === id))
  history.replaceState(null, '', `#${id}/${tab}`)
  if (id !== shownRisk) harm = null
  shownRisk = id
  const r = risk[id]
  const ring = g.rings.find(x => x.risks.includes(id))
  const body = h('div', { class: 'tabbody' })
  const bar = h('div', { class: 'tabs', role: 'tablist' }, tabs.map(([k, label]) =>
    h('button', { role: 'tab', 'aria-selected': String(k === tab), onclick: () => select(id, k) }, label)))
  body.append(...render[tab](r))
  document.getElementById('panel').replaceChildren(
    h('header', { class: 'risk-head' },
      h('h2', {}, `${r.risk}:2026 ${r.title}`),
      h('p', { class: 'meta' }, `${ring.name} · ${moveText(r)} · `, page(r.pages[0])),
      h('p', {}, r.description),
      r.crossrefs?.length ? h('p', { class: 'xrefs' }, 'Related: ', r.crossrefs.map(x =>
        h('button', { class: 'xref', title: x.note, onclick: () => select(x.risk) }, x.risk))) : null),
    bar, body)
  mountDiagrams(r)
}

// ---------- diagrams: LikeC4 views rendered by the React island (island/main.jsx) ----------
let mounted = []
const diagram = (view, kind) => h('div', { class: 'c4mount', 'data-view': view, 'data-kind': kind, role: 'img', 'aria-label': `Diagram ${view}` })
const focusBox = () => h('div', { class: 'focus', id: 'focus', 'aria-live': 'polite' },
  h('p', { class: 'hint' }, 'Click a box to see what happens to it; click an arrow for its scenarios.'))
function mountDiagrams(r) {
  for (const m of mounted) m.unmount()
  mounted = []
  const dark = matchMedia('(prefers-color-scheme: dark)').matches || document.documentElement.dataset.theme === 'dark'
  for (const el of document.querySelectorAll('.c4mount')) {
    mounted.push(window.LikeC4Island.mountView(el, el.dataset.view, {
      colorScheme: dark ? 'dark' : 'light',
      onElement: id => showElement(r, id, el.dataset.kind),
      onEdge: edge => showEdge(r, edge),
    }))
  }
}
function showElement(r, id, kind) {
  const box = document.getElementById('focus')
  if (!box || !el[id]) return
  const row = spreadTable(r, subsetOf(r)).find(([x]) => x === id)?.[1]
  const mits = r.mitigations.filter(m => m.components.includes(id))
  const others = g.risks.filter(o => o.risk !== r.risk && o.scenarios.some(s => s.path.some(st => st.from === id || st.to === id))).map(o => o.risk)
  box.replaceChildren(...[ // replaceChildren would render null as text
    h('h3', {}, el[id].name),
    h('p', { class: 'where' }, h('span', { class: 'zone-tag' }, zoneName(id)), ' ', el[id].description),
    kind === 'attack'
      ? (row ? h('div', {},
          h('p', {}, [...row.roles].map(k => h('span', { class: `role ${k}` }, ROLE[k]))),
          row.what.length ? h('ul', {}, row.what.map(([n, t]) => h('li', {}, walk(r, n), ' ', t))) : h('p', {}, [...row.ids].map(n => walk(r, n)), ' attacker input enters here'))
        : h('p', { class: 'hint' }, 'Not on an attack path in this view.'))
      : null,
    mits.length ? h('div', {}, h('h4', {}, `Mitigations enforced here (${mits.length})`),
      h('ul', {}, mits.map(m => h('li', {}, m.title, ' ', h('span', { class: `basis ${m.effect_basis}` }, m.effect), ' ', page(m.page))))) : h('p', { class: 'hint' }, 'No mitigation for this risk is enforced here.'),
    others.length ? h('p', { class: 'where' }, 'Also on attack paths for: ', others.map(o => h('button', { class: 'xref', onclick: () => select(o) }, o))) : null].filter(Boolean))
}
// An attack arrow's label is only its scenario numbers; list what each scenario does on that step.
function showEdge(r, { label, source, target }) {
  const box = document.getElementById('focus')
  if (!box) return
  const ns = label.split(',').map(s => s.trim()).filter(s => /^S\d+$/.test(s))
  const steps = ns.map(n => {
    const s = r.scenarios.find(x => x.id.endsWith(`-${n}`))
    const st = s?.path.find(p => p.from === source && p.to === target)
    return [n, s, st]
  })
  box.replaceChildren(...[ // replaceChildren would render null as text
    h('h3', {}, el[source] && el[target] ? `${elName(source)} → ${elName(target)}` : 'Arrow'),
    ns.length
      ? h('ul', {}, steps.map(([n, s, st]) => h('li', {}, walk(r, n), ' ', st ? st.action : '', s ? h('span', { class: 'where' }, ` (${s.title})`) : null)))
      : h('p', { class: 'hint' }, 'Not an attack step.')].filter(Boolean))
}

const render = {
  spread: r => {
    const sub = subsetOf(r)
    const view = sub ? sub.key : r.risk.toLowerCase()
    return [
    r.subsets.length ? h('div', { class: 'harms', role: 'group', 'aria-label': `Show scenarios by ${r.subsets[0].by.toLowerCase()}` },
      h('span', { class: 'hint' }, `${r.subsets[0].by}:`),
      h('button', { class: 'xref', 'aria-pressed': String(!harm), onclick: () => { harm = null; select(r.risk, 'spread') } }, `All (${r.scenarios.length})`),
      r.subsets.map(x => h('button', { class: 'xref', 'aria-pressed': String(harm === x.key), onclick: () => { harm = x.key; select(r.risk, 'spread') } }, `${x.label} (${x.scenarios.length})`))) : null,
    h('ul', { class: 'legend' },
      h('li', { class: 'role entry' }, 'Entry (dotted): where attacker input gets in'),
      h('li', { class: 'role carrier' }, 'Carrier: passes it on'),
      h('li', { class: 'role impact' }, 'Impact (thick, larger box): where harm lands'),
      h('li', { class: 'role persists' }, 'Stays infected (dashed, stacked): keeps poisoned state for later sessions')),
    h('p', { class: 'hint' }, 'Only elements on an attack path are drawn. Red dashed arrows are attack steps, labelled with scenario numbers. Figure 4 places this risk at ', r.placed_at.map(elName).join(', '), r.placed_added?.length ? `; this site adds ${r.placed_added.map(elName).join(', ')}, where its scenarios run` : '', '.'),
    diagram(view, 'attack'),
    focusBox(),
    h('p', {}, h('a', { href: `c4/#/view/${view}/` }, 'Open in the diagram app →')),
    h('table', { class: 'spread' },
      h('thead', {}, h('tr', {}, h('th', {}, 'Element'), h('th', {}, 'Role'), h('th', {}, 'What happens there (scenario: step)'))),
      h('tbody', {}, spreadTable(r, sub).flatMap(([id, x], i, rows) => [
        i === 0 || zoneOf(rows[i - 1][0]) !== zoneOf(id) ? h('tr', { class: 'zone' }, h('th', { colspan: '3', scope: 'colgroup' }, zoneName(id))) : null,
        h('tr', {},
        h('td', {}, elName(id)),
        h('td', {}, [...x.roles].map(k => h('span', { class: `role ${k}` }, ROLE[k]))),
        h('td', {}, x.what.length
          ? h('ul', {}, x.what.map(([n, t]) => h('li', {}, walk(r, n), ' ', t)))
          : [...x.ids].map(n => walk(r, n)).concat(x.roles.has('entry') ? ' attacker input enters here' : ' starts a step from here')))]).filter(Boolean))),
    ]
  },
  scenarios: r => r.scenarios.map(s => h('article', { class: 'card' },
    h('h3', {}, `${s.id.split('-')[1]} · ${s.title} `, page(s.page)),
    h('p', {}, h('span', { class: `impact ${s.impact.type}` }, IMPACT[s.impact.type]), ' at ', s.impact.at.map(elName).join(', '), ': ', s.impact.what),
    s.persists_in.length ? h('p', { class: 'where' }, 'Stays infected in: ', s.persists_in.map(elName).join(', ')) : null,
    h('p', {}, s.summary),
    s.anatomy ? h('dl', { class: 'anatomy' },
      ['surface', 'propagation', 'encoding'].flatMap(k => [h('dt', {}, k), h('dd', {}, s.anatomy[k])])) : null,
    h('ol', { class: 'path' }, s.path.map(st => h('li', {}, h('b', {}, elName(st.from)), ' → ', h('b', {}, elName(st.to)), ': ', st.action))),
    h('p', {}, h('a', { href: `c4/#/view/${r.risk.toLowerCase()}_${s.id.split('-')[1].toLowerCase()}/` }, 'Walk through this path →')))),
  defenses: r => {
    const order = ['bound-impact', 'reduce-likelihood', 'detect', 'govern']
    const label = { 'bound-impact': 'Bounds the damage', 'reduce-likelihood': 'Lowers the odds', detect: 'Detects', govern: 'Governs' }
    return [
      h('p', { class: 'hint' }, 'Where this risk\'s mitigations are enforced. Green: bounds the damage. Blue: lowers the odds. Indigo: detects. Grey: governs. Below, grouped the same way; "stated" means the document says so, "inferred" is this site\'s reading.'),
      diagram(`${r.risk.toLowerCase()}_defenses`, 'defense'),
      focusBox(),
      modelCheck(r) ?? '',
      ...order.filter(k => r.mitigations.some(m => m.effect === k)).map(k => h('section', {},
        h('h3', {}, label[k]),
        r.mitigations.filter(m => m.effect === k).map(m => h('article', { class: 'card' },
          h('h4', {}, m.title, ' ', h('span', { class: `basis ${m.effect_basis}` }, m.effect_basis), ' ', page(m.page)),
          h('p', {}, m.summary),
          h('p', { class: 'where' }, 'Enforced at: ', m.components.map(elName).join(', '))))))]
  },
  examples: r => r.examples.map(x => h('article', { class: 'card' },
    h('h3', {}, x.title, ' ', page(x.page)), h('p', {}, x.summary),
    h('p', { class: 'where' }, 'Touches: ', x.components.map(elName).join(', ')))),
  frameworks: r => {
    const ms = g.mappings.filter(m => m.risk === r.risk)
    const cov = g.coverage.find(c => c.risk === r.risk)
    return g.frameworks.map(f => {
      const rows = ms.filter(m => m.framework === f.id)
      return h('section', { class: 'fw' },
        h('h3', {}, h('a', { href: f.url, target: '_blank', rel: 'noopener' }, f.name), ` ${f.version} `,
          h('span', { class: `cov ${cov[f.id]}` }, cov[f.id])),
        rows.length ? h('ul', {}, rows.map(m => h('li', { class: m.strength },
          h('b', {}, m.element), ' ', page(m.page), h('br'), m.relevance))) : h('p', { class: 'hint' }, 'No mapping.'))
    })
  },
}

// ---------- model checks (models/<name>/, results in data/model-checks.json) ----------
// Every model whose risks include this risk gets a section: verdict table, shortest failing paths, chart.
function modelCheck(r) {
  const models = Object.values(g.model_checks ?? {}).filter(mc => mc.risks.includes(r.risk))
  if (!models.length) return null
  return h('div', {}, models.map(mc => modelSection(mc)))
}
function modelSection(mc) {
  const verdict = res => res.holds
    ? h('span', { class: 'mc-holds' }, '✓ holds')
    : h('span', { class: 'mc-breaks' }, '✗ breaks')
  const cfg = Object.fromEntries(mc.configs.map(c => [c.id, c]))
  const chartCfg = cfg[mc.chart_config]
  return h('section', { class: 'modelcheck' },
    h('h3', {}, 'Checked by a model: ', mc.title),
    h('p', { class: 'hint' }, `Scenarios ${mc.scenarios.join(', ')}. A model checker (TLA+/TLC) tried every order of steps under each set of mitigations. "Breaks" means it found a path that breaks the rule; the shortest ones are below.`),
    h('div', { class: 'spread-wrap' }, h('table', { class: 'spread mc' },
      h('thead', {}, h('tr', {}, h('th', {}, 'Rule'), mc.configs.map(c => h('th', { title: c.label }, c.short)))),
      h('tbody', {}, mc.rules.map(rule => h('tr', {},
        h('td', {}, rule.text),
        mc.configs.map(c => h('td', {}, verdict(mc.results[c.id][rule.id])))))))),
    h('p', { class: 'where' }, Object.entries(mc.mitigations).map(([k, v]) => `${k}: ${v}`).join(' · ')),
    mc.paths_configs.flatMap(cid => {
      const broken = mc.rules.filter(rule => !mc.results[cid][rule.id].holds)
      if (!broken.length) return []
      return [ // one level only: h() flattens a single level of nesting
        h('h4', {}, `Shortest paths with ${cfg[cid].label[0].toLowerCase()}${cfg[cid].label.slice(1)}`),
        ...broken.map(rule => h('details', { class: 'card' },
          h('summary', {}, rule.text),
          h('ol', { class: 'path' }, mc.results[cid][rule.id].path.slice(1).map(st => h('li', {}, st))))),
      ]
    }).filter(Boolean),
    h('details', { class: 'card' },
      h('summary', {}, `Show the state chart (${chartCfg.label})`),
      h('img', { src: mc.chart, class: 'mc-chart', loading: 'lazy', alt: `State chart: ${mc.title} (${chartCfg.label}); states that break a rule are outlined red, the shortest bug path in blue.` })),
    h('details', { class: 'card' },
      h('summary', {}, 'Assumptions and what the model leaves out'),
      h('ul', {}, mc.assumptions.map(x => h('li', {}, x)))),
    h('p', {}, h('a', { href: `https://github.com/allensanborn/llm-threat-atlas/blob/main/${mc.source}`, target: '_blank', rel: 'noopener' }, 'Read the TLA+ model →')))
}

// ---------- framework lookup ----------
document.getElementById('lookup').addEventListener('submit', e => e.preventDefault())
document.getElementById('lookup-q').addEventListener('input', e => {
  const q = e.target.value.trim().toLowerCase()
  const out = document.getElementById('lookup-out')
  if (q.length < 2) return out.replaceChildren()
  const hits = g.mappings.filter(m => m.element.toLowerCase().includes(q) || (m.id ?? '').toLowerCase().includes(q))
  const groups = Object.groupBy(hits, m => `${m.framework} · ${m.element}`)
  out.replaceChildren(...Object.entries(groups).slice(0, 12).map(([k, ms]) => h('div', { class: 'hit' },
    h('b', {}, k), h('div', {}, ms.map(m => h('button', { class: `xref ${m.strength}`, title: m.relevance, onclick: () => select(m.risk, 'frameworks') }, m.risk))))),
  hits.length ? '' : 'No match.')
})

rings()
const [id, tab] = location.hash.slice(1).split('/')
if (risk[id]) select(id, render[tab] ? tab : 'spread')
