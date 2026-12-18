// React island: renders one LikeC4 view in a plain DOM node and reports clicks back to site/app.js.
// mountView(el, viewId, { onElement(id), onEdge({ label, source, target }), colorScheme }) -> { show(viewId), unmount() }
// The box takes its height from the view's own proportions, so the diagram fills the panel's width at a
// readable size and the page scrolls; wheel zoom and panning are off so page scrolling is never trapped
// (the full diagram app, linked under the panel, keeps them).
import { createRoot } from 'react-dom/client'
import { $likec4data, ReactLikeC4 } from './likec4.generated.jsx'

// modelRef is the LikeC4 FQN (llmApp.agentRuntime.contextAssembly); its last segment is the element id in camelCase.
const elementId = fqn => fqn.split('.').pop().replace(/[A-Z]/g, c => `-${c.toLowerCase()}`)

function viewBounds(id) {
  const data = $likec4data.get()
  return (data.manualLayouts?.[id] ?? data.views?.[id])?.bounds
}

export function mountView(el, viewId, handlers = {}) {
  const root = createRoot(el)
  let current = viewId
  const size = () => {
    const b = viewBounds(current)
    if (!b?.width) return
    // a little padding around the fitted view; never shorter than a readable minimum
    el.style.height = `${Math.max(360, Math.round(el.clientWidth * (b.height / b.width)) + 48)}px`
  }
  const resize = new ResizeObserver(size)
  resize.observe(el)
  const render = id => {
    current = id
    size()
    root.render(
      <ReactLikeC4
        viewId={id}
        colorScheme={handlers.colorScheme}
        style={{ width: '100%', height: '100%' }}
        zoomable={false}
        pannable={false}
        controls={false}
        enableElementTags={false}
        onNodeClick={node => node.modelRef && handlers.onElement?.(elementId(node.modelRef))}
        onEdgeClick={edge => handlers.onEdge?.({ label: edge.label ?? '', source: elementId(edge.source), target: elementId(edge.target) })}
      />,
    )
  }
  render(viewId)
  return { show: render, unmount: () => { resize.disconnect(); root.unmount() } }
}

window.LikeC4Island = { mountView } // global so an inlined copy works without a module import
