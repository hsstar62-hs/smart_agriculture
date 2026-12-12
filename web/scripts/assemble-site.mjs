import { readFile, writeFile } from 'node:fs/promises'

const appPath = new URL('../dist/index.html', import.meta.url)
const landingPath = new URL('../../canopyos_dappled_source.html', import.meta.url)
const [app, landing] = await Promise.all([
  readFile(appPath, 'utf8'),
  readFile(landingPath, 'utf8'),
])

if (!app.includes('id="app"') || !landing.includes('id="book"')) {
  throw new Error('Missing operations shell or CanopyOS landing page; refusing to publish incomplete output.')
}

// Keep the Vue entry separate so a direct visit to /ops/login never receives
// the presentation page. Relative console links also work on Pages previews.
const publishedLanding = landing.replaceAll('href="https://http.canopyos.eu.cc/ops"', 'href="/ops"')
await writeFile(new URL('../dist/ops-shell.html', import.meta.url), app)
await writeFile(appPath, publishedLanding)
console.log('Assembled CanopyOS: / → presentation; /ops/* → operations application.')
