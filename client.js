window.__ModuleLoader__.load({
  id: 'dsh-ai-usage',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'aiUsage'
    const KIND = 'aiUsage'
    const ID = 'dsh-ai-usage'


    const zh = {
      'tab.title': '用度分析',
      'guide.title': '用度分析',
      'guide.description': '按项目、会话、日期看 token、费用与效率评价',
      'header.label': 'AI 用度分析',
      'period.today': '今天',
      'period.7d': '7 天',
      'period.30d': '30 天',
      'period.month': '本月',
      'period.all': '全部',
      refresh: '刷新',
      loading: '读取中…',
      retry: '重试',
      error: '读取失败',
      calls: '次调用',
      sessions: '个会话',
      tokens: 'token',
      cacheHit: '缓存命中',
      perCall: '单次',
      peak: '高峰',
      offPeak: '空闲',
      byProject: '按项目',
      'src.share': '占合计',
      'src.zero': '本区间无消耗',
      'src.last': '最近',
      'unreg.title': '未登记的插件会话',
      'unreg.hint': '这些会话没有来源登记，可能是新插件或某个插件漏记了一条。让它在自己的数据根写一份 用度来源.json，就会单独成块。',
      updated: '更新于',
      empty: '这个区间还没有调用记录',
      'current.peak': '当前高峰价',
      'current.off': '当前空闲价',
      'next.toPeak': '转高峰',
      'next.toOff': '转空闲',
      note: '按官方挂牌价折算，不是账单实付',
      'label.cost': '合计成本',
      'delta.vs': '较上期',
      'stat.calls': '调用',
      'stat.tokens': '总 token',
      'stat.perCall': '单次均摊',
      'chart.title': '每日成本',
      'chart.hourly': '分时成本',
      'chart.peak': '峰值',
      'coach.title': '怎么用更省',
      'range.month': '按月',
      'range.custom': '自定义',
      'range.apply': '应用',
      'range.from': '从',
      'range.to': '到',
      'banner.free': '空闲价 · 现在跑长任务最划算',
      'banner.peak': '高峰价 · 现在适合短问短答',
      'banner.nextPeak': '转高峰（单价 ×2）',
      'banner.nextFree': '转空闲（单价 ÷2）',
      'banner.remain': '还有',
      'banner.min': '分钟',
      'banner.hour': '小时',
      'grade.efficient': '高效',
      'grade.steady': '稳健',
      'grade.heavy': '偏重',
      'grade.poor': '待优化',
      'eval.title': '评价',
      'eval.cost': '每 1k 输出',
      'eval.gen': '生成',
      'eval.read': '重读',
      'eval.ref': '参考',
      'eval.basis': '只看用量结构，不看内容质量',
    }
    const en = {
      'tab.title': 'Usage analysis',
      'guide.title': 'Usage analysis',
      'guide.description': 'Tokens, cost, and an efficiency verdict by project, session, and day',
      'header.label': 'AI usage analysis',
      'period.today': 'Today',
      'period.7d': '7 days',
      'period.30d': '30 days',
      'period.month': 'This month',
      'period.all': 'All',
      refresh: 'Refresh',
      loading: 'Loading…',
      retry: 'Retry',
      error: 'Could not load',
      calls: 'calls',
      sessions: 'sessions',
      tokens: 'tokens',
      cacheHit: 'cache hit',
      perCall: 'per call',
      peak: 'Peak',
      offPeak: 'Off-peak',
      byProject: 'By project',
      'src.share': 'of total',
      'src.zero': 'no usage in range',
      'src.last': 'last',
      'unreg.title': 'Unregistered plugin sessions',
      'unreg.hint': 'These sessions have no source registration — a new plugin, or one missing a row. Have it write 用度来源.json in its data root.',
      updated: 'Updated',
      empty: 'No calls in this period yet',
      'current.peak': 'Peak rate now',
      'current.off': 'Off-peak rate now',
      'next.toPeak': 'to peak at',
      'next.toOff': 'to off-peak at',
      note: 'Official list rate, not your invoice',
      'label.cost': 'Total cost',
      'delta.vs': 'vs previous',
      'stat.calls': 'Calls',
      'stat.tokens': 'Tokens',
      'stat.perCall': 'Per call',
      'chart.title': 'Daily cost',
      'chart.hourly': 'Hourly cost',
      'chart.peak': 'Peak',
      'coach.title': 'How to spend less',
      'range.month': 'By month',
      'range.custom': 'Custom',
      'range.apply': 'Apply',
      'range.from': 'From',
      'range.to': 'To',
      'banner.free': 'Off-peak · long sessions are cheapest now',
      'banner.peak': 'Peak · keep it to short exchanges now',
      'banner.nextPeak': 'peak starts (price ×2)',
      'banner.nextFree': 'off-peak starts (price ÷2)',
      'banner.remain': 'in',
      'banner.min': 'min',
      'banner.hour': 'h',
      'grade.efficient': 'Efficient',
      'grade.steady': 'Steady',
      'grade.heavy': 'Heavy',
      'grade.poor': 'Needs work',
      'eval.title': 'Evaluation',
      'eval.cost': 'Per 1k output',
      'eval.gen': 'generation',
      'eval.read': 're-read',
      'eval.ref': 'For reference:',
      'eval.basis': 'Usage structure only; content quality is not judged',
    }

    const PERIODS = ['today', '7d', '30d', 'month', 'all']

    const CSS = `
.aiu-root, .aiu-header-btn {
  --aiu-blue: #103060;
  --aiu-green: #487048;
  --aiu-orange: #d08030;
}
body[data-ds-dark-theme] .aiu-root, body[data-ds-dark-theme] .aiu-header-btn {
  --aiu-blue: #7ea2dd;
  --aiu-green: #8cbc93;
  --aiu-orange: #e6a365;
}
@keyframes aiu-rise { from { opacity:0; transform:translateY(7px) } to { opacity:1; transform:none } }
@keyframes aiu-pulse { 0%,100% { opacity:.45; transform:scale(.85) } 50% { opacity:1; transform:scale(1.12) } }
@keyframes aiu-spin { to { transform:rotate(360deg) } }
.aiu-root { position:relative; display:flex; flex-direction:column; gap:12px; height:100%; box-sizing:border-box; padding:14px 14px 20px; overflow:auto; background:var(--dsw-specific-sidebar-fill); color:var(--dsw-alias-label-primary); font-size:13px; line-height:1.45; }
.aiu-root::before { content:''; position:absolute; inset:0 0 auto 0; height:210px; pointer-events:none; background:radial-gradient(130% 100% at 12% -10%, color-mix(in srgb, var(--aiu-blue) 15%, transparent), transparent 72%); }
.aiu-head, .aiu-chips, .aiu-card, .aiu-section, .aiu-row, .aiu-insights, .aiu-foot { position:relative; }
.aiu-head { display:flex; align-items:center; gap:8px; }
.aiu-brand { display:inline-flex; align-items:center; gap:7px; min-width:0; flex:1; }
.aiu-brand-icon { display:inline-flex; color:var(--aiu-blue); flex:none; }
.aiu-title { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:13px; font-weight:600; letter-spacing:.01em; }
.aiu-icon-btn { display:inline-flex; align-items:center; justify-content:center; width:26px; height:26px; padding:0; border:0; border-radius:7px; background:transparent; color:var(--dsw-alias-label-secondary); cursor:pointer; font-size:15px; line-height:1; transition:background .15s ease, color .15s ease; }
.aiu-icon-btn:hover { background:color-mix(in srgb, var(--aiu-blue) 10%, transparent); color:var(--aiu-blue); }
.aiu-icon-btn[data-loading="true"] { color:var(--aiu-blue); }
.aiu-icon-btn[data-loading="true"] > span { display:inline-block; animation:aiu-spin .9s linear infinite; }
.aiu-icon-btn:focus-visible, .aiu-chip:focus-visible, .aiu-header-btn:focus-visible { outline:2px solid color-mix(in srgb, var(--aiu-blue) 70%, transparent); outline-offset:2px; }
.aiu-chips { display:flex; gap:6px; flex-wrap:wrap; }
.aiu-chip { border:0.5px solid var(--dsw-alias-border-l1); background:transparent; color:var(--dsw-alias-label-secondary); border-radius:999px; padding:3px 11px; font-size:11px; cursor:pointer; font-family:inherit; transition:all .16s ease; }
.aiu-chip:hover { border-color:color-mix(in srgb, var(--aiu-blue) 40%, transparent); color:var(--dsw-alias-label-primary); }
.aiu-chip[data-active="true"] { background:linear-gradient(180deg, color-mix(in srgb, var(--aiu-blue) 18%, transparent), color-mix(in srgb, var(--aiu-blue) 8%, transparent)); border-color:color-mix(in srgb, var(--aiu-blue) 48%, transparent); color:var(--dsw-alias-label-primary); }
.aiu-card { border:0.5px solid var(--dsw-alias-border-l1); border-radius:13px; background:var(--dsw-alias-bg-layer-1); padding:13px; box-shadow:0 14px 34px -30px color-mix(in srgb, var(--aiu-blue) 45%, transparent); animation:aiu-rise .45s cubic-bezier(.2,.7,.2,1) both; }
.aiu-hero { background:linear-gradient(155deg, color-mix(in srgb, var(--aiu-blue) 11%, var(--dsw-alias-bg-layer-1)), var(--dsw-alias-bg-layer-1) 62%); }
.aiu-hero-top { display:flex; align-items:flex-start; gap:10px; }
.aiu-hero-main { flex:1; min-width:0; }
.aiu-kicker { font-size:10px; letter-spacing:.08em; text-transform:uppercase; color:var(--dsw-alias-label-secondary); }
.aiu-cost { margin-top:2px; font-size:31px; font-weight:650; letter-spacing:-.035em; font-variant-numeric:tabular-nums; line-height:1.1; }
.aiu-delta { display:inline-flex; align-items:center; gap:3px; margin-top:6px; font-size:11px; padding:1px 7px; border-radius:999px; background:var(--dsw-alias-bg-layer-2); color:var(--dsw-alias-label-secondary); }
.aiu-delta[data-dir="up"] { color:var(--aiu-orange); }
.aiu-delta[data-dir="down"] { color:var(--aiu-green); }
.aiu-donut { position:relative; width:68px; height:68px; flex:none; }
.aiu-donut-center { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:0; }
.aiu-donut-center b { font-size:13px; font-weight:650; font-variant-numeric:tabular-nums; letter-spacing:-.02em; }
.aiu-donut-center span { font-size:9.5px; color:var(--dsw-alias-label-secondary); }
.aiu-stats { display:grid; grid-template-columns:repeat(3,1fr); gap:7px; margin-top:11px; }
.aiu-stat { border-radius:9px; padding:7px 8px; background:color-mix(in srgb, var(--dsw-alias-bg-layer-2) 65%, transparent); }
.aiu-stat-v { font-size:14px; font-weight:600; font-variant-numeric:tabular-nums; letter-spacing:-.02em; }
.aiu-stat-l { font-size:10px; color:var(--dsw-alias-label-secondary); }
.aiu-splitbar { display:flex; height:7px; border-radius:4px; overflow:hidden; background:var(--dsw-alias-bg-layer-2); }
.aiu-splitbar > i { display:block; height:100%; transition:width .5s cubic-bezier(.2,.7,.2,1); }
.aiu-splitbar > i.peak { background:linear-gradient(180deg, var(--aiu-orange), color-mix(in srgb, var(--aiu-orange) 70%, transparent)); }
.aiu-splitbar > i.off { background:linear-gradient(180deg, var(--aiu-green), color-mix(in srgb, var(--aiu-green) 70%, transparent)); }
.aiu-legend { display:flex; justify-content:space-between; gap:8px; margin-top:6px; color:var(--dsw-alias-label-secondary); font-size:11px; }
.aiu-legend b { color:var(--dsw-alias-label-primary); font-weight:600; font-variant-numeric:tabular-nums; }
.aiu-chart-head { display:flex; align-items:baseline; justify-content:space-between; gap:8px; margin-bottom:6px; }
.aiu-chart-title { font-size:11px; font-weight:600; color:var(--dsw-alias-label-secondary); letter-spacing:.03em; }
.aiu-chart-peak { font-size:10px; color:var(--dsw-alias-label-secondary); font-variant-numeric:tabular-nums; }
.aiu-spark { width:100%; height:72px; display:block; overflow:visible; }
.aiu-axis { display:flex; justify-content:space-between; margin-top:2px; font-size:10px; color:var(--dsw-alias-label-secondary); font-variant-numeric:tabular-nums; }
.aiu-section { display:flex; align-items:center; justify-content:space-between; font-size:10px; font-weight:600; color:var(--dsw-alias-label-secondary); text-transform:uppercase; letter-spacing:.08em; }
.aiu-whale-total, .aiu-yx-total, .aiu-src-total { font-size:10.5px; color:var(--dsw-alias-label-secondary); padding:2px 0 6px; font-variant-numeric:tabular-nums; }
    .aiu-src-zero { font-size:10.5px; color:var(--dsw-alias-label-secondary); padding:2px 0 2px; font-variant-numeric:tabular-nums; }
    .aiu-unreg-hint { font-size:10px; line-height:1.5; color:var(--dsw-alias-label-secondary); padding:4px 0 0; }
.aiu-row { display:grid; grid-template-columns:18px 1fr auto; gap:3px 8px; padding:8px 0; border-bottom:0.5px solid var(--dsw-alias-border-l1); animation:aiu-rise .5s cubic-bezier(.2,.7,.2,1) both; }
.aiu-row:last-child { border-bottom:0; }
.aiu-rank { grid-row:span 2; display:flex; align-items:flex-start; justify-content:center; padding-top:1px; font-size:10px; font-weight:650; color:var(--dsw-alias-label-secondary); font-variant-numeric:tabular-nums; }
.aiu-row[data-top="true"] .aiu-rank { color:var(--aiu-orange); }
.aiu-row-label { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:12.5px; }
.aiu-row-cost { font-variant-numeric:tabular-nums; font-size:12.5px; font-weight:600; }
.aiu-row-meta { grid-column:2 / -1; color:var(--dsw-alias-label-secondary); font-size:10.5px; font-variant-numeric:tabular-nums; }
.aiu-row-bar { grid-column:2 / -1; height:3px; border-radius:2px; background:var(--dsw-alias-bg-layer-2); overflow:hidden; }
.aiu-row-bar > i { display:block; height:100%; border-radius:2px; background:linear-gradient(90deg, color-mix(in srgb, var(--aiu-blue) 45%, transparent), var(--aiu-blue)); transition:width .5s cubic-bezier(.2,.7,.2,1); }
.aiu-insights { display:flex; flex-direction:column; gap:7px; }
.aiu-insight { position:relative; padding:8px 10px 8px 12px; border-radius:9px; background:var(--dsw-alias-bg-layer-1); border:0.5px solid var(--dsw-alias-border-l1); font-size:12px; color:var(--dsw-alias-label-secondary); animation:aiu-rise .5s cubic-bezier(.2,.7,.2,1) both; }
.aiu-insight::before { content:''; position:absolute; left:0; top:8px; bottom:8px; width:2px; border-radius:2px; background:linear-gradient(180deg, var(--aiu-blue), var(--aiu-green)); }
.aiu-foot { margin-top:auto; padding-top:2px; color:var(--dsw-alias-label-secondary); font-size:10.5px; display:flex; flex-direction:column; gap:3px; }
.aiu-live { display:inline-flex; align-items:center; gap:6px; }
.aiu-live-dot { width:6px; height:6px; border-radius:50%; background:var(--aiu-green); animation:aiu-pulse 2.4s ease-in-out infinite; }
.aiu-live-dot[data-peak="true"] { background:var(--aiu-orange); }
.aiu-error { color:var(--dsw-alias-state-error-primary); font-size:12px; display:flex; align-items:center; gap:8px; }
.aiu-header-btn { display:inline-flex; align-items:center; justify-content:center; width:28px; height:28px; padding:0; border:0; border-radius:7px; background:transparent; color:var(--dsw-alias-label-secondary); cursor:pointer; transition:background .15s ease, color .15s ease; }
.aiu-header-btn:hover { background:color-mix(in srgb, var(--aiu-blue) 12%, transparent); color:var(--aiu-blue); }
.aiu-banner { position:relative; display:flex; align-items:flex-start; gap:10px; padding:10px 12px; border-radius:12px; border:0.5px solid; animation:aiu-rise .4s cubic-bezier(.2,.7,.2,1) both; }
.aiu-banner[data-peak="true"] { border-color:color-mix(in srgb, var(--aiu-orange) 40%, transparent); background:linear-gradient(135deg, color-mix(in srgb, var(--aiu-orange) 16%, transparent), color-mix(in srgb, var(--aiu-orange) 5%, transparent)); }
.aiu-banner[data-peak="false"] { border-color:color-mix(in srgb, var(--aiu-green) 42%, transparent); background:linear-gradient(135deg, color-mix(in srgb, var(--aiu-green) 16%, transparent), color-mix(in srgb, var(--aiu-green) 5%, transparent)); }
.aiu-banner-dot { margin-top:5px; width:8px; height:8px; border-radius:50%; flex:none; animation:aiu-pulse 2s ease-in-out infinite; }
.aiu-banner[data-peak="true"] .aiu-banner-dot { background:var(--aiu-orange); }
.aiu-banner[data-peak="false"] .aiu-banner-dot { background:var(--aiu-green); }
.aiu-banner-main { min-width:0; display:flex; flex-direction:column; gap:2px; }
.aiu-banner-title { font-size:12.5px; font-weight:600; }
.aiu-banner-sub { font-size:11px; color:var(--dsw-alias-label-secondary); }
.aiu-banner-sub b { color:var(--dsw-alias-label-primary); font-weight:600; font-variant-numeric:tabular-nums; }
.aiu-range { display:flex; gap:6px; align-items:center; flex-wrap:wrap; }
.aiu-select { appearance:none; border:0.5px solid var(--dsw-alias-border-l1); background:var(--dsw-alias-bg-layer-1); color:var(--dsw-alias-label-primary); border-radius:8px; padding:3px 22px 3px 9px; font-size:11px; font-family:inherit; cursor:pointer; background-image:linear-gradient(45deg,transparent 50%,var(--dsw-alias-label-secondary) 50%),linear-gradient(135deg,var(--dsw-alias-label-secondary) 50%,transparent 50%); background-position:calc(100% - 12px) 52%,calc(100% - 8px) 52%; background-size:4px 4px; background-repeat:no-repeat; }
.aiu-select[data-active="true"] { border-color:color-mix(in srgb, var(--aiu-blue) 48%, transparent); }
.aiu-custom { display:flex; gap:6px; align-items:center; flex-wrap:wrap; padding:8px; border-radius:10px; background:var(--dsw-alias-bg-layer-1); border:0.5px solid var(--dsw-alias-border-l1); }
.aiu-custom input[type="date"] { border:0.5px solid var(--dsw-alias-border-l1); background:transparent; color:var(--dsw-alias-label-primary); border-radius:7px; padding:3px 6px; font-size:11px; font-family:inherit; color-scheme:light dark; }
.aiu-eval { background:linear-gradient(160deg, color-mix(in srgb, var(--aiu-blue) 8%, var(--dsw-alias-bg-layer-1)), var(--dsw-alias-bg-layer-1) 55%); }
.aiu-eval-head { display:flex; align-items:center; gap:8px; }
.aiu-eval-badge { font-size:11px; font-weight:650; padding:1px 8px; border-radius:999px; }
.aiu-eval-badge[data-grade="efficient"] { color:var(--aiu-green); background:color-mix(in srgb, var(--aiu-green) 16%, transparent); }
.aiu-eval-badge[data-grade="steady"] { color:var(--aiu-blue); background:color-mix(in srgb, var(--aiu-blue) 14%, transparent); }
.aiu-eval-badge[data-grade="heavy"] { color:var(--aiu-orange); background:color-mix(in srgb, var(--aiu-orange) 16%, transparent); }
.aiu-eval-badge[data-grade="poor"] { color:var(--dsw-alias-state-error-primary); background:color-mix(in srgb, var(--dsw-alias-state-error-primary) 14%, transparent); }
.aiu-eval-score { margin-left:auto; font-size:11px; color:var(--dsw-alias-label-secondary); font-variant-numeric:tabular-nums; }
.aiu-eval-score b { font-size:15px; color:var(--dsw-alias-label-primary); }
.aiu-eval-verdict { margin-top:8px; font-size:12.5px; }
.aiu-eval-cost { margin-top:8px; font-size:11px; color:var(--dsw-alias-label-secondary); }
.aiu-eval-cost b { font-size:13px; color:var(--dsw-alias-label-primary); font-variant-numeric:tabular-nums; }
.aiu-eval-grid { display:grid; grid-template-columns:1fr 1fr; gap:9px 12px; margin-top:11px; }
.aiu-eval-metric { display:flex; flex-direction:column; gap:3px; }
.aiu-eval-metric-top { display:flex; align-items:baseline; justify-content:space-between; gap:6px; font-size:10.5px; color:var(--dsw-alias-label-secondary); }
.aiu-eval-metric-top b { color:var(--dsw-alias-label-primary); font-weight:600; font-variant-numeric:tabular-nums; }
.aiu-eval-bar { height:4px; border-radius:2px; background:var(--dsw-alias-bg-layer-2); overflow:hidden; }
.aiu-eval-bar > i { display:block; height:100%; border-radius:2px; transition:width .5s cubic-bezier(.2,.7,.2,1); }
.aiu-eval-bar[data-tone="good"] > i { background:var(--aiu-green); }
.aiu-eval-bar[data-tone="mid"] > i { background:var(--aiu-blue); }
.aiu-eval-bar[data-tone="low"] > i { background:var(--aiu-orange); }
.aiu-eval-ref { margin-top:9px; color:var(--dsw-alias-label-secondary); font-size:10.5px; }
.aiu-eval-compare { margin-top:8px; display:flex; flex-wrap:wrap; gap:6px; }
.aiu-eval-chip { font-size:10.5px; padding:1px 7px; border-radius:999px; background:var(--dsw-alias-bg-layer-2); color:var(--dsw-alias-label-secondary); }
.aiu-eval-chip[data-better="true"] { color:var(--aiu-green); }
.aiu-eval-chip[data-better="false"] { color:var(--aiu-orange); }
.aiu-eval-basis { margin-top:9px; font-size:10px; color:var(--dsw-alias-label-secondary); }
.aiu-coach { display:flex; flex-direction:column; gap:8px; }
.aiu-coach-item { position:relative; padding:9px 10px 9px 12px; border-radius:10px; background:var(--dsw-alias-bg-layer-1); border:0.5px solid var(--dsw-alias-border-l1); animation:aiu-rise .5s cubic-bezier(.2,.7,.2,1) both; }
.aiu-coach-item::before { content:''; position:absolute; left:0; top:9px; bottom:9px; width:2px; border-radius:2px; }
.aiu-coach-item[data-level="warn"]::before { background:var(--aiu-orange); }
.aiu-coach-item[data-level="info"]::before { background:var(--aiu-blue); }
.aiu-coach-item[data-level="good"]::before { background:var(--aiu-green); }
.aiu-coach-title { font-size:12.5px; font-weight:600; }
.aiu-coach-detail { margin-top:3px; font-size:11.5px; color:var(--dsw-alias-label-secondary); }
`

    function UsageIcon(props) {
      const size = props?.size ?? 16
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', {
          d: 'M2.5 13.5V9M6 13.5V5.5M9.5 13.5V7.5M13 13.5V3',
          stroke: 'currentColor',
          strokeWidth: 1.6,
          strokeLinecap: 'round',
        }),
      )
    }

    function BrandMark(props) {
      return h(
        'span',
        { className: 'aiu-brand' },
        h('span', { className: 'aiu-brand-icon' }, h(UsageIcon, { size: 15 })),
        h('span', { className: 'aiu-title' }, props.t('tab.title')),
      )
    }

    function fmtTokens(value) {
      if (!Number.isFinite(value) || value <= 0) return '0'
      if (value >= 1e9) return (value / 1e9).toFixed(2) + 'B'
      if (value >= 1e6) return (value / 1e6).toFixed(2) + 'M'
      if (value >= 1e3) return (value / 1e3).toFixed(1) + 'k'
      return String(Math.round(value))
    }

    function fmtMoney(value, symbol) {
      const n = Number(value)
      if (!Number.isFinite(n)) return (symbol || '¥') + '—'
      if (n > 0 && n < 0.01) return (symbol || '¥') + n.toFixed(4)
      return (symbol || '¥') + n.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    }

    function fmtMoneySmall(value, symbol) {
      const n = Number(value)
      if (!Number.isFinite(n)) return (symbol || '¥') + '—'
      return (symbol || '¥') + n.toFixed(4)
    }

    function fmtPercent(value) {
      const n = Number(value)
      return Number.isFinite(n) ? (n * 100).toFixed(1) + '%' : '0%'
    }

    function fmtDayClock(ms, timeZone) {
      if (typeof ms !== 'number') return ''
      try {
        return new Intl.DateTimeFormat('zh-CN', { timeZone, month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(ms))
      } catch {
        return ''
      }
    }

    function fmtClock(ms, timeZone) {
      if (typeof ms !== 'number') return ''
      try {
        return new Intl.DateTimeFormat('zh-CN', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(ms))
      } catch {
        return ''
      }
    }

    function reportUrl(period, range) {
      const params = new URLSearchParams({ period: range ? 'custom' : period, group_by: 'project', top: '12' })
      if (range && range.from && range.to) {
        params.set('from', range.from)
        params.set('to', range.to)
      }
      try {
        const url = new URL(`/ai-usage/report?${params.toString()}`, document.baseURI)
        return url.pathname + url.search
      } catch {
        return `/ai-usage/report?${params.toString()}`
      }
    }

    function useReport(period, range) {
      const [state, setState] = React.useState({ loading: true, data: null, error: null })
      const [tick, setTick] = React.useState(0)
      const rangeKey = range ? `${range.from}..${range.to}` : ''
      React.useEffect(() => {
        const controller = new AbortController()
        setState((current) => ({ loading: true, data: current.data, error: null }))
        fetch(reportUrl(period, range), { signal: controller.signal, cache: 'no-store' })
          .then(async (response) => {
            if (!response.ok) {
              const body = await response.json().catch(() => ({}))
              throw new Error(body.error || `HTTP ${response.status}`)
            }
            return response.json()
          })
          .then((data) => setState({ loading: false, data, error: null }))
          .catch((error) => {
            if (error.name === 'AbortError') return
            setState((current) => ({ loading: false, data: current.data, error: String(error.message || error) }))
          })
        return () => controller.abort()
      }, [period, rangeKey, tick])
      return { ...state, refresh: () => setTick((n) => n + 1) }
    }

    function useNow(active) {
      const [now, setNow] = React.useState(() => Date.now())
      React.useEffect(() => {
        if (!active) return undefined
        const timer = setInterval(() => setNow(Date.now()), 30_000)
        return () => clearInterval(timer)
      }, [active])
      return now
    }

    function formatRemain(ms, t) {
      if (!Number.isFinite(ms) || ms <= 0) return ''
      const minutes = Math.round(ms / 60_000)
      if (minutes < 60) return `${minutes} ${t('banner.min')}`
      const hours = Math.floor(minutes / 60)
      const rest = minutes % 60
      return rest > 0 ? `${hours} ${t('banner.hour')} ${rest} ${t('banner.min')}` : `${hours} ${t('banner.hour')}`
    }

    function rangeForDay(ms, timeZone) {
      try {
        return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms))
      } catch {
        return ''
      }
    }

    function useCountUp(value, duration) {
      const target = Number.isFinite(value) ? value : 0
      const [display, setDisplay] = React.useState(0)
      const currentRef = React.useRef(0)
      React.useEffect(() => {
        const from = currentRef.current
        if (from === target) return undefined
        const started = performance.now()
        let frame = 0
        const step = (now) => {
          const progress = Math.min(1, (now - started) / (duration || 650))
          const eased = 1 - Math.pow(1 - progress, 3)
          const next = from + (target - from) * eased
          currentRef.current = next
          setDisplay(next)
          if (progress < 1) frame = requestAnimationFrame(step)
        }
        frame = requestAnimationFrame(step)
        return () => cancelAnimationFrame(frame)
      }, [target, duration])
      return display
    }

    function Donut(props) {
      const value = Math.max(0, Math.min(1, Number(props.value) || 0))
      const radius = 25
      const circumference = 2 * Math.PI * radius
      return h(
        'div',
        { className: 'aiu-donut' },
        h(
          'svg',
          { width: 68, height: 68, viewBox: '0 0 68 68', 'aria-hidden': true },
          h('circle', { cx: 34, cy: 34, r: radius, fill: 'none', style: { stroke: 'var(--dsw-alias-bg-layer-2)' }, strokeWidth: 7 }),
          h('circle', {
            cx: 34,
            cy: 34,
            r: radius,
            fill: 'none',
            style: { stroke: 'var(--aiu-green)' },
            strokeWidth: 7,
            strokeLinecap: 'round',
            strokeDasharray: `${value * circumference} ${circumference}`,
            transform: 'rotate(-90 34 34)',
          }),
        ),
        h(
          'div',
          { className: 'aiu-donut-center' },
          h('b', null, (value * 100).toFixed(1) + '%'),
          h('span', null, props.t('cacheHit')),
        ),
      )
    }

    function Sparkline(props) {
      const { series, symbol, t } = props
      if (!Array.isArray(series) || series.length === 0) return null
      const W = 300
      const H = 76
      const PAD = 7
      const costs = series.map((d) => Number(d.cost) || 0)
      const max = Math.max(...costs, 1e-9)
      const n = series.length
      const xAt = (i) => (n === 1 ? W / 2 : (i / (n - 1)) * W)
      const yAt = (cost) => H - PAD - (cost / max) * (H - PAD * 2)
      const points = series.map((d, i) => [xAt(i), yAt(Number(d.cost) || 0)])
      if (n === 1) {
        points.unshift([0, points[0][1]])
        points.push([W, points[0][1]])
      }
      const line = points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')
      const area = `${line} L${W} ${H} L0 ${H} Z`
      const step = n > 1 ? W / (n - 1) : W
      return h(
        'div',
        null,
        h(
          'svg',
          { className: 'aiu-spark', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', role: 'img' },
          h(
            'defs',
            null,
            h(
              'linearGradient',
              { id: 'aiu-area', x1: '0', y1: '0', x2: '0', y2: '1' },
              h('stop', { offset: '0%', style: { stopColor: 'var(--aiu-blue)', stopOpacity: 0.3 } }),
              h('stop', { offset: '100%', style: { stopColor: 'var(--aiu-blue)', stopOpacity: 0 } }),
            ),
            h(
              'linearGradient',
              { id: 'aiu-line', x1: '0', y1: '0', x2: '1', y2: '0' },
              h('stop', { offset: '0%', style: { stopColor: 'var(--aiu-blue)' } }),
              h('stop', { offset: '100%', style: { stopColor: 'var(--aiu-green)' } }),
            ),
          ),
          h('path', { d: area, fill: 'url(#aiu-area)', stroke: 'none' }),
          h('path', {
            d: line,
            fill: 'none',
            stroke: 'url(#aiu-line)',
            strokeWidth: 1.6,
            vectorEffect: 'non-scaling-stroke',
            strokeLinejoin: 'round',
            strokeLinecap: 'round',
          }),
          series.map((d, i) =>
            h(
              'rect',
              {
                key: 'hit:' + (d.full || d.day || i),
                x: Math.max(0, xAt(i) - step / 2),
                y: 0,
                width: Math.max(2, step),
                height: H,
                fill: 'transparent',
              },
              h('title', null, `${d.full || d.day} · ${symbol}${Number(d.cost).toFixed(2)} · ${d.calls} ${t('calls')}`),
            ),
          ),
        ),
        h(
          'div',
          { className: 'aiu-axis' },
          h('span', null, series[0].label || String(series[0].day).slice(5)),
          h('span', null, series[series.length - 1].label || String(series[series.length - 1].day).slice(5)),
        ),
      )
    }

    function EvalCard(props) {
      const { evaluation, t, symbol } = props
      const scored = evaluation.metrics.filter((item) => item.scored)
      const reference = evaluation.metrics.filter((item) => !item.scored)
      const tone = (score) => (score >= 19 ? 'good' : score >= 11 ? 'mid' : 'low')
      return h(
        'div',
        { className: 'aiu-card aiu-eval' },
        h(
          'div',
          { className: 'aiu-eval-head' },
          h('span', { className: 'aiu-eval-badge', 'data-grade': evaluation.grade }, t('grade.' + evaluation.grade)),
          h('span', { className: 'aiu-eval-score' }, t('eval.title') + ' ', h('b', null, String(evaluation.score)), '/100'),
        ),
        h('div', { className: 'aiu-eval-verdict' }, evaluation.verdict),
        h(
          'div',
          { className: 'aiu-eval-cost' },
          t('eval.cost') + ' ',
          h('b', null, fmtMoneySmall(evaluation.costPerKOut, symbol)),
          '（' + t('eval.gen') + ' ' + fmtMoneySmall(evaluation.genCostPerKOut, symbol) + ' + ' + t('eval.read') + ' ' + fmtMoneySmall(evaluation.readCostPerKOut, symbol) + '）',
        ),
        h(
          'div',
          { className: 'aiu-eval-grid' },
          scored.map((item) =>
            h(
              'div',
              { key: item.key, className: 'aiu-eval-metric' },
              h('div', { className: 'aiu-eval-metric-top' }, h('span', null, item.label), h('b', null, item.value)),
              h(
                'div',
                { className: 'aiu-eval-bar', 'data-tone': tone(item.score) },
                h('i', { style: { width: Math.max(4, (item.score / item.max) * 100) + '%' } }),
              ),
            ),
          ),
        ),
        reference.length > 0
          ? h('div', { className: 'aiu-eval-ref' }, t('eval.ref') + ' ' + reference.map((item) => item.label + ' ' + item.value).join(' · '))
          : null,
        evaluation.compare.length > 0
          ? h(
              'div',
              { className: 'aiu-eval-compare' },
              evaluation.compare.map((row, index) => {
                const dir = Math.abs(row.change) < 0.001 ? '=' : row.change > 0 ? '↑' : '↓'
                return h(
                  'span',
                  { key: 'cmp:' + index, className: 'aiu-eval-chip', 'data-better': String(row.better) },
                  row.label + ' ' + dir + ' ' + Math.abs(row.change * 100).toFixed(1) + '%',
                )
              }),
            )
          : null,
        h('div', { className: 'aiu-eval-basis' }, t('eval.basis')),
      )
    }

    function UsagePanel(props) {
      const t = props.t
      const [period, setPeriod] = React.useState('30d')
      const [range, setRange] = React.useState(null)
      const [customOpen, setCustomOpen] = React.useState(false)
      const [draftFrom, setDraftFrom] = React.useState('')
      const [draftTo, setDraftTo] = React.useState('')
      const { data, loading, error, refresh } = useReport(period, range)
      const now = useNow(Boolean(data && data.current))
      const lastAutoRefresh = React.useRef(0)

      // 峰谷切换那一刻自动刷一次，让顶部提示从“空闲”翻到“高峰”。
      React.useEffect(() => {
        const at = data && data.current ? data.current.nextAt : null
        if (!at || now < at) return
        if (Date.now() - lastAutoRefresh.current < 120_000) return
        lastAutoRefresh.current = Date.now()
        refresh()
      }, [now, data])

      const pickChip = (value) => {
        setPeriod(value)
        setRange(null)
        setCustomOpen(false)
      }
      const pickMonth = (value) => {
        if (!value) return
        setPeriod('month:' + value)
        setRange(null)
        setCustomOpen(false)
      }
      const toggleCustom = () => {
        if (!customOpen && data && data.coverage) {
          if (!draftFrom) setDraftFrom(rangeForDay(data.coverage.from, data.timeZone))
          if (!draftTo) setDraftTo(rangeForDay(data.coverage.to, data.timeZone))
        }
        setCustomOpen((open) => !open)
      }
      const applyCustom = () => {
        if (!draftFrom || !draftTo) return
        setRange({ from: draftFrom, to: draftTo })
        setPeriod('custom')
      }

      const body = []
      if (!data && loading) {
        body.push(
          h('div', { key: 'loading', className: 'aiu-card', style: { color: 'var(--dsw-alias-label-secondary)' } }, t('loading')),
        )
      }
      if (error) {
        body.push(
          h(
            'div',
            { key: 'error', className: 'aiu-card aiu-error' },
            h('span', null, t('error') + '：' + error),
            h('button', { type: 'button', className: 'aiu-chip', onClick: refresh }, t('retry')),
          ),
        )
      }

      if (data) {
        const totals = data.totals
        if (totals.calls === 0) {
          body.push(h('div', { key: 'empty', className: 'aiu-card', style: { color: 'var(--dsw-alias-label-secondary)' } }, t('empty')))
        } else {
          body.push(h(HeroCard, { key: 'hero', data, t, loading }))
          if (data.evaluation) {
            body.push(h(EvalCard, { key: 'eval', evaluation: data.evaluation, t, symbol: data.symbol }))
          }
          if (data.coaching && data.coaching.length > 0) {
            body.push(
              h('div', { key: 'coach-sec', className: 'aiu-section' }, h('span', null, t('coach.title')), h('span', null, String(data.coaching.length))),
            )
            body.push(
              h(
                'div',
                { key: 'coach', className: 'aiu-coach' },
                data.coaching.map((item, index) =>
                  h(
                    'div',
                    {
                      key: 'coach:' + index,
                      className: 'aiu-coach-item',
                      'data-level': item.level,
                      style: { animationDelay: 40 * index + 'ms' },
                    },
                    h('div', { className: 'aiu-coach-title' }, item.title),
                    h('div', { className: 'aiu-coach-detail' }, item.detail),
                  ),
                ),
              ),
            )
          }
          const peakShare = totals.cost > 0 ? totals.peakCost / totals.cost : 0
          body.push(
            h(
              'div',
              { key: 'split', className: 'aiu-card', style: { padding: '10px 13px' } },
              h(
                'div',
                { className: 'aiu-splitbar' },
                h('i', { className: 'peak', style: { width: Math.max(0, Math.min(100, peakShare * 100)) + '%' } }),
                h('i', { className: 'off', style: { width: Math.max(0, Math.min(100, (1 - peakShare) * 100)) + '%' } }),
              ),
              h(
                'div',
                { className: 'aiu-legend' },
                h('span', null, t('peak') + ' ', h('b', null, fmtMoney(totals.peakCost, data.symbol)), ' ' + fmtPercent(peakShare)),
                h('span', null, t('offPeak') + ' ', h('b', null, fmtMoney(totals.offPeakCost, data.symbol)), ' ' + fmtPercent(1 - peakShare)),
              ),
            ),
          )
          body.push(h(ChartCard, { key: 'chart', data, t }))
          for (const source of data.sources || []) {
            body.push(h(SourceCard, { key: 'src:' + source.id, source, data, t }))
          }
          body.push(h(UnregCard, { key: 'unreg', data, t }))
          body.push(
            h('div', { key: 'section', className: 'aiu-section' }, h('span', null, t('byProject')), h('span', null, String(data.rows.length))),
          )
          const maxShare = data.rows.reduce((max, row) => Math.max(max, row.share), 0) || 1
          data.rows.forEach((row, index) => {
            body.push(h(ProjectRow, { key: 'row:' + index, row, index, maxShare, data, t }))
          })
          body.push(h(Foot, { key: 'foot', data, t }))
        }
      }

      const months = data && data.coverage ? data.coverage.months : []
      const monthValue = period.startsWith('month:') ? period.slice(6) : ''

      return h(
        'div',
        { className: 'aiu-root' },
        h('style', null, CSS),
        data ? h(Banner, { key: 'banner', data, t, now }) : null,
        h(
          'div',
          { className: 'aiu-head' },
          h(BrandMark, { t }),
          h(
            'button',
            {
              type: 'button',
              className: 'aiu-icon-btn',
              'data-loading': String(loading),
              title: t('refresh'),
              'aria-label': t('refresh'),
              onClick: refresh,
            },
            h('span', null, '↻'),
          ),
        ),
        h(
          'div',
          { className: 'aiu-chips' },
          PERIODS.map((value) =>
            h(
              'button',
              {
                key: value,
                type: 'button',
                className: 'aiu-chip',
                'data-active': String(!range && period === value),
                onClick: () => pickChip(value),
              },
              t('period.' + value),
            ),
          ),
        ),
        h(
          'div',
          { className: 'aiu-range' },
          h(
            'select',
            {
              className: 'aiu-select',
              'data-active': String(Boolean(monthValue)),
              value: monthValue,
              'aria-label': t('range.month'),
              onChange: (event) => pickMonth(event.target.value),
            },
            h('option', { value: '' }, t('range.month')),
            months.map((month) => h('option', { key: month, value: month }, month.replace('-', ' 年 ') + ' 月')),
          ),
          h(
            'button',
            { type: 'button', className: 'aiu-chip', 'data-active': String(Boolean(range)), onClick: toggleCustom },
            t('range.custom'),
          ),
        ),
        customOpen
          ? h(
              'div',
              { className: 'aiu-custom', key: 'custom' },
              h('input', { type: 'date', value: draftFrom, max: draftTo || undefined, onChange: (e) => setDraftFrom(e.target.value), 'aria-label': t('range.from') }),
              h('span', { style: { color: 'var(--dsw-alias-label-secondary)', fontSize: '11px' } }, t('range.to')),
              h('input', { type: 'date', value: draftTo, min: draftFrom || undefined, onChange: (e) => setDraftTo(e.target.value), 'aria-label': t('range.to') }),
              h(
                'button',
                { type: 'button', className: 'aiu-chip', 'data-active': 'true', disabled: !draftFrom || !draftTo, onClick: applyCustom, style: { opacity: !draftFrom || !draftTo ? 0.5 : 1 } },
                t('range.apply'),
              ),
            )
          : null,
        body,
      )
    }

    function Banner(props) {
      const { data, t, now } = props
      const current = data.current
      if (!current) return null
      const peak = Boolean(current.peak)
      const remainMs = current.nextAt ? current.nextAt - now : 0
      const remain = formatRemain(remainMs, t)
      return h(
        'div',
        { className: 'aiu-banner', 'data-peak': String(peak) },
        h('i', { className: 'aiu-banner-dot' }),
        h(
          'div',
          { className: 'aiu-banner-main' },
          h('div', { className: 'aiu-banner-title' }, t(peak ? 'banner.peak' : 'banner.free')),
          h(
            'div',
            { className: 'aiu-banner-sub' },
            current.nextAt ? fmtClock(current.nextAt, data.timeZone) + ' ' + t(peak ? 'banner.nextFree' : 'banner.nextPeak') : '',
            remain ? ' · ' + t('banner.remain') + ' ' + remain : '',
          ),
        ),
      )
    }

    function HeroCard(props) {
      const { data, t, loading } = props
      const totals = data.totals
      const animated = useCountUp(totals.cost)
      const previous = data.previous
      let delta = null
      if (previous && previous.cost > 0) {
        const change = (totals.cost - previous.cost) / previous.cost
        const dir = change >= 0 ? 'up' : 'down'
        delta = h(
          'span',
          { className: 'aiu-delta', 'data-dir': dir },
          (change >= 0 ? '↑ ' : '↓ ') + Math.abs(change * 100).toFixed(1) + '% ' + t('delta.vs'),
        )
      }
      return h(
        'div',
        { className: 'aiu-card aiu-hero', style: { opacity: loading && !data ? 0.6 : 1 } },
        h(
          'div',
          { className: 'aiu-hero-top' },
          h(
            'div',
            { className: 'aiu-hero-main' },
            h('div', { className: 'aiu-kicker' }, t('label.cost')),
            h('div', { className: 'aiu-cost' }, fmtMoney(animated, data.symbol)),
            delta,
          ),
          h(Donut, { value: totals.cacheHitRate, t }),
        ),
        h(
          'div',
          { className: 'aiu-stats' },
          h(Stat, { label: t('stat.calls'), value: totals.calls.toLocaleString('zh-CN') }),
          h(Stat, { label: t('stat.tokens'), value: fmtTokens(totals.totalTokens) }),
          h(Stat, { label: t('stat.perCall'), value: fmtMoney(totals.avgCostPerCall, data.symbol) }),
        ),
      )
    }

    function Stat(props) {
      return h('div', { className: 'aiu-stat' }, h('div', { className: 'aiu-stat-v' }, props.value), h('div', { className: 'aiu-stat-l' }, props.label))
    }

    function ChartCard(props) {
      const { data, t } = props
      const series = data.series || []
      const peak = series.reduce((best, day) => (day.cost > (best?.cost ?? -1) ? day : best), null)
      return h(
        'div',
        { className: 'aiu-card', style: { padding: '11px 13px 10px' } },
        h(
          'div',
          { className: 'aiu-chart-head' },
          h('span', { className: 'aiu-chart-title' }, t(data.seriesUnit === 'hour' ? 'chart.hourly' : 'chart.title')),
          peak ? h('span', { className: 'aiu-chart-peak' }, t('chart.peak') + ' ' + fmtMoney(peak.cost, data.symbol) + ' · ' + String(peak.label || peak.day)) : null,
        ),
        h(Sparkline, { series, symbol: data.symbol, t }),
      )
    }

    /**
     * 来源一块：任何自己开会话的插件（按它登记的用度来源.json）。
     * 数据由 Host 端按 `用度来源.json` 登记汇总，这里只按 rows 渲染，不再认识具体插件。
     * 本区间没有消耗时也显示——静默消失与「统计坏了」分不清，是以前踩过的坑。
     */
    function SourceCard(props) {
      const { source, data, t } = props
      const rows = source.rows || []
      const zero = !source.totals || source.totals.calls === 0
      if (zero) {
        return h(
          'div',
          { className: 'aiu-card', style: { padding: '9px 13px 8px' } },
          h(
            'div',
            { className: 'aiu-section' },
            h('span', null, source.title),
            h('span', null, fmtMoney(0, data.symbol)),
          ),
          h(
            'div',
            { className: 'aiu-src-zero' },
            t('src.zero') +
              (source.lastMs ? ' · ' + t('src.last') + ' ' + fmtDayClock(source.lastMs, data.timeZone) + (source.lastLabel ? ' · ' + source.lastLabel : '') : ''),
          ),
        )
      }
      const maxShare = rows.reduce((max, row) => Math.max(max, row.share), 0) || 1
      return h(
        'div',
        { className: 'aiu-card', style: { padding: '11px 13px 10px' } },
        h(
          'div',
          { className: 'aiu-section' },
          h('span', null, source.title),
          h('span', null, fmtMoney(source.totals.cost, data.symbol)),
        ),
        h(
          'div',
          { className: 'aiu-src-total' },
          source.totals.calls.toLocaleString('zh-CN') + ' ' + t('calls') + ' · ' + fmtTokens(source.totals.tokens) + ' ' + t('tokens') + ' · ' + t('src.share') + ' ' + fmtPercent(source.share),
        ),
        rows.slice(0, 8).map((row, index) =>
          h(
            'div',
            { key: 'src:' + source.id + ':' + index, className: 'aiu-row', 'data-top': String(index < 3), style: { animationDelay: Math.min(index, 8) * 30 + 'ms' } },
            h('div', { className: 'aiu-rank' }, String(index + 1).padStart(2, '0')),
            h('div', { className: 'aiu-row-label', title: row.detail ? row.label + ' · ' + row.detail : row.label }, row.detail ? row.label + ' · ' + row.detail : row.label),
            h('div', { className: 'aiu-row-cost' }, fmtMoney(row.cost, data.symbol)),
            h('div', { className: 'aiu-row-meta' }, row.calls.toLocaleString('zh-CN') + ' ' + t('calls') + ' · ' + fmtTokens(row.tokens) + ' ' + t('tokens') + ' · ' + fmtPercent(row.share)),
            h('div', { className: 'aiu-row-bar' }, h('i', { style: { width: Math.max(3, (row.share / maxShare) * 100) + '%' } })),
          ),
        ),
      )
    }

    /** 未登记：裸 uuid 会话没有被任何来源认领。看见它，才知道有新插件在烧钱。 */
    function UnregCard(props) {
      const { data, t } = props
      const unreg = data.unattributed
      if (!unreg || !unreg.totals || unreg.totals.calls === 0) return null
      const rows = unreg.rows || []
      const maxShare = rows.reduce((max, row) => Math.max(max, row.cost), 0) || 1
      return h(
        'div',
        { className: 'aiu-card', style: { padding: '11px 13px 10px' } },
        h(
          'div',
          { className: 'aiu-section' },
          h('span', null, t('unreg.title')),
          h('span', null, fmtMoney(unreg.totals.cost, data.symbol)),
        ),
        h(
          'div',
          { className: 'aiu-src-total' },
          unreg.totals.calls.toLocaleString('zh-CN') + ' ' + t('calls') + ' · ' + rows.length + ' ' + t('sessions') + ' · ' + t('src.share') + ' ' + fmtPercent(unreg.share),
        ),
        rows.slice(0, 5).map((row, index) =>
          h(
            'div',
            { key: 'unreg:' + index, className: 'aiu-row', 'data-top': 'false', style: { animationDelay: Math.min(index, 6) * 30 + 'ms' } },
            h('div', { className: 'aiu-rank' }, String(index + 1).padStart(2, '0')),
            h('div', { className: 'aiu-row-label', title: row.label }, row.label),
            h('div', { className: 'aiu-row-cost' }, fmtMoney(row.cost, data.symbol)),
            h('div', { className: 'aiu-row-meta' }, row.calls.toLocaleString('zh-CN') + ' ' + t('calls') + ' · ' + t('src.last') + ' ' + fmtDayClock(row.lastMs, data.timeZone)),
            h('div', { className: 'aiu-row-bar' }, h('i', { style: { width: Math.max(3, (row.cost / maxShare) * 100) + '%' } })),
          ),
        ),
        h('div', { className: 'aiu-unreg-hint' }, t('unreg.hint')),
      )
    }

    function ProjectRow(props) {
      const { row, index, maxShare, data, t } = props
      return h(
        'div',
        { className: 'aiu-row', 'data-top': String(index < 3), style: { animationDelay: Math.min(index, 8) * 30 + 'ms' } },
        h('div', { className: 'aiu-rank' }, String(index + 1).padStart(2, '0')),
        h('div', { className: 'aiu-row-label', title: row.label }, row.label),
        h('div', { className: 'aiu-row-cost' }, fmtMoney(row.cost, data.symbol)),
        h('div', { className: 'aiu-row-meta' }, row.calls.toLocaleString('zh-CN') + ' ' + t('calls') + ' · ' + fmtTokens(row.cacheRead) + ' ' + t('tokens') + ' · ' + fmtPercent(row.share)),
        h('div', { className: 'aiu-row-bar' }, h('i', { style: { width: Math.max(3, (row.share / maxShare) * 100) + '%' } })),
      )
    }

    function Foot(props) {
      const { data, t } = props
      return h(
        'div',
        { className: 'aiu-foot' },
        h('span', null, String(data.label) + ' · ' + t('updated') + ' ' + fmtClock(data.generatedAt, data.timeZone)),
        h('span', null, t('note')),
      )
    }

    function apply(ctx) {
      const t = ctx.locale.bind(NS)
      ctx.effect(() => ctx.locale.register(NS, { zh, en }))

      // 一、右侧栏的标签类型：body 由 ID 派发，guide 里一条入口便于从「+」打开。
      try {
        ctx.effect(() =>
          ctx.sidebarRightTabs.register({
            id: ID,
            kind: KIND,
            priority: 'extension',
            title: () => t('tab.title'),
            guide: [
              {
                id: 'usage',
                order: 40,
                title: () => t('guide.title'),
                description: () => t('guide.description'),
                icon: GuideIcon,
              },
            ],
          }),
        )
        ctx.effect(() =>
          ctx.slots.inject('sidebar.right.pane.tab', () =>
            ctx.slots.register({ name: 'sidebar.right.pane.tab', key: ID, locale: NS }, UsagePanel),
          ),
        )
      } catch (error) {
        console.warn('[ai-usage] 注册右侧栏标签失败', error)
      }

      // 二、会话标题右侧的一个按钮：点一下就在右侧栏打开。
      function HeaderButton() {
        const label = t('header.label')
        return h(
          'button',
          {
            type: 'button',
            className: 'aiu-header-btn',
            title: label,
            'aria-label': label,
            onClick: () => {
              try {
                ctx.sidebarRight.openTab(KIND)
              } catch (error) {
                console.warn('[ai-usage] 打开用量面板失败', error)
              }
            },
          },
          h('style', null, CSS),
          h(UsageIcon, { size: 16 }),
        )
      }
      try {
        ctx.effect(() =>
          ctx.slots.inject('conversation.session.header.utilities', () =>
            ctx.slots.register(
              { name: 'conversation.session.header.utilities', id: 'ai-usage', order: 20, locale: NS },
              HeaderButton,
            ),
          ),
        )
      } catch (error) {
        console.warn('[ai-usage] 注册标题栏按钮失败', error)
      }
    }

    function GuideIcon(props) {
      return h(UsageIcon, { size: props?.size ?? 20 })
    }

    return {
      inject: ['slots', 'locale', 'sidebarRightTabs', 'sidebarRight'],
      apply,
    }
  },
})
