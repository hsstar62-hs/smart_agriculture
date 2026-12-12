import { readFile } from 'node:fs/promises'
import type { Plugin } from 'vite'

const landing = new URL('../../canopyos_dappled_source.html', import.meta.url)
const isAppRoute = (pathname: string) =>
  pathname === '/ops' || pathname.startsWith('/ops/') ||
  pathname === '/demo' || pathname === '/ui-preview'

/** Match the published Pages entry points in development and build previews. */
export function siteEntry(): Plugin {
  return {
    name: 'canopyos-site-entry',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const pathname = new URL(req.url ?? '/', 'http://localhost').pathname
        if (!['GET', 'HEAD'].includes(req.method ?? 'GET') || !['/', '/index.html'].includes(pathname)) return next()
        void readFile(landing, 'utf8').then(html => {
          res.setHeader('Content-Type', 'text/html; charset=utf-8')
          res.setHeader('Cache-Control', 'no-cache')
          res.end(req.method === 'HEAD' ? undefined : html.replaceAll('href="https://http.canopyos.eu.cc/ops"', 'href="/ops"'))
        }).catch(next)
      })
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, _res, next) => {
        const url = new URL(req.url ?? '/', 'http://localhost')
        if (isAppRoute(url.pathname)) req.url = '/ops-shell.html' + url.search
        next()
      })
    },
  }
}
