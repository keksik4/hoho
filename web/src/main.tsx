import { createRoot } from 'react-dom/client'
import '@fontsource-variable/bricolage-grotesque'
import '@fontsource-variable/dm-sans'
import { App } from './App.tsx'
import './styles.css'
import './states.css'
import './layout.css'
import './masthead.css'
import './shop.css'
import './winter.css'
import { paintSeason, readSeason } from './theme.ts'

paintSeason(readSeason())
createRoot(document.getElementById('root')!).render(<App />)
