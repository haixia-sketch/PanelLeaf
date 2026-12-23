'use strict'
// Work only on the copy for export. Copy compressed image data verbatim.
// This removes common metadata. Color profiles and the visible pixels remain.
const PictureData = (() => {
  const fail = () => {
    throw Error('metadata')
  }
  const bytes = (...values) => Uint8Array.of(...values)
  const ascii = (src, offset, length) => String.fromCharCode(...src.subarray(offset, offset + length))
  function join(parts) {
    const out = new Uint8Array(parts.reduce((size, item) => size + item.length, 0))
    let at = 0
    for (const item of parts) {
      out.set(item, at)
      at += item.length
    }
    return out
  }
  function view(src) {
    return new DataView(src.buffer, src.byteOffset, src.byteLength)
  }
  function word(value, le = false) {
    const buf = bytes(0, 0, 0, 0)
    view(buf).setUint32(0, value, le)
    return buf
  }

  // Only the first IFD's single SHORT orientation is carried forward. Do
  // not copy thumbnails, GPS entries, comments, camera IDs or old offsets.
  function orientation(src) {
    if (ascii(src, 0, 6) === 'Exif\0\0') src = src.subarray(6)
    if (src.length < 10) return 1
    const order = ascii(src, 0, 2)
    if (order !== 'II' && order !== 'MM') return 1
    const le = order === 'II',
      v = view(src)
    if (v.getUint16(2, le) !== 42) return 1
    const first = v.getUint32(4, le)
    if (first < 8 || first > src.length - 2) return 1
    const n = v.getUint16(first, le)
    for (let i = 0; i < n; i++) {
      const p = first + 2 + i * 12
      if (p + 12 > src.length) break
      if (v.getUint16(p, le) === 0x0112 && v.getUint16(p + 2, le) === 3 && v.getUint32(p + 4, le) === 1) {
        const value = v.getUint16(p + 8, le)
        if (value >= 1 && value <= 8) return value
      }
    }
    return 1
  }
  function minimalExif(value) {
    return bytes(0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, value, 0, 0, 0, 0, 0, 0)
  }
  function png(src) {
    const kept = new Set([
      'IHDR',
      'PLTE',
      'IDAT',
      'IEND',
      'tRNS',
      'sBIT',
      'gAMA',
      'cHRM',
      'sRGB',
      'iCCP',
      'cICP',
      'mDCV',
      'cLLI',
      'bKGD',
      'acTL',
      'fcTL',
      'fdAT',
    ])
    const parts = [src.subarray(0, 8)],
      v = view(src)
    let hasImage = false
    for (let p = 8; p + 12 <= src.length;) {
      const size = v.getUint32(p),
        type = ascii(src, p + 4, 4),
        end = p + 12 + size
      if (end > src.length || (p === 8 && type !== 'IHDR')) fail()
      if (kept.has(type)) parts.push(src.subarray(p, end))
      else if (type === 'eXIf') {
        const angle = orientation(src.subarray(p + 8, end - 4))
        if (angle !== 1) {
          const exif = minimalExif(angle)
          const chunk = join([src.subarray(p + 4, p + 8), exif])
          // PNG requires a CRC over the new chunk type and data.
          let crc = 0xffffffff
          for (const b of chunk) {
            crc ^= b
            for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
          }
          parts.push(word(exif.length), chunk, word(~crc))
        }
      } else if (/^[A-Z]/.test(type)) fail()
      if (type === 'IDAT') hasImage = true
      if (type === 'IEND') {
        if (!hasImage || size !== 0) fail()
        return join(parts)
      }
      p = end
    }
    fail()
  }
  function jpeg(src) {
    const parts = [src.subarray(0, 2)],
      v = view(src)
    let p = 2,
      hasScan = false
    while (p < src.length) {
      const from = p
      if (src[p++] !== 0xff) fail()
      while (src[p] === 0xff) p++
      if (p >= src.length) fail()
      const code = src[p++]
      if (code === 0xd9) {
        if (!hasScan) fail()
        parts.push(src.subarray(from, p))
        return join(parts)
      }
      if (code === 0x01 || (code >= 0xd0 && code <= 0xd7)) {
        parts.push(src.subarray(from, p))
        continue
      }
      if (code === 0 || code === 0xd8 || p + 2 > src.length) fail()
      const size = v.getUint16(p),
        end = p + size
      if (size < 2 || end > src.length) fail()
      const payload = src.subarray(p + 2, end)
      if (code === 0xe1 && ascii(payload, 0, 6) === 'Exif\0\0') {
        const angle = orientation(payload)
        if (angle !== 1) parts.push(bytes(255, 0xe1, 0, 34), payload.subarray(0, 6), minimalExif(angle))
      } else if (code === 0xe0 && payload.length >= 14 && ascii(payload, 0, 5) === 'JFIF\0') {
        parts.push(bytes(255, 0xe0, 0, 16), payload.subarray(0, 12), bytes(0, 0))
      } else if (code === 0xe2 && ascii(payload, 0, 12) === 'ICC_PROFILE\0') {
        parts.push(src.subarray(from, end))
      } else if (code === 0xee && payload.length === 12 && ascii(payload, 0, 5) === 'Adobe') {
        parts.push(src.subarray(from, end))
      } else if (code !== 0xfe && (code < 0xe0 || code > 0xef)) {
        parts.push(src.subarray(from, end))
      }
      p = end
      if (code !== 0xda) continue
      hasScan = true
      // Scan data may contain stuffed FF bytes or restart markers. Resume
      // segment processing between scans, including progressive JPEGs.
      while (p < src.length) {
        const mark = src.indexOf(255, p)
        if (mark < 0) fail()
        p = mark + 1
        while (src[p] === 255) p++
        if (src[p] === 0 || (src[p] >= 0xd0 && src[p] <= 0xd7)) {
          p++
          continue
        }
        parts.push(src.subarray(end, mark))
        p = mark
        break
      }
    }
    fail()
  }
  function webp(src) {
    const keep = new Set(['VP8 ', 'VP8L', 'ALPH', 'ICCP', 'ANIM', 'ANMF'])
    const parts = [src.subarray(0, 4), word(0), src.subarray(8, 12)],
      v = view(src)
    const finish = v.getUint32(4, true) + 8
    if (finish > src.length) fail()
    let header,
      hasImage = false,
      hasOrientation = false
    for (let p = 12; p < finish;) {
      if (p + 8 > finish) fail()
      const name = ascii(src, p, 4),
        size = v.getUint32(p + 4, true),
        end = p + 8 + size
      if (end + (size & 1) > finish) fail()
      if (name === 'VP8X') {
        if (size !== 10 || header) fail()
        header = Uint8Array.from(src.subarray(p, end))
        header[8] &= ~0x0c
        parts.push(header)
      } else if (name === 'EXIF') {
        const angle = orientation(src.subarray(p + 8, end))
        if (angle !== 1 && !hasOrientation && header) {
          const exif = minimalExif(angle)
          parts.push(src.subarray(p, p + 4), word(exif.length, true), exif)
          hasOrientation = true
          header[8] |= 0x08
        }
      } else if (keep.has(name)) {
        if (name === 'VP8 ' || name === 'VP8L' || name === 'ANMF') hasImage = true
        parts.push(src.subarray(p, end))
        if (size & 1) parts.push(bytes(0))
      }
      p = end + (size & 1)
    }
    if (!hasImage) fail()
    const out = join(parts)
    view(out).setUint32(4, out.length - 8, true)
    return out
  }
  function clean(src) {
    const core = typeof module !== 'undefined' ? require('./core.js') : Leaf
    const type = core.imageType(src)
    if (type === 'image/png') return png(src)
    if (type === 'image/jpeg') return jpeg(src)
    if (type === 'image/webp') return webp(src)
    fail()
  }
  async function copyForReader(book, validate, progress) {
    const done = new Map(),
      pages = []
    for (const page of book.pages) {
      if (!done.has(page.src)) {
        const input = page.src.slice(page.src.indexOf(',') + 1)
        const data = Uint8Array.fromBase64
          ? Uint8Array.fromBase64(input)
          : Uint8Array.from(atob(input), (c) => c.charCodeAt(0))
        const cleaned = clean(data)
        const raw = await new Promise((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => resolve(reader.result)
          reader.onerror = () => reject(Error('metadata'))
          reader.readAsDataURL(new Blob([cleaned], { type: Leaf.imageType(cleaned) }))
        })
        const checked = await validate(raw)
        if (checked.w !== page.w || checked.h !== page.h) fail()
        done.set(page.src, raw)
      }
      pages.push({ ...page, src: done.get(page.src) })
      progress(pages.length)
    }
    return { ...book, pages }
  }
  return { clean, orientation, copyForReader }
})()
if (typeof module !== 'undefined') module.exports = PictureData
