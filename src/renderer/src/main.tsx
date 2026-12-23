import { createRoot } from 'react-dom/client'
import { App } from './App'
import { connect } from './lib/host'
import './tokens.css'
import './app.css'
import './studio.css'

void connect().then(() => createRoot(document.getElementById('root')!).render(<App />))
