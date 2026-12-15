import { readFile, readdir, writeFile } from 'node:fs/promises'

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
// Prefetch static files only. No auth or telemetry requests on the presentation page.
const assets = await readdir(new URL('../dist/assets/', import.meta.url))
const loginAssets = assets.filter(file => /^LoginPage-[\w-]+\.(css|js)$/.test(file))
const hints = [...app.matchAll(/(?:src|href)="(\/assets\/[^"]+\.(?:css|js))"/g)].map(match => match[1])
const prefetch = [...hints, ...loginAssets.map(name => '/assets/' + name)]
  .map(path => '<link rel="prefetch" crossorigin href="' + path + '">').join('\n')
const publishedLanding = landing.replace('</head>', prefetch + '\n</head>').replaceAll('href="https://http.canopyos.eu.cc/ops"', 'href="/ops"')
await writeFile(new URL('../dist/ops-shell.html', import.meta.url), app.replace('</head>', loginAssets
  .filter(file => file.endsWith('.js'))
  .map(file => '<link rel="modulepreload" crossorigin href="/assets/' + file + '">').join('') + '</head>'))
await writeFile(appPath, publishedLanding)
console.log('Assembled CanopyOS: / → presentation; /ops/* → operations application.')
