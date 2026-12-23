'use strict'
// Project data is a small allowlist. Imported JSON never sets HTML or CSS.
const Leaf = (() => {
  const maxPages = 120,
    maxImages = 96 * 1024 * 1024,
    maxText = 400000,
    maxPixels = 48000000
  const defaults = () => ({ size: 4.3, place: 'bottom', align: 'center', font: 'serif' })
  const palette = ['#ffadc8', '#16191b', '#99f4d0', '#ffe5a2', '#c1d8ff', '#f5d0ff']
  const cleanColor = (c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)
  const blank = (title = '') => ({
    format: 'PanelLeaf',
    version: 1,
    title,
    style: defaults(),
    colors: {},
    pages: [],
  })
  const page = (src, w, h, text = '') => ({ src, w, h, text, checked: false })
  function style(raw = {}) {
    const s = defaults(),
      x = raw || {}
    if (Number.isFinite(x.size)) s.size = Math.min(8, Math.max(2.4, x.size))
    if (['top', 'middle', 'bottom', 'below'].includes(x.place)) s.place = x.place
    if (['left', 'center', 'right'].includes(x.align)) s.align = x.align
    if (['sans', 'serif'].includes(x.font)) s.font = x.font
    return s
  }
  function imageBytes(src) {
    if (typeof src !== 'string' || src.length > Math.ceil((maxImages * 4) / 3) + 40) throw Error('images')
    const prefix = /^data:image\/(png|jpeg|webp);base64,/.exec(src)
    if (!prefix) throw Error('format')
    const data = src.slice(prefix[0].length)
    if (
      !data.length ||
      data.length % 4 ||
      /[^A-Za-z0-9+/=]/.test(data) ||
      (data.indexOf('=') >= 0 && data.indexOf('=') < data.length - 2)
    )
      throw Error('format')
    const header = atob(data.slice(0, 24))
    if (!(
      (prefix[1] === 'png' && header.startsWith('\x89PNG\r\n\x1a\n')) ||
      (prefix[1] === 'jpeg' && header.startsWith('\xff\xd8\xff')) ||
      (prefix[1] === 'webp' && header.startsWith('RIFF') && header.slice(8, 12) === 'WEBP')
    ))
      throw Error('format')
    return (data.length * 3) / 4 - (data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0)
  }
  function read(obj) {
    if (obj?.format !== 'PanelLeaf' || obj.version !== 1 || !Array.isArray(obj.pages) || !obj.pages.length)
      throw Error('project')
    if (obj.pages.length > maxPages) throw Error('pages')
    const book = blank(typeof obj.title === 'string' ? obj.title.slice(0, 100) : '')
    book.style = style(obj.style)
    if (obj.colors && typeof obj.colors === 'object')
      for (const [key, value] of Object.entries(obj.colors)) {
        if ((key === 'base' || /^voice:.{1,28}$/u.test(key)) && cleanColor(value)) book.colors[key] = value
      }
    let bytes = 0,
      chars = 0
    for (const row of obj.pages) {
      if (!row || typeof row.text !== 'string') throw Error('project')
      bytes += imageBytes(row.src)
      chars += row.text.length
      if (bytes > maxImages) throw Error('images')
      if (chars > maxText) throw Error('text')
      if (
        !Number.isSafeInteger(row.w) ||
        !Number.isSafeInteger(row.h) ||
        row.w <= 0 ||
        row.h <= 0 ||
        row.w * row.h > maxPixels
      )
        throw Error('pixels')
      book.pages.push({ ...page(row.src, row.w, row.h, row.text), checked: row.checked === true })
    }
    return book
  }
  function natural(files) {
    const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })
    return Array.from(files).sort((a, b) => collator.compare(a.name, b.name))
  }
  // A line prefix assigns a speaker without deleting or rewriting the prefix.
  function lines(text) {
    return text
      .replace(/\r\n?/g, '\n')
      .split('\n')
      .map((line) => {
        const label = /^\s*([\p{L}\p{N}_·][\p{L}\p{N}_· .'-]{0,24})[：:](?!\/\/)/u.exec(line)?.[1]?.trim()
        return { key: label ? 'voice:' + label : 'base', line }
      })
  }
  function voices(pages) {
    const keys = new Set(['base'])
    for (const p of pages) for (const { key } of lines(p.text)) keys.add(key)
    return [...keys]
  }
  function fillColors(book) {
    const keys = voices(book.pages)
    const colors = { base: book.colors.base || '#fff8e9' }
    for (let i = 1; i < keys.length; i++)
      colors[keys[i]] = book.colors[keys[i]] || palette[(i - 1) % palette.length]
    book.colors = colors
    return keys
  }
  const normalize = (s) => s.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  function decodeStory(buffer) {
    const bytes = new Uint8Array(buffer)
    const decode = (encoding) => ({
      encoding,
      text: new TextDecoder(encoding, { fatal: true }).decode(bytes),
    })
    if (bytes[0] === 255 && bytes[1] === 254) return decode('UTF-16LE')
    if (bytes[0] === 254 && bytes[1] === 255) return decode('UTF-16BE')
    if (bytes[0] === 239 && bytes[1] === 187 && bytes[2] === 191) return decode('UTF-8')
    try {
      return decode('UTF-8')
    } catch {
      return decode('GB18030')
    }
  }
  function breakpoints(text, re) {
    const ends = []
    for (const m of text.matchAll(re)) ends.push(m.index + m[0].length)
    if (ends.at(-1) !== text.length) ends.push(text.length)
    return ends
  }
  // Every cut is a slice of the same string. A whole sentence stays together
  // even if that leaves an extra illustration without a caption.
  function distribute(raw, n, mode = 'balanced') {
    if (!Number.isInteger(n) || n < 1 || n > maxPages) throw Error('pages')
    const text = normalize(raw)
    if (text.length > maxText) throw Error('text')
    if (!text.trim()) throw Error('empty')
    let ends = breakpoints(text, /\n(?:[ \t]*\n)*/g)
    if (mode !== 'lines' && ends.length < n)
      ends = breakpoints(text, /(?:[。！？!?]+|\.{1,3}(?=["'”’)\s]|$)|\n+)["'”’）】」』]*[ \t\n]*/gu)
    const out = []
    let cursor = 0,
      pos = 0
    for (let i = 0; i < n; i++) {
      const left = n - i
      if (cursor === text.length) {
        out.push('')
        continue
      }
      if (left === 1) {
        out.push(text.slice(cursor))
        break
      }
      let next = pos
      if (mode !== 'lines' && ends.length - pos > left) {
        const goal = cursor + (text.length - cursor) / left
        const last = ends.length - left
        while (next < last && Math.abs(ends[next + 1] - goal) < Math.abs(ends[next] - goal)) next++
      }
      out.push(text.slice(cursor, ends[next]))
      cursor = ends[next]
      pos = next + 1
    }
    return out
  }
  function move(book, from, to, artOnly = false) {
    const a = book.pages
    if (!a[from] || !a[to] || from === to) return false
    if (artOnly) {
      for (const key of ['src', 'w', 'h']) [a[from][key], a[to][key]] = [a[to][key], a[from][key]]
      a[from].checked = a[to].checked = false
    } else a.splice(to, 0, a.splice(from, 1)[0])
    return true
  }
  function clone(book) {
    return {
      ...book,
      style: { ...book.style },
      colors: { ...book.colors },
      pages: book.pages.map((p) => ({ ...p })),
    }
  }
  return {
    blank,
    page,
    read,
    style,
    lines,
    voices,
    fillColors,
    distribute,
    natural,
    cleanColor,
    imageBytes,
    decodeStory,
    normalize,
    move,
    clone,
    maxPages,
    maxImages,
    maxText,
    maxPixels,
  }
})()
if (typeof module !== 'undefined') module.exports = Leaf
