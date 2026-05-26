import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, dirname, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)
const __dirname = dirname(fileURLToPath(import.meta.url))
const repoRoot = dirname(__dirname)
const publicDir = join(__dirname, 'public')
const port = Number(process.env.CODEBURN_DASHBOARD_PORT || 32107)
const ttlMs = 15_000

const cache = new Map()

const staticTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
}

function json(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  })
  res.end(JSON.stringify(payload))
}

function sendText(res, status, body, contentType = 'text/plain; charset=utf-8') {
  res.writeHead(status, {
    'Content-Type': contentType,
    'Cache-Control': 'no-store',
  })
  res.end(body)
}

function mapPeriod(period) {
  switch (period) {
    case 'today':
      return ['today', '--format', 'json']
    case 'month':
      return ['month', '--format', 'json']
    case '30days':
      return ['report', '-p', '30days', '--format', 'json']
    case 'all':
      return ['report', '-p', 'all', '--format', 'json']
    case '7days':
    default:
      return ['report', '--format', 'json']
  }
}

function isIsoDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value || '')
}

async function runCodeburn(args) {
  const tsxCli = join(repoRoot, 'node_modules', 'tsx', 'dist', 'cli.mjs')
  const cli = join(repoRoot, 'src', 'cli.ts')
  const { stdout } = await execFileAsync(
    process.execPath,
    [tsxCli, cli, ...args, '--provider', 'codex'],
    {
      cwd: repoRoot,
      maxBuffer: 16 * 1024 * 1024,
      windowsHide: true,
    },
  )
  return JSON.parse(stdout)
}

function totalTokens(tokens) {
  return (tokens?.input || 0) + (tokens?.output || 0) + (tokens?.cacheRead || 0) + (tokens?.cacheWrite || 0)
}

async function mapWithConcurrency(items, limit, mapper) {
  const results = new Array(items.length)
  let nextIndex = 0

  async function worker() {
    while (nextIndex < items.length) {
      const index = nextIndex++
      results[index] = await mapper(items[index], index)
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, () => worker()),
  )
  return results
}

async function addDailyTokenTotals(report) {
  if (!Array.isArray(report.daily) || report.daily.length === 0) return report

  const daily = await mapWithConcurrency(report.daily, 4, async (day) => {
    if (!day?.date) return day

    try {
      const singleDay = await cached(`day:${day.date}`, () =>
        runCodeburn(['report', '--from', day.date, '--to', day.date, '--format', 'json']),
      )
      return {
        ...day,
        tokenTotal: totalTokens(singleDay.overview?.tokens),
      }
    } catch {
      return day
    }
  })

  return { ...report, daily }
}

async function cached(key, producer) {
  const now = Date.now()
  const hit = cache.get(key)
  if (hit && now - hit.time < ttlMs) return hit.value
  if (hit?.pending) return hit.pending

  const pending = producer()
    .then((value) => {
      cache.set(key, { time: Date.now(), value })
      return value
    })
    .catch((error) => {
      cache.delete(key)
      throw error
    })

  cache.set(key, { time: now, value: hit?.value, pending })
  return pending
}

async function getDashboardData(period, date) {
  const reportArgs = date
    ? ['report', '--from', date, '--to', date, '--format', 'json']
    : mapPeriod(period)
  const cacheKey = date ? `dashboard:date:${date}` : `dashboard:${period}`

  return cached(cacheKey, async () => {
    const [status, rawReport] = await Promise.all([
      runCodeburn(['status', '--format', 'json']),
      runCodeburn(reportArgs),
    ])
    const report = await addDailyTokenTotals(rawReport)

    return {
      provider: 'codex',
      officialVisual: {
        tui: true,
        macMenubar: true,
        windowsNativeGui: false,
      },
      status,
      report,
    }
  })
}

async function serveStatic(reqPath, res) {
  const safePath = reqPath === '/' ? '/index.html' : reqPath
  const normalized = normalize(safePath).replace(/^(\.\.[/\\])+/, '')
  const filePath = join(publicDir, normalized)

  if (!filePath.startsWith(publicDir)) {
    return sendText(res, 403, 'Forbidden')
  }

  try {
    const data = await readFile(filePath)
    const contentType = staticTypes[extname(filePath)] || 'application/octet-stream'
    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': 'no-store',
    })
    res.end(data)
  } catch {
    sendText(res, 404, 'Not found')
  }
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://127.0.0.1:${port}`)

  if (url.pathname === '/healthz') {
    return json(res, 200, { ok: true })
  }

  if (url.pathname === '/api/data') {
    const date = url.searchParams.get('date') || ''
    const period = url.searchParams.get('period') || 'today'
    if (date && !isIsoDate(date)) {
      return json(res, 400, {
        error: 'Invalid date',
        details: 'date must be YYYY-MM-DD',
      })
    }

    try {
      return json(res, 200, await getDashboardData(period, date))
    } catch (error) {
      return json(res, 500, {
        error: 'Failed to load CodeBurn data',
        details: String(error?.message || error),
      })
    }
  }

  if (url.pathname === '/' || url.pathname.endsWith('.js') || url.pathname.endsWith('.css') || url.pathname.endsWith('.html')) {
    return serveStatic(url.pathname, res)
  }

  sendText(res, 404, 'Not found')
})

server.listen(port, '127.0.0.1', () => {
  process.stdout.write(`CodeBurn dashboard listening on http://127.0.0.1:${port}/\n`)
})
