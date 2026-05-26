const periodOptions = [
  ['today', '今天'],
  ['7days', '7 天'],
  ['30days', '30 天'],
  ['month', '本月'],
  ['all', '全部'],
]

const state = {
  period: localStorage.getItem('codeburn.codex.period') || 'today',
  selectedDate: null,
  timer: null,
}

const app = document.querySelector('#app')
const tabs = document.querySelector('#periodTabs')
const refreshButton = document.querySelector('#refreshButton')
const lastUpdated = document.querySelector('#lastUpdated')

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function formatMoney(value, currency) {
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
  }).format(value || 0)
}

function formatInteger(value) {
  return new Intl.NumberFormat().format(value || 0)
}

function formatCompact(value) {
  return new Intl.NumberFormat(undefined, {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value || 0)
}

function formatPercent(value) {
  if (value == null) return '—'
  return `${Number(value).toFixed(1)}%`
}

function relativeTime(isoString) {
  const date = new Date(isoString)
  const diffMs = Date.now() - date.getTime()
  const diffSec = Math.round(diffMs / 1000)
  if (diffSec < 5) return '刚刚刷新'
  if (diffSec < 60) return `${diffSec} 秒前刷新`
  const diffMin = Math.round(diffSec / 60)
  if (diffMin < 60) return `${diffMin} 分钟前刷新`
  return date.toLocaleString()
}

function lastPathSegment(value) {
  const raw = String(value || '')
  const parts = raw.split(/[\\/]+/).filter(Boolean)
  return parts.at(-1) || raw || '未知'
}

function buildTabs() {
  tabs.innerHTML = ''
  for (const [key, label] of periodOptions) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = `period-button${!state.selectedDate && state.period === key ? ' active' : ''}`
    button.textContent = label
    button.addEventListener('click', () => {
      if (!state.selectedDate && state.period === key) return
      state.period = key
      state.selectedDate = null
      localStorage.setItem('codeburn.codex.period', key)
      buildTabs()
      loadData()
    })
    tabs.appendChild(button)
  }

  if (state.selectedDate) {
    const chip = document.createElement('span')
    chip.className = 'period-date-chip'
    chip.textContent = `选中日期：${state.selectedDate}`
    tabs.appendChild(chip)
  }
}

function totalTokens(tokens) {
  return (tokens?.input || 0) + (tokens?.output || 0) + (tokens?.cacheRead || 0) + (tokens?.cacheWrite || 0)
}

function dailyTokens(day, report) {
  if (Number.isFinite(day.tokenTotal)) return day.tokenTotal
  const periodTokens = totalTokens(report.overview.tokens)
  const periodCost = report.overview.cost || 0
  if (!periodTokens || !periodCost || !day.cost) return 0
  return Math.round(periodTokens * (day.cost / periodCost))
}

function formatDateLabel(date) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date || '')
  if (!match) return date || '选中日期'
  return `${match[1]}年${Number(match[2])}月${Number(match[3])}日`
}

function renderMetricCards(report, status, selectedDate) {
  const currency = status.currency || report.currency || 'USD'
  if (selectedDate) {
    const tokens = totalTokens(report.overview.tokens)
    const dateLabel = formatDateLabel(selectedDate)
    return `
      <section class="metrics-grid fade-up">
        <article class="metric-card">
          <div class="metric-label">选中日期开销</div>
          <div class="metric-value">${formatMoney(report.overview.cost, currency)}</div>
          <div class="metric-sub">${dateLabel} · ${formatInteger(report.overview.calls)} 次调用</div>
        </article>
        <article class="metric-card">
          <div class="metric-label">调用次数</div>
          <div class="metric-value">${formatInteger(report.overview.calls)}</div>
          <div class="metric-sub">${formatInteger(report.overview.sessions)} 个会话 · ${dateLabel}</div>
        </article>
        <article class="metric-card">
          <div class="metric-label">Token 总量</div>
          <div class="metric-value">${formatCompact(tokens)}</div>
          <div class="metric-sub">${formatInteger(tokens)} tokens · ${dateLabel}</div>
        </article>
        <article class="metric-card">
          <div class="metric-label">缓存命中率</div>
          <div class="metric-value">${formatPercent(report.overview.cacheHitPercent)}</div>
          <div class="metric-sub">${dateLabel}</div>
        </article>
      </section>
    `
  }

  return `
    <section class="metrics-grid fade-up">
      <article class="metric-card">
        <div class="metric-label">目前今日开销</div>
        <div class="metric-value">${formatMoney(status.today.cost, currency)}</div>
        <div class="metric-sub">今日 00:00 至当前 · ${formatInteger(status.today.calls)} 次调用</div>
      </article>
      <article class="metric-card">
        <div class="metric-label">调用次数</div>
        <div class="metric-value">${formatInteger(report.overview.calls)}</div>
        <div class="metric-sub">${formatInteger(report.overview.sessions)} 个会话 · 当前筛选周期</div>
      </article>
      <article class="metric-card">
        <div class="metric-label">目前本月开销</div>
        <div class="metric-value">${formatMoney(status.month.cost, currency)}</div>
        <div class="metric-sub">本月 1 日 00:00 至当前 · ${formatInteger(status.month.calls)} 次调用</div>
      </article>
      <article class="metric-card">
        <div class="metric-label">缓存命中率</div>
        <div class="metric-value">${formatPercent(report.overview.cacheHitPercent)}</div>
        <div class="metric-sub">当前筛选周期</div>
      </article>
    </section>
  `
}

