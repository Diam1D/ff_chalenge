import '@fontsource/inter/400.css'
import '@fontsource/inter/500.css'
import '@fontsource/inter/600.css'
import '@fontsource/inter/700.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import tokens from '../../stage-2/context/design-tokens.json'
import { App } from './App'
import './styles.css'

for (const [name, value] of Object.entries(tokens.colors)) {
  document.documentElement.style.setProperty('--' + name, value)
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
