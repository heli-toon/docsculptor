// Self-hosted preview styles so syntax highlighting, math, and icon glyphs
// render offline. These replace the previous CDN <link> tags and are bundled by
// Vite, which lets `public/sw.js` cache every asset.
import 'katex/dist/katex.min.css';
import 'highlight.js/styles/github.min.css';
import 'bootstrap-icons/font/bootstrap-icons.css';