function renderTokenStrip(tokens) {
  const items = [
    ['输入 Token', tokens.input],
    ['输出 Token', tokens.output],
    ['缓存读取', tokens.cacheRead],
  ]

  return `
    <section class="panel fade-up">
      <div class="panel-header">
        <div>
          <h2 class="panel-title">Token 构成</h2>
          <div class="panel-subtitle">本地读取 Codex 会话后按 CodeBurn 的规则汇总。</div>
        </div>
        <div class="mini-chip">提供方: Codex</div>
      </div>
      <div class="token-strip token-strip-three">
        ${items.map(([name, value]) => `
          <article class="token-card">
            <div class="token-name">${name}</div>
            <div class="token-value">${formatCompact(value)}</div>
            <div class="muted">${formatInteger(value)}</div>
          </article>
        `).join('')}
      </div>
    </section>
  `
}

function renderDailyChart(daily, report, currency) {
  if (!daily?.length) {
    return emptyPanel('每日消耗')
  }

  const maxCost = Math.max(...daily.map((day) => Number(day.cost || 0)), 1)

  return `
    <section class="panel fade-up daily-chart-panel">
      <div class="panel-header">
        <div>
          <h2 class="panel-title">每日消耗</h2>
          <div class="panel-subtitle">鼠标悬浮在柱子上可查看当天花费与 Token 消耗。</div>
        </div>
      </div>
      <div class="daily-chart" role="img" aria-label="每日消耗柱状图">
        ${daily.map((day) => {
          const height = Math.max(2, (Number(day.cost || 0) / maxCost) * 100)
          const tokens = dailyTokens(day, report)
          const label = String(day.date || '').slice(5) || '未知'
          return `
            <div class="daily-bar-item">
              <button
                class="daily-bar-button"
                type="button"
                data-date="${escapeHtml(day.date)}"
                style="--bar-height:${height}%"
                aria-label="${escapeHtml(`${day.date}: ${formatMoney(day.cost, currency)}, ${formatInteger(tokens)} tokens`)}"
              >
                <span class="daily-tooltip">
                  <strong>${escapeHtml(day.date)}</strong>
                  <span>${formatMoney(day.cost, currency)}</span>
                  <span>${formatInteger(tokens)} tokens</span>
                </span>
                <span class="daily-bar"></span>
              </button>
              <span class="daily-label">${escapeHtml(label)}</span>
            </div>
          `
        }).join('')}
      </div>
    </section>
  `
}

function emptyPanel(title) {
  return `
    <section class="panel fade-up">
      <div class="panel-header">
        <div>
          <h2 class="panel-title">${escapeHtml(title)}</h2>
          <div class="panel-subtitle">暂无数据</div>
        </div>
      </div>
      <div class="muted">暂无数据</div>
    </section>
  `
}

