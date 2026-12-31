'use strict'
const $ = (q) => document.querySelector(q)
const app = $('#app'),
  modal = $('#modal')
let zh = navigator.language.toLowerCase().startsWith('zh'),
  book = Leaf.blank(),
  index = 0,
  sample = true,
  view = 'normal',
  historyBack = [],
  historyForward = [],
  timer,
  busy = false,
  dragFrom = -1,
  typing = '',
  demoArt = [],
  previewURL = null
const t = (a, b) => (zh ? b : a)
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
const glyphs = {
  leaf: 'M12 20V7M12 8Q9 4 3 5v13q5-1 9 2 4-3 9-2V5q-6-1-9 3Z',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  left: 'm15 5-7 7 7 7',
  right: 'm9 5 7 7-7 7',
  up: 'm5 15 7-7 7 7',
  down: 'm5 9 7 7 7-7',
  close: 'm5 5 14 14M19 5 5 19',
  undo: 'M9 5 3 11l6 6M3 11h11q7 0 7 8',
  redo: 'm15 5 6 6-6 6m6-6H10q-7 0-7 8',
  eye: 'M2 12Q12-3 22 12 12 27 2 12M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  save: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  open: 'M3 7V5h6l3 3h9v3M3 7v12h16l3-8H6l-3 8',
  image: 'M3 4h18v16H3zM3 16l5-5 5 5 4-4 4 4M15 8a1.3 1.3 0 1 1 0 .1',
  check: 'M5 12l4 4L19 6',
  tick: 'M21 12a9 9 0 1 1-6-8.5M7 12l4 4 10-11',
  edit: 'm4 16 12-12 4 4L8 20H4zM13 7l4 4',
  text: 'M4 7V4h16v3M12 4v16m-4 0h8',
  split: 'M3 3h7v18H3zm11 0h7v18h-7z',
  swap: 'M5 8h15l-4-4m3 12H4l4 4',
  bin: 'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  copy: 'M8 8h12v13H8zM4 16V3h11',
  help: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9 9a3 3 0 0 1 6 0c0 2-3 2-3 5m0 3v.1',
  notes: 'M5 3h10l4 4v14H5zM9 10h6m-6 4h6m-6 4h4',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0m-2 5 6 6',
  lock: 'M6 10h12v11H6zM8 10V7a4 4 0 1 1 8 0v3m-4 4v3',
  arrange: 'M3 5h18M3 12h18M3 19h18',
  alignL: 'M4 5h16M4 12h11M4 19h15',
  alignC: 'M4 5h16M7 12h10M4 19h16',
  alignR: 'M4 5h16M9 12h11M5 19h15',
  more: 'M5 12h.2m6.8 0h.2m6.8 0h.2',
}
const icon = (k, size = 17) =>
  `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${glyphs[k]}"/></svg>`
const btn = (act, key, label, cls = '', disabled = false) =>
  `<button type="button" class="${cls}" data-a="${act}" title="${esc(label)}" aria-label="${esc(label)}" ${disabled ? 'disabled' : ''}>${key ? icon(key) : ''}${cls.includes('solo') ? '' : `<span>${esc(label)}</span>`}</button>`
