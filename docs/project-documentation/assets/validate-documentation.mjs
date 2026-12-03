// Run from any directory: node docs/project-documentation/assets/validate-documentation.mjs
// Read-only checks; emits JSON on stdout. No network, database, or source writes.
import { readFile, readdir, stat } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { dirname, resolve, relative, extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')
const base = resolve(root, 'docs/project-documentation')
const files = (await readdir(base, { recursive: true })).sort()
const errors = []
const fail = (file, issue) => errors.push({ file, issue })
const read = (p) => readFile(p, 'utf8')
const hash = (b) => createHash('sha256').update(b).digest('hex')
const required = ['README.md', '01-项目概述.md', '02-需求分析.md', '03-系统总体架构.md', '04-硬件与物联网设计.md', '05-软件功能模块设计.md', '06-数据库与接口设计.md', '07-核心业务流程.md', '08-AI智能识别设计.md', '09-系统开发实施.md', '10-系统测试.md', '11-系统部署与运维.md', '12-项目总结与未来规划.md', '13-项目冲突与问题分析.md']
for (const f of required) {
  if (!files.includes(f)) fail(f, 'required file missing')
  else if ((await read(resolve(base, f))).trim().length < 400) fail(f, 'chapter appears empty or too short')
}

const stripCode = (s) => s.replace(/^(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1\s*$/gm, '')
const headings = async (p) => {
  const text = stripCode(await read(p))
  const seen = new Map()
  const result = new Set()
  for (const m of text.matchAll(/^#{1,6}\s+(.+?)\s*#*$/gm)) {
    const id = m[1].toLowerCase().replace(/<[^>]*>/g, '').replace(/[\p{P}\p{S}]/gu, (c) => ['-', '_'].includes(c) ? c : '').replace(/\s/g, '-')
    const count = seen.get(id) || 0
    result.add(count ? `${id}-${count}` : id)
    seen.set(id, count + 1)
  }
  return result
}
let links = 0, images = 0, tables = 0
const markdown = files.filter((f) => f.endsWith('.md'))
for (const f of markdown) {
  const text = await read(resolve(base, f))
  if (!text.startsWith('# ')) fail(f, 'missing H1')
  let fence = null, tableWidth = null
  for (const [i, line] of text.split('\n').entries()) {
    const marker = line.match(/^\s*(`{3,}|~{3,})(.*)$/)
    if (marker) {
      if (!fence) fence = marker[1]
      else if (marker[1][0] === fence[0] && marker[1].length >= fence.length && !marker[2].trim()) fence = null
      continue
    }
    if (fence) continue
    if (line.trim().startsWith('|') && line.trim().endsWith('|')) {
      const count = line.trim().replace(/\\\|/g, '').split('|').length - 2
      if (tableWidth === null) { tableWidth = count; tables++ }
      else if (count !== tableWidth) fail(f, `table width mismatch at line ${i + 1}`)
    } else tableWidth = null
  }
  if (fence) fail(f, 'unclosed code fence')
  for (const m of stripCode(text).matchAll(/(!?)\[[^\]\n]*\]\((<[^>]+>|[^)\n]+)\)/g)) {
    let dest = m[2].trim().replace(/^<|>$/g, '')
    if (/^(?:https?:|mailto:|data:)/i.test(dest)) continue
    links++
    if (m[1]) images++
    let [path, anchor] = dest.split('#')
    path = decodeURIComponent(path)
    const absolute = path ? resolve(dirname(resolve(base, f)), path) : resolve(base, f)
    try {
      const info = await stat(absolute)
      if (m[1] && (!info.isFile() || info.size === 0)) fail(f, `empty image: ${dest}`)
      if (anchor && extname(absolute) === '.md' && !(await headings(absolute)).has(decodeURIComponent(anchor))) fail(f, `missing heading: ${dest}`)
    } catch { fail(f, `missing local target: ${dest}`) }
  }
}

const diagrams = files.filter((f) => f.endsWith('.mmd'))
const renderRecord = JSON.parse(await read(resolve(base, 'assets/diagram-validation.json')))
for (const f of diagrams) {
  const output = f.replace(/\.mmd$/, '.svg')
  const result = renderRecord.diagrams.find((d) => d.file === f)
  if (!result?.success) { fail(f, 'no successful Mermaid rendering evidence'); continue }
  if (hash(await readFile(resolve(base, f))) !== result.sourceSha256) fail(f, 'source changed since rendering')
  if (hash(await readFile(resolve(base, output))) !== result.svgSha256) fail(f, 'SVG changed since rendering')
}
if (diagrams.length < 10) fail('diagrams', 'fewer than 10 diagrams')
const svgFiles = files.filter((f) => f.endsWith('.svg'))
const xml = spawnSync('python3', ['-c', 'import sys,json,xml.etree.ElementTree as ET\nfor p in json.load(sys.stdin):\n r=ET.parse(p).getroot()\n assert r.tag=="{http://www.w3.org/2000/svg}svg",p\n assert r.attrib.get("viewBox"),p\nprint("SVG XML valid")'], { input: JSON.stringify(svgFiles.map((f) => resolve(base, f))), encoding: 'utf8' })
if (xml.status !== 0) fail('diagrams', xml.stderr || 'SVG XML parse failed')

const baseline = JSON.parse(await read(resolve(base, 'assets/source-inventory.json')))
let unchanged = 0
for (const item of baseline.files) {
  try {
    if (hash(await readFile(resolve(root, item.path))) !== item.sha256) fail(item.path, 'preexisting file changed since analysis baseline')
    else unchanged++
  } catch { fail(item.path, 'preexisting file missing') }
}
const listing = spawnSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' })
const known = new Set(baseline.files.map((f) => f.path))
const listedPaths = [...new Set(listing.stdout.split('\0').filter(Boolean))]
const newOutsideDocs = []
const trackedPathsAbsentFromWorkspace = []
for (const f of listedPaths.filter((f) => !known.has(f) && !f.startsWith('docs/project-documentation/'))) {
  try { await stat(resolve(root, f)); newOutsideDocs.push(f) }
  catch (error) {
    // git ls-files also lists already-deleted tracked paths; these are not new files.
    if (error.code === 'ENOENT') trackedPathsAbsentFromWorkspace.push(f)
    else fail(f, `stat failed: ${error.message}`)
  }
}
if (listing.status !== 0) fail('git', 'could not inspect nonignored file set')
if (newOutsideDocs.length) fail('workspace', `new nonignored files outside docs: ${newOutsideDocs.join(', ')}`)

const summary = {
  checkedAt: new Date().toISOString(),
  success: errors.length === 0,
  requiredDocuments: required.length,
  markdownFiles: markdown.length,
  localLinks: links,
  imageReferences: images,
  tables,
  mermaidSources: diagrams.length,
  svgFiles: svgFiles.length,
  svgXmlValid: xml.status === 0,
  baselineFiles: baseline.files.length,
  unchangedBaselineFiles: unchanged,
  newNonignoredFilesOutsideDocumentation: newOutsideDocs,
  trackedPathsAbsentFromWorkspace,
  limitations: ['Ignored/private files are excluded from the hash baseline.', 'External web links and production services are not probed.', 'Markdown checks cover local links, headings, fences and table widths, not every Markdown extension.'],
  errors,
}
console.log(JSON.stringify(summary, null, 2))
process.exitCode = summary.success ? 0 : 1