function renderBarPanel(title, subtitle, items, valueKey, renderMeta, options = {}) {
  if (!items?.length) return emptyPanel(title)

  const max = Math.max(...items.map((item) => Number(item[valueKey] || 0)), 1)
  return `
    <section class="panel fade-up">
      <div class="panel-header">
        <div>
          <h2 class="panel-title">${escapeHtml(title)}</h2>
          <div class="panel-subtitle">${escapeHtml(subtitle)}</div>
        </div>
      </div>
      <div class="bar-list">
        ${items.map((item) => {
          const value = Number(item[valueKey] || 0)
          const rawName = item.name || item.date || item.project || '未知'
          const name = options.name === 'lastPath' ? lastPathSegment(item.path || rawName) : rawName
          return `
            <article class="bar-row" title="${escapeHtml(item.path || item.project || item.name || '')}">
              <div class="bar-topline">
                <div class="bar-name">${escapeHtml(name)}</div>
                <div class="bar-meta">${renderMeta(item)}</div>
              </div>
              <div class="bar-track">
                <div class="bar-fill" style="width:${Math.max(6, (value / max) * 100)}%"></div>
              </div>
              <div class="bar-bottomline">
                <span>${escapeHtml(options.name === 'lastPath' ? lastPathSegment(item.path || rawName) : rawName)}</span>
                <span>${escapeHtml(formatCompact(value))}</span>
              </div>
            </article>
          `
        }).join('')}
      </div>
    </section>
  `
}

function renderProjects(projects, currency) {
  const topProjects = (projects || []).slice(0, 5)
  return renderBarPanel(
    '项目分布',
    '哪些项目最消耗 Codex 预算。',
    topProjects,
    'cost',
    (item) => `${formatMoney(item.cost, currency)} · ${formatInteger(item.sessions)} 个会话`,
    { name: 'lastPath' },
  )
}

function renderModels(models, currency) {
  return renderBarPanel(
    '模型分布',
    '按模型看 Token 和成本结构。',
    models || [],
    'cost',
    (item) => `${formatMoney(item.cost, currency)} · ${formatCompact(item.inputTokens + item.outputTokens + item.cacheReadTokens)} tokens`,
  )
}

function renderApp(payload) {
  const report = payload.report
  const status = payload.status
  const currency = status.currency || report.currency || 'USD'
  const showDailyChart = !state.selectedDate && state.period !== 'today'

  if (!report?.overview) {
    app.innerHTML = document.querySelector('#emptyState').innerHTML
    return
  }

  app.innerHTML = `
    ${renderMetricCards(report, status, state.selectedDate)}
    ${renderTokenStrip(report.overview.tokens)}
    ${showDailyChart ? renderDailyChart(report.daily, report, currency) : ''}
    <section class="double-grid">
      ${renderProjects(report.projects, currency)}
      ${renderModels(report.models, currency)}
    </section>
  `
}

function renderError(message) {
  app.innerHTML = `
    <section class="error-card fade-up">
      <h2>加载失败</h2>
      <p>${escapeHtml(message)}</p>
    </section>
  `
}

async function loadData() {
  refreshButton.disabled = true
  refreshButton.textContent = '刷新中...'
  lastUpdated.textContent = '正在读取本地数据'

  try {
    const params = state.selectedDate
      ? `date=${encodeURIComponent(state.selectedDate)}`
      : `period=${encodeURIComponent(state.period)}`
    const response = await fetch(`/api/data?${params}`, {
      cache: 'no-store',
    })
    const payload = await response.json()
    if (!response.ok) {
      throw new Error(payload.details || payload.error || '未知错误')
    }
    renderApp(payload)
    lastUpdated.textContent = relativeTime(payload.report.generated)
    document.title = `CodeBurn Codex 仪表盘 · ${payload.report.period}`
  } catch (error) {
    renderError(String(error.message || error))
    lastUpdated.textContent = '刷新失败'
  } finally {
    refreshButton.disabled = false
    refreshButton.textContent = '立即刷新'
  }
}

function startAutoRefresh() {
  clearInterval(state.timer)
  state.timer = setInterval(loadData, 30_000)
}

buildTabs()
app.addEventListener('click', (event) => {
  const button = event.target.closest('.daily-bar-button[data-date]')
  if (!button) return

  const date = button.dataset.date
  if (!date) return

  state.selectedDate = date
  buildTabs()
  loadData()
})
refreshButton.addEventListener('click', loadData)
startAutoRefresh()
loadData()
