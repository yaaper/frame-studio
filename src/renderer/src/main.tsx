import { createRoot } from 'react-dom/client'
import { App } from './App'
import { connect } from './lib/host'
import './styles/tokens.css'
import './styles/base.css'
import './styles/frame.css'
import './styles/film.css'
import './styles/point.css'
import './styles/script.css'
import './styles/cutting.css'
import './styles/studio.css'
import './styles/pages.css'

void connect().then(() => createRoot(document.getElementById('root')!).render(<App />))
