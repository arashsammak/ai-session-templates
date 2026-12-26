import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
// Loaded from disk so the dashboard also works offline and from a double click.
for (const [file, range] of [['arabic', 'U+0600-06FF,U+200C-200F,U+FB50-FDFF,U+FE70-FEFF'], ['latin', 'U+0000-00FF,U+2000-200B,U+2010-206F,U+2212']])
  new FontFace('Estedad', `url(fonts/estedad-${file}-wght-normal.woff2)`, { weight: '100 900', unicodeRange: range }).load().then((f) => document.fonts.add(f)).catch(() => {})
createRoot(document.getElementById('root')!).render(<App />)
