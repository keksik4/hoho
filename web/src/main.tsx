import { createRoot } from 'react-dom/client'
import '@fontsource-variable/bricolage-grotesque'
import '@fontsource-variable/dm-sans'
import { App } from './App.tsx'
import './styles.css'
import './states.css'
import './layout.css'

createRoot(document.getElementById('root')!).render(<App />)