const pad = (n) => String(n).padStart(2, '0')
const current = () => book.pages[index]
const bytes = (n) => (n / 1048576).toFixed(1) + ' MiB'
const tint = document.createElement('style')
tint.textContent = paperCSS
document.head.append(tint)
function notify(message) {
  const node = $('#notice')
  ;(modal.open ? modal : document.body).append(node)
  node.textContent = message
  node.hidden = false
  clearTimeout(timer)
  timer = setTimeout(() => (node.hidden = true), 4200)
}
function openDialog(title, content, actions = '', extra = '') {
  document.body.append($('#notice'))
  $('#notice').hidden = true
  modal.className = extra
  modal.innerHTML = `<div class="dlgTitle"><h2>${esc(title)}</h2>${busy ? '' : btn('close', 'close', t('Close', '关闭'), 'solo')}</div><div class="dlgBody">${content}</div>${actions ? `<div class="dlgActions">${actions}</div>` : ''}`
  if (!modal.open) modal.showModal()
  modal.scrollTop = 0
}
function closeDialog() {
  document.body.append($('#notice'))
  modal.close()
  if (previewURL) {
    URL.revokeObjectURL(previewURL)
    previewURL = null
  }
}
function snapshot() {
  return { book: Leaf.clone(book), index, sample }
}
let dirty = false
window.addEventListener('beforeunload', (e) => {
  if (dirty) {
    e.preventDefault()
    e.returnValue = ''
  }
})
function remember(key = '', changeContent = true) {
  dirty = true
  if (key && typing === key) return
  historyBack.push(snapshot())
  if (historyBack.length > 25) historyBack.shift()
  historyForward = []
  typing = key
  if (changeContent) sample = false
}
function restore(from, to) {
  if (!from.length) return
  dirty = true
  to.push(snapshot())
  const prev = from.pop()
  book = prev.book
  index = prev.index
  sample = prev.sample
  render()
}
function demo() {
  const captions = zh
    ? [
        '退潮时，米拉把最后一张海图折成了纸船。\n米拉：请替我把这封信送回家。',
        '纸船漂进暮色，米拉想起了芬恩的话。\n芬恩：灯亮三次，你就往北看。',
        '夜色漫过礁石。北边的灯亮了一次，又一次。',
        '第三道光穿过薄雾，照亮那只小船。\n米拉：我看见你了！',
        '天亮时，纸船漂回灯塔脚下。\n海面上，晨光铺出了一条回家的路。',
      ]
    : [
        'At low tide, Mira folded her last map into a boat.\nMira: Carry this letter home for me.',
        'As the boat drifted into dusk, Mira remembered Finn’s words.\nFinn: When the lamp flashes three times, look north.',
        'Night covered the rocks. To the north, a light blinked once, then twice.',
        'A third beam found the little boat in the mist.\nMira: I can see you now!',
        'At dawn, the boat returned to the lighthouse.\nThe morning sun traced a path home across the sea.',
      ]
  if (!demoArt.length) demoArt = captions.map((_, i) => lighthouseScene(i))
  book = Leaf.blank(t('The Last Light', '最后一束灯光'))
  book.sampleTitle = true
  book.pages = captions.map((text, i) => ({
    ...Leaf.page(demoArt[i], 1600, 900, text),
    sampleArt: true,
    sampleText: true,
  }))
  index = 0
  sample = true
  Leaf.fillColors(book)
}
function render() {
  typing = ''
  view = 'normal'
  document.documentElement.lang = zh ? 'zh-CN' : 'en'
  app.innerHTML = `<header>
 <div class="brand"><svg width="36" height="36" viewBox="0 0 40 40"><rect width="40" height="40" rx="11" fill="#214f40"/><path d="M8 11q7-1 11 5v15q-4-5-11-5z" fill="#fff8e6"/><path d="M21 15Q24 8 33 7v15q-7 1-12 8z" fill="#eab071"/><path d="m21 30 8-16" stroke="#214f40" stroke-width="1.5"/></svg>PanelLeaf</div>
 <div class="history">${btn('undo', 'undo', t('Undo', '撤销'), 'solo', !historyBack.length)}${btn('redo', 'redo', t('Redo', '重做'), 'solo', !historyForward.length)}</div>
 <div class="actions">${btn('help', 'help', t('Help & sample', '帮助与示例'), 'solo')}${btn('lang', '', t('中文', 'EN'), 'lang')}
 <span class="sep"></span>${btn('open', 'open', t('Open', '打开工程'), 'soft')}${btn('save', 'save', t('Save project', '保存工程'), 'soft')}${btn('preview', 'eye', t('Preview', '预览'), 'outline')}${btn('export', 'leaf', t('Export book', '导出读本'), 'primary')}</div></header>
 <main>
 <aside class="strip"><div class="sideHead"><h2>${t('Pages', '页面')} <small id="total"></small></h2>${btn('add', 'plus', t('Add images', '添加插图'), 'solo outlined')}</div>
 <div id="pages"></div>
 <div class="addBox">${btn('add', 'image', t('Add images', '添加插图'), 'dashed')}</div></aside>
 <section class="work">
 <div class="titleRow"><label class="title"><input id="title" maxlength="100" value="${esc(book.title)}" placeholder="${t('Untitled book', '未命名读本')}" aria-label="${t('Book title', '书名')}">${icon('edit', 15)}</label>
 <span id="sample" ${sample ? '' : 'hidden'}>${t('Sample book', '示例读本')}</span>
 <span class="spacer"></span><button data-a="review" class="review">${icon('tick')}<span id="progress"></span></button></div>
 <div class="paper"><div id="stage">${stageHTML()}</div></div>
 <div class="below"><button id="orig" data-a="original" aria-pressed="false">${icon('image')}${t('Original', '查看原图')}</button><div class="paging">${btn('prev', 'left', t('Previous', '上一页'), 'solo outlined')}<span id="counter"></span>${btn('next', 'right', t('Next', '下一页'), 'solo outlined')}</div>
 <button id="check" data-a="check">${icon('check')}<span></span></button></div>
 <div class="workFoot"><span>${icon('lock', 14)}${t('Local only', '仅本机处理')}</span><span id="dimension"></span><span>${t('Full image', '完整原图')}</span>
 <a href="https://github.com/haixia-sketch/PanelLeaf" target="_blank" rel="noreferrer">GitHub ↗</a></div>
 </section>
 <aside class="settings">
 <div class="sideHead"><h2>${t('Page text', '页面文字')}</h2><div class="textTools">${btn('find', 'search', t('Find', '查找'), 'link')}${btn('script', 'notes', t('Import text', '导入文本'), 'link')}</div></div>
 <div class="pad">
 <textarea id="text" rows="5" aria-label="${t('Page text', '本页正文')}" placeholder="${t('Write a paragraph or use Name: dialogue', '输入正文，或用「角色名：台词」标记说话人')}"></textarea>
 <div class="row"><small id="chars"></small><span class="spacer"></span>${btn('split', 'split', t('Split at cursor', '从光标拆页'), 'link')}</div>
 <p id="overflow" hidden></p>
 <hr><div class="row"><h3>${t('Typography', '文字样式')}</h3><span class="spacer"></span><small>${t('All pages', '应用到全书')}</small></div>
 <div class="row"><label class="fontLabel">${t('Font', '字体')}</label><select id="font" aria-label="${t('Font', '字体')}"><option value="serif">${t('Serif', '宋体')}</option><option value="sans">${t('Sans serif', '黑体')}</option></select>
 <div class="buttons" id="align">${['left', 'center', 'right'].map((x, i) => btn(x, ['alignL', 'alignC', 'alignR'][i], zh ? ['左对齐', '居中', '右对齐'][i] : x, 'solo')).join('')}</div></div>
 <label class="row">${t('Size', '字号')} <input type="range" id="size" min="2.4" max="8" step=".1" value="${book.style.size}"><output id="sizeText"></output></label>
 <label class="row">${t('Position', '位置')}<span class="spacer"></span><select id="place">${['bottom', 'middle', 'top', 'below'].map((k, i) => `<option value="${k}">${zh ? ['图内底部', '图内居中', '图内顶部', '放在图下'][i] : ['Bottom', 'Middle', 'Top', 'Below image'][i]}</option>`).join('')}</select></label>
 <hr><h3>${t('Speaker colors', '角色配色')}</h3><div id="speakers"></div><small class="hint">${t('Start a line with Name: to color dialogue.', '用「角色名：」开头的行自动分配颜色。')}</small>
 <hr><h3>${t('This page', '当前页面')}</h3><div class="pageActions">${btn('replace', 'image', t('Replace art', '更换插图'), 'soft')}${btn('reorder', 'swap', t('Reorder', '调整顺序'), 'soft')}${btn('duplicate', 'copy', t('Duplicate', '复制页面'), 'soft')}${btn('remove', 'bin', t('Remove', '移除页面'), 'soft')}</div>
 </div></aside>
 </main>`
  $('#font').value = book.style.font
  $('[data-a=find]').title = t('Find & replace', '查找与替换') + ' · Ctrl / ⌘ F'
  $('#place').value = book.style.place
  $('#title').oninput = (e) => {
    remember('title')
    delete book.sampleTitle
    book.title = e.target.value
    updateTools()
  }
  $('#text').oninput = (e) => {
    const n =
      book.pages.reduce((sum, p, i) => sum + (i === index ? 0 : p.text.length), 0) + e.target.value.length
    if (n > Leaf.maxText) {
      e.target.value = current().text
      return warn('text')
    }
    remember('text')
    delete book.pendingMode
    delete current().sampleText
    current().text = e.target.value
    current().checked = false
    speakerControls()
    paint()
    updateTools()
  }
  for (const k of ['font', 'place', 'size']) {
    const el = $('#' + k)
    el.oninput = () => {
      remember(k === 'size' ? 'size' : '')
      book.style[k] = k === 'size' ? Number(el.value) : el.value
      paint()
      updateTools()
    }
  }
  for (const k of ['text', 'title', 'size'])
    $('#' + k).onblur = () => {
      typing = ''
    }
  drawPages()
  speakerControls()
  selectPage(index)
}
function drawPages() {
  $('#total').textContent = book.pages.length
  $('#pages').replaceChildren()
  book.pages.forEach((p, i) => {
    const b = document.createElement('button')
    b.setAttribute('data-page', i)
    b.draggable = true
    b.className = 'page'
    b.innerHTML = `<span>${pad(i + 1)}</span><div class="mini"><img alt="" loading="lazy" draggable="false"><i>${icon('check', 12)}</i></div>`
    b.querySelector('img').src = p.src
    b.classList.toggle('done', p.checked)
    b.ondragstart = (e) => {
      dragFrom = i
      e.dataTransfer.setData('text/plain', String(i))
      e.dataTransfer.effectAllowed = 'move'
    }
    b.ondragover = (e) => {
      if (dragFrom >= 0) {
        e.preventDefault()
        b.classList.add('over')
      }
    }
    b.ondragleave = () => b.classList.remove('over')
    b.ondragend = () => {
      dragFrom = -1
      document.querySelectorAll('.over').forEach((el) => el.classList.remove('over'))
    }
    b.ondrop = (e) => {
      if (dragFrom < 0) return
      e.preventDefault()
      b.classList.remove('over')
      if (i !== dragFrom) {
        remember()
        Leaf.move(book, dragFrom, i)
        index = i
        render()
      }
      dragFrom = -1
    }
    $('#pages').append(b)
  })
}
function updateTools() {
  const p = current()
  const placeholders = book.pages.filter((page) => page.sampleArt).length
  $('#sample').hidden = !placeholders
  $('#sample').textContent = sample
    ? t('Sample book', '示例读本')
    : t('Sample art', '示例插图') + ' · ' + placeholders
  $('[data-a=undo]').disabled = !historyBack.length
  $('[data-a=redo]').disabled = !historyForward.length
  $('[data-a=prev]').disabled = !index
  $('[data-a=next]').disabled = index === book.pages.length - 1
  $('[data-a=remove]').disabled = book.pages.length < 2
  $('#chars').textContent = Array.from(p.text).length + ' ' + t('characters', '字')
  $('#progress').textContent =
    book.pages.filter((x) => x.checked).length + ' / ' + book.pages.length + ' ' + t('checked', '已校对')
  $('#counter').textContent = pad(index + 1) + ' / ' + pad(book.pages.length)
  $('#dimension').textContent = p.w + ' × ' + p.h
  $('#sizeText').textContent = book.style.size.toFixed(1) + '%'
  $('#check span').textContent = p.checked ? t('Checked', '已校对') : t('Mark checked', '确认图文')
  $('#check').classList.toggle('verified', p.checked)
  $('.page.active')?.classList.remove('active')
  const b = $('[data-page="' + index + '"]')
  b.classList.add('active')
  b.classList.toggle('done', p.checked)
  for (const b of document.querySelectorAll('#align button'))
    b.classList.toggle('chosen', b.dataset.a === book.style.align)
}
function speakerControls() {
  const keys = Leaf.fillColors(book)
  const area = $('#speakers')
  area.replaceChildren()
  for (const key of keys.slice(0, 100)) {
    const group = document.createElement('div')
    group.className = 'speakerRow'
    const label = document.createElement('label')
    const color = book.colors[key]
    label.innerHTML = `<input type="color" value="${color}"><b>${esc(key === 'base' ? t('Narrator', '旁白') : key.slice(6))}</b><code>${color.toUpperCase()}</code>`
    label.querySelector('input').oninput = (e) => {
      remember('color' + key)
      book.colors[key] = e.target.value
      label.querySelector('code').textContent = e.target.value.toUpperCase()
      paint()
      updateTools()
    }
    label.querySelector('input').onchange = () => {
      typing = ''
    }
    group.append(label)
    if (key !== 'base') {
      const asNarrator = book.narrators.includes(key)
      const toggle = document.createElement('button')
      toggle.type = 'button'
      toggle.className = 'narrate'
      toggle.textContent = asNarrator ? t('Restore', '恢复角色') : t('Narrate', '作旁白')
      toggle.title =
        key.slice(6) +
        ' · ' +
        (asNarrator ? t('Restore speaker color', '恢复角色颜色') : t('Use narrator color', '改用旁白颜色'))
      toggle.setAttribute('aria-label', toggle.title)
      toggle.setAttribute('aria-pressed', asNarrator)
      label.querySelector('input').disabled = asNarrator
      toggle.onclick = () => {
        remember()
        if (asNarrator) book.narrators = book.narrators.filter((x) => x !== key)
        else book.narrators.push(key)
        speakerControls()
        paint()
        updateTools()
      }
      group.append(toggle)
    }
    area.append(group)
  }
}
function paint() {
  const host = $('.leafStage')
  if (!host || !current()) return
  const long = showPage(host, current(), book.style, Leaf.displayedColors(book), view, Leaf.lines)
  $('#overflow').hidden = !long
  $('#overflow').textContent = t(
    'Text moved below the image to keep it legible. Split at the cursor for shorter pages.',
    '本页文字较多，已移至图下，可从光标处拆页。',
  )
  $('#orig').setAttribute('aria-pressed', view === 'original')
}
function selectPage(i) {
  if (!book.pages[i]) return
  index = i
  typing = ''
  view = 'normal'
  $('#text').value = current().text
  updateTools()
  paint()
  $('.leafStage').scrollTop = 0
  const list = $('#pages'),
    b = $('.page.active')
  const r = list.getBoundingClientRect(),
    q = b.getBoundingClientRect()
  if (q.top < r.top || q.bottom > r.bottom) list.scrollTop += q.top - r.top - (r.height - q.height) / 2
  if (q.left < r.left || q.right > r.right) list.scrollLeft += q.left - r.left - (r.width - q.width) / 2
}
function warn(key) {
  const messages = {
    pages: t('A book can hold up to 120 pages.', '每本最多 120 页。'),
    images: t('Keep the combined images under 96 MiB.', '全书插图总体积请控制在 96 MiB 以内。'),
    format: t('Select readable PNG, JPEG or WebP images.', '请选择可读取的 PNG、JPEG 或 WebP 插图。'),
    pixels: t('Use images up to 48 megapixels each.', '单张插图不能超过 4800 万像素。'),
    project: t(
      'Unable to read this project. The current book is unchanged.',
      '无法读取此工程，原有读本未改变。',
    ),
    text: t('The book can hold 400,000 text characters.', '全书最多 40 万个文本字符。'),
    encoding: t(
      'Cannot read this text. Try saving a copy as UTF-8.',
      '无法读取正文，请尝试另存为 UTF-8 文本。',
    ),
    empty: t('Enter a passage first.', '请先输入正文。'),
    split: t('Place the cursor between two passages.', '请把光标放在两段文字中间。'),
  }
  notify(messages[key] || messages.project)
}
function download(blob, name) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 45000)
}
function downloadName(ext) {
  return (
    (book.title
      .trim()
      .replace(/[\\/:*?"<>|\x00-\x1f]/g, '-')
      .slice(0, 75) || 'PanelLeaf') + ext
  )
}
function imageTotal(pages) {
  return pages.reduce((n, p) => n + Leaf.byteLength(p.src), 0)
}
function fileData(file) {
  return new Promise((ok, fail) => {
    const reader = new FileReader()
    reader.onload = () => ok(reader.result)
    reader.onerror = () => fail(Error('format'))
    reader.readAsDataURL(file)
  })
}
async function decodeImage(src) {
  const img = new Image()
  img.src = src
  try {
    await img.decode()
  } catch {
    throw Error('format')
  }
  const w = img.naturalWidth,
    h = img.naturalHeight
  if (!w || !h) throw Error('format')
  if (w * h > Leaf.maxPixels) throw Error('pixels')
  return Leaf.page(src, w, h)
}
async function loading(name, task) {
  if (busy) return
  busy = true
  openDialog(name, '<progress></progress><p id="working"></p>')
  try {
    const next = await task()
    if (next?.book) {
      remember()
      book = next.book
      index = next.index
      render()
    }
    closeDialog()
    if (next?.skipped?.length) {
      openDialog(
        t('Some files were skipped', '部分文件未导入'),
        `<p>${esc(next.message)}</p><ul id="skipped">${next.skipped.map(({ name, reason }) => '<li><b>' + esc(name) + '</b> · ' + esc(reason) + '</li>').join('')}</ul>`,
        btn('close', '', 'OK', 'primary'),
      )
    } else if (next?.message) notify(next.message)
  } catch (error) {
    closeDialog()
    warn(error.message)
  } finally {
    busy = false
  }
}
function addFiles(files, replace = false, fresh = false) {
  if (!files.length) return
  const startNew = !replace && (Leaf.allSampleArt(book) || fresh)
  loading(t('Reading artwork', '正在读取插图'), async () => {
    if (replace && files.length !== 1) throw Error('format')
    const incoming = [],
      skipped = [],
      texts = []
    const existing = startNew ? [] : book.pages.filter((_, i) => !replace || i !== index)
    let total = imageTotal(existing),
      done = 0
    const reason = {
      pages: t('120-page limit', '已达 120 页上限'),
      images: t('96 MiB artwork limit', '超出 96 MiB 插图限制'),
      pixels: t('Image exceeds 48 MP', '图片超过 4800 万像素'),
      format: t('Unreadable or unsupported image', '图片损坏或格式不支持'),
      encoding: t('Cannot read this TXT file', '无法读取此 TXT'),
      text: t('Text exceeds the book limit', '超出正文字数限制'),
      many: t('Drop one TXT file at a time', '一次只能导入一份 TXT'),
      empty: t('Empty TXT file', '没有正文'),
    }
    function skip(file, why) {
      skipped.push({ name: file.name, reason: reason[why] || reason.format })
    }
    for (const file of Leaf.natural(files)) {
      try {
        const header = new Uint8Array(await file.slice(0, 12).arrayBuffer())
        let mime
        try {
          mime = Leaf.imageType(header)
        } catch {
          if (!replace && /\.txt$/i.test(file.name)) {
            texts.push(file)
            continue
          }
          throw Error('format')
        }
        if (existing.length + incoming.length >= Leaf.maxPages) throw Error('pages')
        if (total + file.size > Leaf.maxImages) throw Error('images')
        const src = await fileData(file.slice(0, file.size, mime))
        const page = await decodeImage(src)
        total += file.size
        incoming.push(page)
      } catch (e) {
        skip(file, e.message)
      } finally {
        $('#working').textContent = ++done + ' / ' + files.length
      }
    }
    if (!incoming.length) {
      for (const file of texts)
        skipped.push({ name: file.name, reason: t('No new images for this text', '没有可分配正文的新插图') })
      return {
        skipped,
        message: t('No images added. Your book is unchanged.', '没有加入插图，原读本未改动。'),
      }
    }
    if (replace) {
      const next = Leaf.clone(book)
      Object.assign(next.pages[index], incoming[0], { text: book.pages[index].text })
      delete next.pages[index].sampleArt
      return { book: next, index, message: t('Artwork replaced', '已更换插图') }
    }
    let script = ''
    if (texts.length > 1) for (const file of texts) skip(file, 'many')
    if (texts.length === 1) {
      try {
        const { text } = await readText(texts[0])
        if (!text.trim()) throw Error('empty')
        if (Leaf.normalize(text).length + existing.reduce((sum, p) => sum + p.text.length, 0) > Leaf.maxText)
          throw Error('text')
        script = text
      } catch (e) {
        skip(texts[0], e.message === 'text' || e.message === 'empty' ? e.message : 'encoding')
      }
    }
    const next = Leaf.addArt(book, incoming, t('Untitled story', '未命名故事'), fresh, script)
    const message = script
      ? t('Text paired with the new illustrations', '已为新插图分配正文')
      : incoming.length + ' ' + t('images added in filename order', '张插图已按文件名排序加入')
    return { book: next, index: existing.length, message, skipped }
  })
}
function openProject(file) {
  if (!file) return
  loading(t('Opening project', '正在打开工程'), async () => {
    if (file.size > 150 * 1024 * 1024) throw Error('project')
    const next = Leaf.read(JSON.parse(await file.text()))
    let i = 0
    for (const p of next.pages) {
      const art = await decodeImage(p.src)
      if (p.w !== art.w || p.h !== art.h) throw Error('project')
      $('#working').textContent = ++i + ' / ' + next.pages.length
    }
    return { book: next, index: 0, message: t('Project opened', '已打开工程') }
  })
}
async function readText(file) {
  if (file.size > 2 * 1024 * 1024) throw Error('text')
  return Leaf.decodeStory(await file.arrayBuffer())
}
async function openText(file) {
  if (!file) return
  try {
    const { text, encoding } = await readText(file)
    textDialog(text, encoding)
  } catch (e) {
    warn(e.message === 'text' ? 'text' : 'encoding')
  }
}
function textDialog(raw = '', encoding = '') {
  const info = t(
    'Use the current image order. Applying replaces page text. Undo restores it.',
    '按当前插图顺序分配。应用会替换各页文字，可以撤销。',
  )
  openDialog(
    t('Distribute story text', '分配全书文字'),
    `<div class="row">${btn('txt', 'open', t('Open TXT', '选择 TXT 文件'), 'outline')}<small>${esc(encoding)}</small><span class="spacer"></span><select id="splitMode" aria-label="${t('Split mode', '分配方式')}"><option value="balanced">${t('Balance paragraphs', '按段落均分')}</option><option value="lines">${t('One line per page', '每页一行')}</option></select></div>
 <textarea id="paste" rows="9" placeholder="${t('Paste your story here', '在此粘贴故事正文')}" aria-label="${t('Full story', '完整正文')}"></textarea>
 <small>${info}</small><div id="distribution"></div>`,
    btn('close', '', t('Cancel', '取消'), 'soft') +
      btn('applyText', 'check', t('Apply to pages', '分配到各页'), 'primary'),
    'textDialog',
  )
  const field = $('#paste')
  field.value = raw
  const update = () => {
    const input = field.value,
      box = $('#distribution')
    const apply = $('[data-a=applyText]')
    apply.disabled = true
    box.replaceChildren()
    if (!input.trim()) return
    try {
      const pages = Leaf.distribute(input, book.pages.length, $('#splitMode').value)
      const empty = pages.filter((p) => !p.trim()).length
      const summary = document.createElement('p')
      summary.textContent =
        pages.length +
        ' ' +
        t('pages', '页') +
        ' · ' +
        Array.from(input).length +
        ' ' +
        t('characters', '字') +
        ' · ' +
        empty +
        ' ' +
        t('blank pages', '页无文字')
      if (
        $('#splitMode').value === 'lines' &&
        input
          .trimEnd()
          .split('\n')
          .filter((x) => x.trim()).length > pages.length
      )
        summary.textContent += t(' · Extra lines go on the last page.', ' · 多出的行合并到末页。')
      box.append(summary)
      pages.forEach((s, i) => {
        const n = document.createElement('div')
        n.textContent = pad(i + 1) + '   ' + (s.trim().slice(0, 90) || '—')
        box.append(n)
      })
      apply.disabled = false
      apply.onclick = () => {
        remember()
        Leaf.caption(book.pages, pages)
        if (Leaf.allSampleArt(book)) book.pendingMode = $('#splitMode').value
        index = 0
        closeDialog()
        render()
      }
    } catch (e) {
      box.textContent = t('Text exceeds the book limit.', '正文超过全书字数上限。')
    }
  }
  field.oninput = update
  $('#splitMode').onchange = update
  update()
}
function findDialog() {
  const field = $('#text')
  const selected = field.value.slice(field.selectionStart, field.selectionEnd)
  const total = book.pages.length
  openDialog(
    t('Find & replace', '查找与替换'),
    `<div class="findFields">
      <label>${t('Find', '查找')}<input id="query" type="search" spellcheck="false" autocomplete="off" placeholder="${t('Word or phrase', '输入要找的字词')}"></label>
      ${icon('right', 16)}
      <label>${t('Replace with', '替换为')}<input id="replacement" type="text" spellcheck="false" autocomplete="off" placeholder="${t('New text', '输入新文字')}"></label>
    </div>
    <div class="findOptions">
      <select id="scope" aria-label="${t('Search in', '查找范围')}">
        <option value="book">${t('All pages', '全书')}</option>
        <option value="current">${t('Current page', '当前页')} · ${pad(index + 1)}</option>
        <option value="unchecked">${t('Unchecked pages', '未校对页')}</option>
        <option value="range">${t('Page range', '指定页码')}</option>
      </select>
      <div id="range" hidden>
        <input type="number" min="1" max="${total}" value="1" id="firstPage" aria-label="${t('First page', '起始页')}">
        – <input type="number" min="1" max="${total}" value="${total}" id="lastPage" aria-label="${t('Last page', '结束页')}">
      </div>
      <label><input type="checkbox" id="namesOnly"> ${t('Speaker labels only', '仅角色标签')}</label>
    </div>
    <div class="matchBar">
      <strong id="matchCount" role="status"></strong>
      <div id="batches" hidden>${btn('prevBatch', 'left', t('Previous matches', '上一组结果'), 'solo')}<small id="batch"></small>${btn('nextBatch', 'right', t('More matches', '下一组结果'), 'solo')}</div>
    </div>
    <div id="hitList"></div>
    <small id="findHint"></small>`,
    btn('close', '', t('Close', '关闭'), 'soft') +
      btn('replaceAll', 'check', t('Replace all', '全部替换'), 'primary', true),
    'findDialog',
  )
  const query = $('#query'),
    replacement = $('#replacement'),
    names = $('#namesOnly'),
    scope = $('#scope')
  const all = $('[data-a=replaceAll]'),
    list = $('#hitList'),
    batchSize = 6
  if (!selected.includes('\n')) query.value = selected
  let found,
    batch = 0
  const shorten = (str) => esc(str.length > 65 ? str.slice(0, 63).replace(/[\uD800-\uDBFF]$/, '') + '…' : str)
  function jump(page, offset) {
    // A textarea normalizes imported CRLF pairs to a single newline.
    const start = page.text.slice(0, offset).replace(/\r\n/g, '\n').length
    closeDialog()
    selectPage(page.index)
    field.focus()
    field.setSelectionRange(start, start + found.query.length)
  }
  function apply(page, occurrence = null) {
    const count = occurrence === null ? found.count : 1
    const next = Leaf.replaceText(book, found, replacement.value, occurrence)
    remember()
    book = next
    index = page.index
    closeDialog()
    render()
    $('[data-a=find]').focus({ preventScroll: true })
    notify(t('Replacements made', '已替换') + ' · ' + count + t('  ·  Undo with Ctrl+Z', '  ·  Ctrl+Z 撤销'))
  }
  function show() {
    const { count, pages } = found
    const word = replacement.value
    const error = Leaf.replacementError(found, word)
    const singleError = Leaf.replacementError(found, word, 1)
    all.disabled = !!error
    $('#matchCount').textContent = !query.value
      ? t('Find a speaker', '按角色查找')
      : t(
          `${count} ${count === 1 ? 'match' : 'matches'} on ${pages.length} ${pages.length === 1 ? 'page' : 'pages'}`,
          `${count} 处匹配 · 共 ${pages.length} 页`,
        )
    $('#batches').hidden = count <= batchSize
    const from = batch * batchSize,
      to = Math.min(count, from + batchSize)
    $('#batch').textContent = from + 1 + '–' + to
    $('[data-a=prevBatch]').disabled = !batch
    $('[data-a=nextBatch]').disabled = to >= count
    const hint = $('#findHint')
    const notes = {
      label: t('Use a valid speaker name, without a colon.', '请填写有效的角色名，无需加冒号。'),
      text: t('Replacing all would exceed the 400,000 character limit.', '全部替换会超过 40 万字上限。'),
    }
    hint.classList.toggle('warning', !!notes[error])
    hint.textContent =
      notes[error] ||
      (count && !error
        ? t(
            'Affected pages need review again. Undo the entire change with Ctrl+Z.',
            '变动的页面需要重新校对。Ctrl+Z 可一次撤销。',
          )
        : t(
            'Find exact text, including case. Select an excerpt to open its page.',
            '区分大小写，按原文查找。点击片段可跳到对应页。',
          ))
    list.replaceChildren()
    list.scrollTop = 0
    if (!query.value) {
      const speakers = Object.keys(book.colors)
        .filter((key) => key.startsWith('voice:'))
        .slice(0, 8)
      if (!speakers.length) $('#matchCount').textContent = t('Search the story', '搜索正文')
      for (const key of speakers) {
        const chip = document.createElement('button')
        chip.className = 'findSpeaker'
        chip.innerHTML = `<i></i><span>${esc(key.slice(6))}</span>`
        chip.querySelector('i').style.background = book.colors[key]
        chip.onclick = () => {
          query.value = key.slice(6)
          names.checked = true
          search()
          replacement.focus()
        }
        list.append(chip)
      }
      return
    }
    if (!count) {
      list.textContent = t(
        'No matches. Try another phrase or change the page range.',
        '没有找到匹配文字。可换个词或调整页码范围。',
      )
      return
    }
    for (let n = from; n < to; n++) {
      const page = pages.find((p) => n < p.start + p.offsets.length)
      const pos = page.offsets[n - page.start]
      const end = pos + found.query.length
      const before = page.text
        .slice(Math.max(0, pos - 24), pos)
        .split(/[\r\n]/)
        .at(-1)
        .replace(/^[\uDC00-\uDFFF]/, '')
      const after = page.text
        .slice(end, end + 33)
        .split(/[\r\n]/)[0]
        .replace(/[\uD800-\uDBFF]$/, '')
      const row = document.createElement('div')
      row.className = 'hit'
      const label = pad(page.index + 1)
      const old = shorten(found.query)
      const change = singleError ? `<mark>${old}</mark>` : `<del>${old}</del> <ins>${shorten(word)}</ins>`
      row.innerHTML = `<button class="excerpt" title="${t('Open page ', '跳转至第 ') + label + t('', ' 页')}"><b>${label}</b>
        <span>${esc(before)}${change}${esc(after)}</span>${icon('right', 15)}</button>`
      row.querySelector('button').onclick = () => jump(page, pos)
      if (!singleError) {
        const replace = document.createElement('button')
        replace.className = 'oneMatch'
        replace.textContent = t('Replace', '替换')
        replace.setAttribute('aria-label', t('Replace match ', '替换第 ') + (n + 1) + t('', ' 处匹配'))
        replace.onclick = () => apply(page, n)
        row.append(replace)
      }
      list.append(row)
    }
  }
  function search() {
    batch = 0
    const options = { speakers: names.checked, unchecked: scope.value === 'unchecked' }
    $('#range').hidden = scope.value !== 'range'
    if (scope.value === 'current') options.first = options.last = index
    if (scope.value === 'range') {
      options.first = $('#firstPage').valueAsNumber - 1
      options.last = $('#lastPage').valueAsNumber - 1
      if (
        !Number.isInteger(options.first) ||
        !Number.isInteger(options.last) ||
        options.first < 0 ||
        options.last >= total ||
        options.first > options.last
      ) {
        found = null
        all.disabled = true
        $('#batches').hidden = true
        $('#matchCount').textContent = t('Choose a valid range', '请检查页码范围')
        list.textContent = t(`Use page numbers from 1 to ${total}.`, `请输入 1 到 ${total} 之间的页码。`)
        $('#findHint').textContent = ''
        return
      }
    }
    found = Leaf.findText(book, query.value, options)
    show()
  }
  for (const input of [query, names, scope, $('#firstPage'), $('#lastPage')]) input.oninput = search
  replacement.oninput = () => {
    if (found) show()
  }
  query.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault()
      list.querySelector('.excerpt')?.click()
    }
  }
  all.onclick = () => apply(found.pages[0])
  for (const [action, step] of [
    ['prevBatch', -1],
    ['nextBatch', 1],
  ]) {
    $(`[data-a=${action}]`).onclick = () => {
      batch += step
      show()
    }
  }
  search()
  query.focus()
  query.select()
}
function pageDialog() {
  openDialog(
    t('Reorder pages', '调整顺序'),
    `<p>${t('Move the illustration and its text together, or swap only the artwork to keep the narrative in place.', '可以整页移动，也可以只交换插图，保留正文顺序。')}</p>
 <label class="row">${t('Destination', '目标页')}<select id="target">${book.pages.map((p, i) => `<option value="${i}" ${i === index ? 'selected' : ''}>${pad(i + 1)} · ${esc(p.text.trim().slice(0, 20) || '—')}</option>`).join('')}</select></label>`,
    btn('swap', 'swap', t('Swap art only', '只换插图'), 'outline') +
      btn('move', 'leaf', t('Move page', '移动整页'), 'primary'),
  )
}
function reviewDialog() {
  const blank = book.pages.filter((p) => !p.text.trim()).length
  openDialog(
    t('Review the story', '逐页校对'),
    `<p>${t('Check the characters, action, setting and speaker against each illustration. The checkmarks record your review.', '请核对每幅图的人物、动作阶段、场景和说话人。勾选仅记录你的校对结果。')}</p><small>${blank} ${t('pages with no text', '页没有文字')}</small>
 <div class="checks">${book.pages.map((p, i) => `<button data-review="${i}">${icon(p.checked ? 'tick' : 'leaf')}${pad(i + 1)} <span>${esc(p.text.trim().slice(0, 65) || t('No text', '无文字'))}</span>${icon('right')}</button>`).join('')}</div>`,
    btn(
      'unchecked',
      'right',
      t('Next unchecked', '下一个待校对页'),
      'primary',
      book.pages.every((p) => p.checked),
    ),
  )
}
async function exportReader(cleanImages) {
  if (busy) return
  let output = book
  if (cleanImages) {
    busy = true
    openDialog(t('Preparing a copy', '正在处理副本'), '<progress></progress><p id="working"></p>')
    try {
      output = await PictureData.copyForReader(book, decodeImage, (count) => {
        $('#working').textContent = count + ' / ' + book.pages.length
      })
    } catch {
      busy = false
      openDialog(
        t('Book not exported', '未导出读本'),
        '<p>' +
          t(
            'An image could not be cleaned or changed dimensions. Your project is untouched. Check the source images and try again.',
            '有图片清理失败或尺寸发生变化，已中止导出。工程未改变，请检查原图后再试。',
          ) +
          '</p>',
        btn('close', '', 'OK', 'primary'),
      )
      return
    } finally {
      busy = false
    }
  }
  download(new Blob([readerHTML(output, zh)], { type: 'text/html;charset=utf-8' }), downloadName('.html'))
  closeDialog()
  notify(t('Offline reader exported', '已导出离线读本'))
}
function exportDialog() {
  const checked = book.pages.filter((p) => p.checked).length
  openDialog(
    t('Export an offline book', '导出离线读本'),
    `<div class="exportFact">${icon('leaf', 25)}<div><strong>${esc(book.title || t('Untitled', '未命名'))}</strong><br><small>${book.pages.length} ${t('pages', '页')} · ${checked} ${t('checked', '已校对')} · ${bytes(imageTotal(book.pages))} ${t('of artwork', '插图')}</small></div></div>
 <p>${t('One HTML file with the full-size artwork and text. Read offline with arrows, swipes or a page number. Long passages move below the image.', '一个 HTML 文件，内含完整原图和文字。可离线翻页、滑动或跳页，长文会移到图下。')}</p>
 <label class="cleanOption"><input type="checkbox" id="cleanImages"><span>${t('Remove common image metadata from this book', '清除读本图片中的常见元数据')}</span></label>
 <small>${t('Removes embedded text, prompts and common photo location tags. Keeps orientation and color profiles. The editable project keeps the original images.', '移除常见的图片文字、生成提示词和照片定位信息。保留方向和色彩配置。工程仍保存原图。')}</small>
 <p>${t('Unchecked exports include original image metadata. Check the pictures, text and permissions before sharing.', '未勾选时读本包含原图元数据。分享前请核对画面、正文和授权。')}</p>`,
    btn('review', 'check', t('Review', '校对'), 'outline') +
      btn('html', 'save', t('Download HTML', '下载 HTML'), 'primary'),
  )
}
function help() {
  openDialog(
    t('Make an illustrated book', '制作插画读本'),
    `<p>${t('1. Drop PNG, JPEG or WebP images, optionally with one TXT file. Your first batch replaces sample art and keeps your title and writing. Later batches append in filename order.', '1. 拖入 PNG、JPEG 或 WebP，也可一起拖入一份 TXT。首批图会替换示例插图，保留你改过的书名和正文，后续批次按文件名排序追加。')}</p>
 <p>${t('2. Import a TXT file, paste a story or type on each page. Check each pairing manually. To split a long page, place the cursor between passages and click Split at cursor.', '2. 导入 TXT、粘贴正文或逐页填写。请逐页核对图文。文字太多时，将光标放在两段之间拆页。')}</p>
 <p>${t('3. Save an editable .panelleaf project or export a self-contained HTML reader. Nothing is uploaded or auto-saved. Reloading clears the workspace.', '3. 保存可编辑的 .panelleaf 工程，或导出独立 HTML 读本。不会上传或自动保存，刷新前请先保存。')}</p>
 <small>${t('120 pages · 96 MiB combined art · 48 MP per image · 400,000 characters. Projects and default book exports keep image metadata. A cleanup option is available when exporting a book.', '上限 120 页、插图合计 96 MiB、单图 4800 万像素、正文 40 万字。工程和默认读本保留原图元数据，导出读本时可选清理。')}</small>
 <p>${t('Use ← → to turn pages, Ctrl+F to find and replace, and Ctrl+Z to undo page changes.', '左右键翻页，Ctrl+F 查找和替换，Ctrl+Z 撤销页面修改。')} · v0.2.0</p>`,
    btn('demo', 'leaf', t('Load sample', '加载示例'), 'outline') +
      btn('new', 'plus', t('New from images', '用插图新建'), 'primary'),
  )
}

