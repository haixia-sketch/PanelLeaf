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
    narrators: [],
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
  function imageType(bytes) {
    const h = String.fromCharCode(...bytes.subarray(0, 12))
    if (h.startsWith('\x89PNG\r\n\x1a\n')) return 'image/png'
    if (h.startsWith('\xff\xd8\xff')) return 'image/jpeg'
    if (h.startsWith('RIFF') && h.slice(8, 12) === 'WEBP') return 'image/webp'
    throw Error('format')
  }
  function byteLength(src) {
    return (
      ((src.length - src.indexOf(',') - 1) * 3) / 4 - (src.endsWith('==') ? 2 : src.endsWith('=') ? 1 : 0)
    )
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
    const header = Uint8Array.from(atob(data.slice(0, 24)), (c) => c.charCodeAt(0))
    if (imageType(header) !== 'image/' + prefix[1]) throw Error('format')
    return byteLength(src)
  }
  function read(obj) {
    if (obj?.format !== 'PanelLeaf' || obj.version !== 1 || !Array.isArray(obj.pages) || !obj.pages.length)
      throw Error('project')
    if (obj.pages.length > maxPages) throw Error('pages')
    const book = blank(typeof obj.title === 'string' ? obj.title.slice(0, 100) : '')
    if (obj.sampleTitle === true) book.sampleTitle = true
    if (['balanced', 'lines'].includes(obj.pendingMode)) book.pendingMode = obj.pendingMode
    const voiceKey = (key) => typeof key === 'string' && /^voice:.{1,28}$/u.test(key)
    if (Array.isArray(obj.narrators)) book.narrators = [...new Set(obj.narrators.filter(voiceKey))]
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
      const item = { ...page(row.src, row.w, row.h, row.text), checked: row.checked === true }
      if (row.sampleArt === true) item.sampleArt = true
      if (row.sampleText === true) item.sampleText = true
      if (voiceKey(row.continuation)) item.continuation = row.continuation
      book.pages.push(item)
    }
    return book
  }
  function natural(files) {
    const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })
    return Array.from(files).sort((a, b) => collator.compare(a.name, b.name))
  }
  // A line prefix assigns a speaker without deleting or rewriting the prefix.
  function lines(text, continuation = 'base') {
    return text
      .replace(/\r\n?/g, '\n')
      .split('\n')
      .map((line, i) => {
        const label = /^\s*([\p{L}\p{N}_·][\p{L}\p{N}_· .'-]{0,24})[：:](?!\/\/|[0-9０-９])/u
          .exec(line)?.[1]
          ?.trim()
        const heading =
          /^(?:(?:chapter|section|part|scene|act)\s+(?:\d+|[ivxlcdm]+)|第[零一二三四五六七八九十百千万两\d]+[章节回幕卷])$/i.test(
            label || '',
          )
        return {
          key: label && !heading ? 'voice:' + label : i === 0 && !heading ? continuation : 'base',
          line,
        }
      })
  }
  function voices(pages) {
    const keys = new Set(['base'])
    for (const p of pages) for (const { key } of lines(p.text, p.continuation)) keys.add(key)
    return [...keys]
  }
  function fillColors(book) {
    // A continued line may outlive the page it came from. Never keep a
    // removed speaker name in the project or the exported palette.
    for (let i = 0; i < book.pages.length; i++) {
      const p = book.pages[i]
      if (!p.continuation) continue
      const previous = i ? tailSpeaker(book.pages[i - 1]) : ''
      if (!previous || previous !== p.continuation || !p.text || lines(p.text)[0].key !== 'base')
        delete p.continuation
    }
    const keys = voices(book.pages)
    const colors = { base: book.colors.base || '#fff8e9' }
    for (let i = 1; i < keys.length; i++)
      colors[keys[i]] = book.colors[keys[i]] || palette[(i - 1) % palette.length]
    book.colors = colors
    book.narrators = (book.narrators || []).filter((k) => Object.hasOwn(colors, k))
    return keys
  }
  function displayedColors(book) {
    const colors = { ...book.colors }
    for (const key of book.narrators || []) colors[key] = colors.base
    return colors
  }
  // Keep offsets in the original strings. Even 400,000 matches only need
  // one array of numbers per page. The UI builds excerpts on demand.
  function findText(book, query, { first = 0, last = book.pages.length - 1, unchecked, speakers } = {}) {
    const result = { query, speakers, count: 0, pages: [], length: 0 }
    if (!query || /[\r\n]/.test(query)) return result
    for (const [index, page] of book.pages.entries()) {
      const text = page.text
      result.length += text.length
      if (index < first || index > last || (unchecked && page.checked)) continue
      const offsets = []
      if (speakers) {
        for (const m of text.matchAll(/[^\r\n]+/g)) {
          // Reuse the editor's own label rules, including chapter exclusions.
          if (m[0].includes(query) && lines(m[0])[0].key === 'voice:' + query)
            offsets.push(m.index + m[0].indexOf(query))
        }
      } else {
        for (let at = text.indexOf(query); at !== -1; at = text.indexOf(query, at + query.length))
          offsets.push(at)
      }
      if (offsets.length) {
        result.pages.push({ index, text, offsets, start: result.count })
        result.count += offsets.length
      }
    }
    return result
  }
  function replacementError(result, value, count = result.count) {
    if (!value || value === result.query || !count) return 'empty'
    if (/[\r\n]/.test(value) || (result.speakers && lines(value + ': ')[0].key !== 'voice:' + value))
      return 'label'
    if (result.length + count * (value.length - result.query.length) > maxText) return 'text'
    return ''
  }
  // Carry custom colors and narration settings to new labels. If a name
  // already exists, the destination's own settings always win.
  function inheritVoices(book, before, after) {
    if (!/[：:]/.test(before)) return
    const oldLines = lines(before)
    for (const [i, { key }] of lines(after).entries()) {
      const old = oldLines[i].key
      if (old === 'base' || key === 'base' || book.colors[key] || !book.colors[old]) continue
      book.colors[key] = book.colors[old]
      if (book.narrators.includes(old)) book.narrators.push(key)
    }
  }
  function replaceText(book, result, value, occurrence = null) {
    const one = occurrence !== null
    if (one && (!Number.isInteger(occurrence) || occurrence < 0 || occurrence >= result.count))
      throw Error('match')
    const problem = replacementError(result, value, one ? 1 : result.count)
    if (problem) throw Error(problem)
    const next = clone(book)
    for (const { index, text, start, offsets } of result.pages) {
      if (one && (occurrence < start || occurrence >= start + offsets.length)) continue
      const page = next.pages[index]
      if (page?.text !== text) throw Error('match')
      const pieces = []
      let cursor = 0
      for (const at of one ? [offsets[occurrence - start]] : offsets) {
        pieces.push(text.slice(cursor, at), value)
        cursor = at + result.query.length
      }
      page.text = pieces.join('') + text.slice(cursor)
      page.checked = false
      delete page.sampleText
      inheritVoices(next, text, page.text)
    }
    // A renamed speaker can continue across several page breaks, including
    // pages beyond the search range. Only relink existing continuations.
    next.pages.forEach((page, i) => {
      if (!page.continuation) return
      const key = i && page.text && lines(page.text)[0].key === 'base' && tailSpeaker(next.pages[i - 1])
      if (key === page.continuation) return
      if (key) page.continuation = key
      else delete page.continuation
      page.checked = false
    })
    fillColors(next)
    return next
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
    for (const m of text.matchAll(re)) {
      if (
        m[0][0] === '.' &&
        /\b(?:dr|mr|mrs|ms|prof|sr|jr|st)$/i.test(text.slice(Math.max(0, m.index - 8), m.index))
      )
        continue
      ends.push(m.index + m[0].length)
    }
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
  function tailSpeaker(p) {
    if (!p.text || /[\r\n]$/.test(p.text)) return ''
    const key = lines(p.text, p.continuation).at(-1).key
    return key === 'base' ? '' : key
  }
  function caption(pages, parts) {
    let carry = ''
    pages.forEach((p, i) => {
      p.text = parts[i] || ''
      p.checked = false
      delete p.sampleText
      delete p.continuation
      if (carry && p.text && lines(p.text)[0].key === 'base') p.continuation = carry
      carry = tailSpeaker(p)
    })
  }
  function allSampleArt(book) {
    return book.pages.length > 0 && book.pages.every((p) => p.sampleArt === true)
  }
  function addArt(current, incoming, title, fresh = false, script = '') {
    const placeholders = allSampleArt(current)
    const book = placeholders || fresh ? blank(title) : clone(current)
    if (placeholders) {
      if (!current.sampleTitle) book.title = current.title
      book.style = { ...current.style }
      book.colors = { ...current.colors }
      book.narrators = [...(current.narrators || [])]
      // Keep imported text byte-for-byte after newline normalization. For
      // individually edited captions, keep page boundaries where possible.
      if (!script) {
        const written = current.pages.filter((p) => !p.sampleText)
        if (current.pendingMode) {
          const text = written.map((p) => p.text).join('')
          if (text.trim()) caption(incoming, distribute(text, incoming.length, current.pendingMode))
        } else {
          written.forEach((p, i) => {
            const dest = incoming[Math.min(i, incoming.length - 1)]
            dest.text += p.text
            if (p.continuation && i < incoming.length) dest.continuation = p.continuation
          })
        }
      }
    }
    if (script) caption(incoming, distribute(script, incoming.length))
    book.pages.push(...incoming)
    if (book.pages.reduce((sum, p) => sum + p.text.length, 0) > maxText) throw Error('text')
    return book
  }
  function move(book, from, to, artOnly = false) {
    const a = book.pages
    if (!a[from] || !a[to] || from === to) return false
    if (artOnly) {
      for (const key of ['src', 'w', 'h']) [a[from][key], a[to][key]] = [a[to][key], a[from][key]]
      const one = a[from].sampleArt,
        two = a[to].sampleArt
      if (two) a[from].sampleArt = true
      else delete a[from].sampleArt
      if (one) a[to].sampleArt = true
      else delete a[to].sampleArt
      a[from].checked = a[to].checked = false
    } else a.splice(to, 0, a.splice(from, 1)[0])
    return true
  }
  function clone(book) {
    return {
      ...book,
      style: { ...book.style },
      colors: { ...book.colors },
      narrators: [...(book.narrators || [])],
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
    displayedColors,
    findText,
    replacementError,
    replaceText,
    allSampleArt,
    addArt,
    caption,
    tailSpeaker,
    imageType,
    byteLength,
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
