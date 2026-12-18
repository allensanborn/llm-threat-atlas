// React island: renders one LikeC4 view in a plain DOM node and reports clicks back to site/app.js.
// mountView(el, viewId, { onElement(id), onEdge({ label, source, target }), colorScheme }) -> { show(viewId), unmount() }
import { createRoot } from 'react-dom/client'
import { ReactLikeC4 } from './likec4.generated.jsx'

// modelRef is the LikeC4 FQN (llmApp.agentRuntime.contextAssembly); its last segment is the element id in camelCase.
const elementId = fqn => fqn.split('.').pop().replace(/[A-Z]/g, c => `-${c.toLowerCase()}`)

export function mountView(el, viewId, handlers = {}) {
  const root = createRoot(el)
  const render = id => root.render(
    <ReactLikeC4
      viewId={id}
      colorScheme={handlers.colorScheme}
      style={{ width: '100%', height: '100%' }}
      onNodeClick={node => node.modelRef && handlers.onElement?.(elementId(node.modelRef))}
      onEdgeClick={edge => handlers.onEdge?.({ label: edge.label ?? '', source: elementId(edge.source), target: elementId(edge.target) })}
    />,
  )
  render(viewId)
  return { show: render, unmount: () => root.unmount() }
}

window.LikeC4Island = { mountView } // global so an inlined copy works without a module import
