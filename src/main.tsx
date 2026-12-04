import { render } from 'solid-js/web'
import { isDesktop, isMac } from './lib/env'
import { applyPrefs } from './prefs'
import './app.css'
import './interactions.css'

// macOS: the window is sidebar glass with the traffic lights over the page
if (isDesktop && isMac) document.documentElement.classList.add('glass')
// in a plain browser (pnpm dev) a fake backend stands in for Rust
if (!isDesktop && import.meta.env.DEV) await import('./lib/mock')
applyPrefs()

const { App } = await import('./App')
render(() => <App />, document.getElementById('root')!)