function act(name) {
  if (busy) return
  const p = current()
  switch (name) {
    case 'close':
      closeDialog()
      break
    case 'help':
      help()
      break
    case 'demo':
      closeDialog()
      remember()
      demo()
      render()
      break
    case 'lang':
      zh = !zh
      if (sample) {
        const at = index
        const checks = book.pages.map((p) => p.checked)
        demo()
        book.pages.forEach((p, i) => (p.checked = checks[i]))
        index = at
      }
      render()
      break
    case 'prev':
      selectPage(index - 1)
      break
    case 'next':
      selectPage(index + 1)
      break
    case 'undo':
      restore(historyBack, historyForward)
      break
    case 'redo':
      restore(historyForward, historyBack)
      break
    case 'original':
      view = view === 'original' ? 'normal' : 'original'
      paint()
      break
    case 'check':
      remember('', false)
      p.checked = !p.checked
      updateTools()
      break
    case 'review':
      reviewDialog()
      break
    case 'unchecked': {
      const next = book.pages.findIndex((p, i) => !p.checked && i > index)
      closeDialog()
      selectPage(next >= 0 ? next : book.pages.findIndex((p) => !p.checked))
      break
    }
    case 'new':
      closeDialog()
      $('#artfile').dataset.fresh = 'yes'
      $('#artfile').click()
      break
    case 'add':
      $('#artfile').dataset.fresh = 'no'
      $('#artfile').click()
      break
    case 'replace':
      $('#replacefile').click()
      break
    case 'open':
      $('#projectfile').click()
      break
    case 'txt':
      $('#storyfile').click()
      break
    case 'script':
      textDialog()
      break
    case 'find':
      findDialog()
      break
    case 'left':
    case 'center':
    case 'right':
      remember()
      book.style.align = name
      paint()
      updateTools()
      break
    case 'reorder':
      pageDialog()
      break
    case 'move':
    case 'swap': {
      const to = Number($('#target').value)
      if (to === index) return notify(t('Choose another page', '请选另一页'))
      remember()
      Leaf.move(book, index, to, name === 'swap')
      if (name === 'move') index = to
      closeDialog()
      render()
      break
    }
    case 'duplicate':
    case 'split': {
      if (book.pages.length >= Leaf.maxPages) return warn('pages')
      if (imageTotal(book.pages) + Leaf.byteLength(p.src) > Leaf.maxImages) return warn('images')
      if (
        name === 'duplicate' &&
        book.pages.reduce((n, q) => n + q.text.length, p.text.length) > Leaf.maxText
      )
        return warn('text')
      const at = $('#text').selectionStart
      if (
        name === 'split' &&
        (!p.text.slice(0, at).trim() || !p.text.slice(at).trim() || /[\uD800-\uDBFF]/.test(p.text[at - 1]))
      )
        return warn('split')
      remember()
      const next = { ...p, checked: false }
      if (name === 'split') {
        next.text = p.text.slice(at)
        p.text = p.text.slice(0, at)
        const carry = Leaf.tailSpeaker(p)
        if (carry) next.continuation = carry
        else delete next.continuation
        p.checked = false
      }
      book.pages.splice(++index, 0, next)
      render()
      break
    }
    case 'remove':
      if (book.pages.length > 1)
        openDialog(
          t('Remove this page?', '移除本页？'),
          `<p>${t('Only this page and its text will leave the project. Your original file is untouched.', '仅从工程移除本页和文字，本机原文件不变。')}</p>`,
          btn('close', '', t('Cancel', '取消'), 'soft') +
            btn('confirmRemove', 'bin', t('Remove page', '确认移除'), 'primary'),
        )
      break
    case 'confirmRemove':
      if (book.pages.length > 1) {
        remember()
        book.pages.splice(index, 1)
        index = Math.min(index, book.pages.length - 1)
        closeDialog()
        render()
      }
      break
    case 'preview': {
      previewURL = URL.createObjectURL(
        new Blob([readerHTML(book, zh, index)], { type: 'text/html;charset=utf-8' }),
      )
      openDialog(
        t('Reader preview', '阅读预览'),
        '<iframe title="Reader" sandbox="allow-scripts" allowfullscreen></iframe>',
        '',
        'preview',
      )
      $('iframe').src = previewURL
      break
    }
    case 'save':
      download(new Blob([JSON.stringify(book)], { type: 'application/json' }), downloadName('.panelleaf'))
      dirty = false
      notify(t('Editable project exported', '已导出可编辑工程'))
      break
    case 'export':
      exportDialog()
      break
    case 'html':
      exportReader($('#cleanImages').checked)
      break
  }
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('button')
  if (!b || b.disabled || busy) return
  if (b.dataset.a) act(b.dataset.a)
  if ('page' in b.dataset) selectPage(Number(b.dataset.page))
  if ('review' in b.dataset) {
    closeDialog()
    selectPage(Number(b.dataset.review))
  }
})
for (const [id, handler] of Object.entries({
  artfile: (a) => addFiles(a, false, $('#artfile').dataset.fresh === 'yes'),
  replacefile: (a) => addFiles(a, true),
  projectfile: (a) => openProject(a[0]),
  storyfile: (a) => openText(a[0]),
})) {
  $('#' + id).onchange = (e) => {
    const files = Array.from(e.target.files)
    e.target.value = ''
    if (files.length) handler(files)
  }
}
modal.oncancel = (e) => {
  if (busy) e.preventDefault()
  else closeDialog()
}
modal.onclose = () => {
  if (!modal.open) modal.replaceChildren()
}
document.addEventListener('keydown', (e) => {
  if (modal.open || busy || e.isComposing) return
  if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'f') {
    e.preventDefault()
    return findDialog()
  }
  if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault()
    act(e.shiftKey ? 'redo' : 'undo')
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
    e.preventDefault()
    act('redo')
  } else if (e.key === 'ArrowRight') act('next')
  else if (e.key === 'ArrowLeft') act('prev')
})
let dragTimer, resize
document.addEventListener('dragover', (e) => {
  e.preventDefault()
  if (!e.dataTransfer.types.includes('Files') || modal.open) return
  const d = $('#drop')
  d.textContent = t(
    'Drop images with an optional TXT, or open a project',
    '拖入插图和一份 TXT，或单独打开工程',
  )
  d.hidden = false
  clearTimeout(dragTimer)
  dragTimer = setTimeout(() => (d.hidden = true), 230)
})
document.addEventListener('drop', (e) => {
  e.preventDefault()
  $('#drop').hidden = true
  const a = Array.from(e.dataTransfer.files)
  if (!a.length || modal.open) return
  if (a.length === 1 && /\.txt$/i.test(a[0].name)) openText(a[0])
  else if (a.length === 1 && /\.(panelleaf|json)$/i.test(a[0].name)) openProject(a[0])
  else addFiles(a)
})
window.addEventListener('resize', () => {
  cancelAnimationFrame(resize)
  resize = requestAnimationFrame(paint)
})
demo()
render()
