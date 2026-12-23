'use strict'
// Shared by the editor and exported books. All story text goes through textContent.
function paintPage(host, page, style, colors, mode, splitLines) {
  const image = host.querySelector('.leafImage'),
    frame = host.querySelector('.leafFrame'),
    copy = host.querySelector('.leafWords')
  const width = Math.max(1, host.clientWidth),
    height = Math.max(1, host.clientHeight),
    ratio = page.w / page.h
  if (image.getAttribute('src') !== page.src) image.src = page.src
  image.alt = ''
  const box = (h) => {
    const w = Math.max(1, Math.min(width, h * ratio))
    frame.style.width = w + 'px'
    frame.style.height = w / ratio + 'px'
    return [w, w / ratio]
  }
  const [w, h] = box(height)
  host.classList.remove('leafBelow')
  copy.hidden = mode === 'original' || !page.text.trim()
  if (copy.hidden) {
    copy.replaceChildren()
    return false
  }
  copy.style.fontFamily =
    style.font === 'serif'
      ? '"Georgia","Songti SC","STSong","SimSun",serif'
      : '"Segoe UI","Microsoft YaHei",sans-serif'
  copy.style.textAlign = style.align
  copy.dataset.place = style.place
  const size = (Math.min(h, w) * style.size) / 100
  copy.style.fontSize = Math.max(15, size) + 'px'
  copy.replaceChildren()
  const rows = splitLines(page.text, page.continuation)
  // Preserve blank lines inside a paragraph. A final separator has no visual row.
  if (rows.length > 1 && rows.at(-1).line === '') rows.pop()
  const fragment = document.createDocumentFragment()
  for (const { key, line } of rows) {
    const span = document.createElement('div')
    span.textContent = line || '\u00a0'
    const c = colors[key] || colors.base || '#fff8e9'
    const n = parseInt(c.slice(1), 16),
      light = (n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114 > 146000
    span.style.color = c
    span.style.setProperty('--outline', light ? '#161d25' : '#fff9ec')
    fragment.append(span)
  }
  copy.append(fragment)
  const long = copy.scrollHeight > h * 0.43 || copy.scrollWidth > copy.clientWidth + 1
  const below = mode === 'below' || style.place === 'below' || long || w < 235
  if (below) {
    host.classList.add('leafBelow')
    host.append(copy)
    copy.style.fontSize = Math.min(24, Math.max(17, size)) + 'px'
    const reserved = Math.min(height * 0.45, Math.max(64, copy.scrollHeight + 25))
    box(Math.max(height * 0.45, height - reserved))
  }
  return long && mode !== 'below' && style.place !== 'below'
}
const paperCSS = `
.leafStage{position:relative;width:100%;height:100%;display:flex;flex-direction:column;justify-content:center;align-items:center;min-width:0;min-height:0;overflow:hidden}
.leafFrame{position:relative;flex:none;max-width:100%}
.leafImage{display:block;width:100%;height:100%;object-fit:contain;user-select:none;-webkit-user-drag:none}
.leafWords{position:absolute;left:5%;right:5%;bottom:6%;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.48;font-weight:650;pointer-events:none;letter-spacing:.012em}
.leafWords[data-place=top]{bottom:auto;top:6%}
.leafWords[data-place=middle]{bottom:50%;transform:translateY(50%)}
.leafWords>div{paint-order:stroke fill;-webkit-text-stroke:.102em var(--outline);text-shadow:0 2px 4px #14131970}
.leafBelow{justify-content:start;overflow:auto;align-items:center;gap:12px;padding-bottom:4px}
.leafBelow .leafWords{position:static;transform:none;pointer-events:auto;font-weight:500;line-height:1.55;width:min(96%,850px);flex:none}
.leafBelow .leafWords>div{-webkit-text-stroke:0;text-shadow:none;color:inherit!important}
.leafBelow .leafFrame{position:static}
`
function stageHTML() {
  return '<div class="leafStage"><div class="leafFrame"><img class="leafImage" alt=""></div><div class="leafWords" hidden></div></div>'
}
// Absolute text is positioned relative to the fitted image, including portraits.
function showPage(host, page, style, colors, mode, splitLines) {
  const frame = host.querySelector('.leafFrame'),
    words = host.querySelector('.leafWords')
  frame.append(words)
  const tooLong = paintPage(host, page, style, colors, mode, splitLines)
  return tooLong
}
function startBook(book, zh, at = 0) {
  const $ = (q) => document.querySelector(q),
    t = (en, cn) => (zh ? cn : en)
  const stage = $('.leafStage'),
    count = book.pages.length
  const page = $('#page'),
    org = $('#original'),
    below = $('#below'),
    full = $('#full')
  const title = book.title || t('Untitled', '未命名')
  let mode = 'normal',
    start = null,
    resize
  document.title = title
  $('#bookTitle').textContent = title
  org.textContent = t('Original', '原图')
  below.textContent = t('Text below', '图下阅读')
  full.textContent = t('Full screen', '全屏')
  full.hidden = !document.fullscreenEnabled
  $('#prev').title = t('Previous page', '上一页')
  $('#next').title = t('Next page', '下一页')
  page.max = count
  $('#total').textContent = '/ ' + count
  page.setAttribute('aria-label', t('Page number', '页码'))
  function render(reset = true) {
    at = Math.max(0, Math.min(count - 1, at))
    page.value = at + 1
    $('#prev').disabled = !at
    $('#next').disabled = at >= count - 1
    org.setAttribute('aria-pressed', mode === 'original')
    below.setAttribute('aria-pressed', mode === 'below')
    $('#readProgress').style.width = ((at + 1) / count) * 100 + '%'
    showPage(stage, book.pages[at], book.style, book.colors, mode, lines)
    stage.querySelector('img').alt = t('Illustration ', '插图 ') + (at + 1)
    if (reset) stage.scrollTop = 0
    $('#counter').textContent = at + 1 + ' / ' + count
  }
  function go(d) {
    at += d
    render()
  }
  $('#prev').onclick = () => go(-1)
  $('#next').onclick = () => go(1)
  page.onchange = () => {
    at = (parseInt(page.value, 10) || 1) - 1
    render()
  }
  org.onclick = () => {
    mode = mode === 'original' ? 'normal' : 'original'
    render()
  }
  below.onclick = () => {
    mode = mode === 'below' ? 'normal' : 'below'
    render()
  }
  full.onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      full.hidden = true
    }
  }
  document.onfullscreenchange = () => {
    full.textContent = document.fullscreenElement
      ? t('Exit full screen', '退出全屏')
      : t('Full screen', '全屏')
  }
  document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') {
      if (e.key === 'Enter') page.blur()
      return
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (e.key === 'ArrowLeft') go(-1)
    else if (e.key === 'ArrowRight') go(1)
    else if (e.key === 'Home') {
      at = 0
      render()
    } else if (e.key === 'End') {
      at = count - 1
      render()
    } else if (e.key.toLowerCase() === 'o') org.click()
    else if (e.key.toLowerCase() === 't') below.click()
    else return
    e.preventDefault()
  })
  stage.addEventListener('pointerdown', (e) => {
    if (e.isPrimary) start = [e.clientX, e.clientY]
  })
  stage.addEventListener('pointercancel', () => (start = null))
  stage.addEventListener('pointerup', (e) => {
    if (!e.isPrimary || !start) return
    const dx = e.clientX - start[0],
      dy = e.clientY - start[1]
    start = null
    if (Math.abs(dx) > 50 && Math.abs(dx) > 1.6 * Math.abs(dy)) go(dx < 0 ? 1 : -1)
    else if (Math.abs(dx) + Math.abs(dy) < 8 && e.target.tagName === 'IMG')
      go(e.clientX < innerWidth * 0.4 ? -1 : 1)
  })
  window.onresize = () => {
    cancelAnimationFrame(resize)
    resize = requestAnimationFrame(() => render(false))
  }
  render()
}
function readerHTML(book, zh = false, at = 0) {
  const core = typeof module !== 'undefined' ? require('./core.js') : Leaf
  const lineSource = core.lines
  const data = JSON.stringify({
    title: book.title,
    style: book.style,
    colors: core.displayedColors(book),
    pages: book.pages.map(({ src, w, h, text, continuation }) => ({ src, w, h, text, continuation })),
  }).replace(/[<>&\u2028\u2029]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'))
  return `<!doctype html><html lang="${zh ? 'zh-CN' : 'en'}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'none'; base-uri 'none'; form-action 'none'">
<title>PanelLeaf</title><style>
*{box-sizing:border-box}body{margin:0;background:#10221f;color:#fff8ed;font:15px/1.4 system-ui,sans-serif;height:100vh;height:100dvh;display:grid;grid-template-rows:auto minmax(0,1fr) auto}
header,footer,nav{display:flex;align-items:center;gap:10px}header,footer{padding:13px clamp(12px,3vw,50px);justify-content:space-between}
header strong{font:600 21px Georgia,"Songti SC",serif;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#counter{color:#c4d5cb;white-space:nowrap;font-size:13px}
button,input{font:inherit;background:transparent;color:inherit;border-radius:9px;border:1px solid #ffffff31;padding:8px 13px;cursor:pointer;white-space:nowrap}button:hover,button[aria-pressed=true]{background:#fff2}button:disabled{opacity:.38}input{width:60px;text-align:center;padding:7px 1px;appearance:textfield}
#next{background:#fee2ae;color:#16362f}#readProgress{position:fixed;height:3px;bottom:0;left:0;background:#efb975;transition:width .2s}
${paperCSS}
.leafStage{touch-action:pan-y pinch-zoom}.leafImage{cursor:pointer}
@media(max-width:650px){header,footer{font-size:13px;padding:9px 10px;gap:6px}header strong{font-size:18px}footer{justify-content:center;flex-wrap:wrap}button{padding:7px 10px}nav{gap:6px}#page{width:43px}}
@media(max-height:460px){header{display:none}body{grid-template-rows:minmax(0,1fr) auto}footer{padding:4px 10px;font-size:12px}button,input{padding:4px 10px}}
</style></head><body><header><strong id="bookTitle"></strong><span id="counter" aria-live="polite"></span></header>${stageHTML()}
<footer><nav><button id="prev" aria-label="${zh ? '上一页' : 'Previous'}">←</button><input type="number" min="1" id="page"><span id="total"></span><button id="next" aria-label="${zh ? '下一页' : 'Next'}">→</button></nav>
<nav><button id="original"></button><button id="below"></button><button id="full"></button></nav></footer><div id="readProgress"></div>
<script>${lineSource.toString()}\n${paintPage.toString()}\n${showPage.toString()}\n(${startBook.toString()})(${data},${!!zh},${Number.isInteger(at) ? at : 0})<\/script></body></html>`
}
if (typeof module !== 'undefined') module.exports = { readerHTML }
