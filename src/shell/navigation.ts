export type Route = '/' | '/goal' | '/plan' | '/plan/month' | '/plan/year' | '/budget' | '/board'

// A modal owns exactly one disposable history entry. Wait for its pop before
// pushing a replacement sheet or route so a later Back never repeats a command.
let retiring = false
let callbacks: (() => void)[] = []
export function retireLayer() {
  if (retiring || !history.state?.layer) return
  retiring = true
  function finished() {
    window.removeEventListener('popstate', finished)
    clearTimeout(id)
    queueMicrotask(() => {
      retiring = false
      const work = callbacks
      callbacks = []
      work.forEach((run) => run())
    })
  }
  const id = window.setTimeout(finished, 600)
  window.addEventListener('popstate', finished)
  history.back()
}
export function layerRetiring() {
  return retiring
}
export function afterLayer(run: () => void) {
  if (retiring) callbacks.push(run)
  else if (history.state?.layer && document.querySelector('dialog[open]')) {
    // Caller closes its own modal in the same React event.
    window.setTimeout(() => {
      if (retiring) callbacks.push(run)
      else run()
    }, 0)
  } else run()
}
export function navigate(path: Route) {
  afterLayer(() => {
    if (window.location.pathname !== path) history.pushState(null, '', path)
  })
}
