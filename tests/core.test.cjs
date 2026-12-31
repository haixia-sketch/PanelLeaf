const test = require('node:test')
const assert = require('node:assert/strict')
const Leaf = require('../web/core.js')
const { readerHTML } = require('../web/reader.js')
const { clean, orientation } = require('../web/metadata.js')
const fixtures = require('./image-fixtures.cjs')
// A tiny PNG. Decodability and dimensions also get checked by the editor.
const image =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
const sample = () => ({
  ...Leaf.blank('A story'),
  pages: [Leaf.page(image, 1, 1, 'Mira: Hello!'), Leaf.page(image, 1, 1, 'Finn: Hello.')],
})
test('numeric ordering preserves the input and handles Unicode', () => {
  const names = ['图10.png', '图2.png', '图1.png'].map((name) => ({ name }))
  assert.deepEqual(
    Leaf.natural(names).map((n) => n.name),
    ['图1.png', '图2.png', '图10.png'],
  )
  assert.equal(names[0].name, '图10.png')
})
test('TXT files use byte order marks and fall back to GB18030 for legacy Chinese text', () => {
  const story = '海边。🍃\r\n第二页'
  const data = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)
  for (const [encoding, source] of [
    ['UTF-8', Buffer.from(story)],
    ['UTF-8', Buffer.from('\uFEFF' + story)],
    ['UTF-16LE', Buffer.from('\uFEFF' + story, 'utf16le')],
    ['UTF-16BE', Buffer.from('\uFEFF' + story, 'utf16le').swap16()],
  ]) {
    assert.deepEqual(Leaf.decodeStory(data(source)), { encoding, text: story })
  }
  assert.deepEqual(Leaf.decodeStory(Uint8Array.of(0xd6, 0xd0, 0xce, 0xc4).buffer), {
    encoding: 'GB18030',
    text: '中文',
  })
  assert.throws(() => Leaf.decodeStory(Uint8Array.of(0xff, 0xfe, 0x4e).buffer))
})
test('both published scripts split into the five illustrated scenes', () => {
  const fs = require('node:fs'),
    path = require('node:path')
  for (const [file, starts] of [
    ['the-last-light.txt', ['At low tide', 'As the boat', 'Night covered', 'A third beam', 'At dawn']],
    ['最后一束灯光.txt', ['退潮时', '纸船漂进', '夜色漫过', '第三道光', '天亮时']],
  ]) {
    const text = fs.readFileSync(path.join(__dirname, '../examples', file), 'utf8')
    const pages = Leaf.distribute(text, 5)
    assert.equal(pages.join(''), Leaf.normalize(text))
    starts.forEach((s, i) => assert(pages[i].startsWith(s), s))
  }
})
test('Chinese and English punctuation never cause text loss', () => {
  const texts = [
    '\ufeff第一幕。第二幕！三？\r\n\r\n  阿雪：好。\r结尾',
    ' A sentence. A second?! “Third.”\n\n Done.  ',
    '爱🍃。\n\nMira: What time is it?\nFinn: Noon.',
    'One long line with no obvious sentence breaks',
    '\n  Hello?!  \n\n',
  ]
  for (const mode of ['lines', 'balanced'])
    for (const text of texts)
      for (const n of [1, 2, 3, 4, 5, 15, 120]) {
        const parts = Leaf.distribute(text, n, mode)
        assert.equal(parts.length, n)
        assert.equal(parts.join(''), Leaf.normalize(text))
      }
  assert.deepEqual(Leaf.distribute('上。下。', 3), ['上。', '下。', ''])
  assert.deepEqual(Leaf.distribute('A\nB\nC', 2, 'lines'), ['A\n', 'B\nC'])
})
test('deterministic randomized text distribution, punctuation and blank lines', () => {
  let seed = 1224
  const random = (n) => {
    seed = (Math.imul(1103515245, seed) + 12345) >>> 0
    return seed % n
  }
  const choices = ['\n', '\r\n', '。', '？', '吧', '？！', 'a', ' ', '. ', '…', '🍃', '”', '  \n\n', '!']
  for (let i = 0; i < 500; i++) {
    const story =
      '始' + Array.from({ length: 1 + random(220) }, () => choices[random(choices.length)]).join('') + '终'
    const n = random(Leaf.maxPages) + 1
    const out = Leaf.distribute(story, n)
    assert.equal(out.join(''), Leaf.normalize(story))
    assert.equal(out.length, n)
  }
})
test('speakers, punctuation, names and narration are kept literal', () => {
  const raw = '米拉：海风。\nJohn Gray: Let’s go.\nhttps://example.org\nNarration'
  assert.deepEqual(
    Leaf.lines(raw).map((x) => x.key),
    ['voice:米拉', 'voice:John Gray', 'base', 'base'],
  )
  assert.equal(
    Leaf.lines(raw)
      .map((x) => x.line)
      .join('\n'),
    raw,
  )
  const b = sample()
  Leaf.fillColors(b)
  assert.notEqual(b.colors['voice:Mira'], b.colors['voice:Finn'])
  b.colors['voice:Mira'] = '#123456'
  b.pages.reverse()
  Leaf.fillColors(b)
  assert.equal(b.colors['voice:Mira'], '#123456')
})
test('adding art after TXT replaces sample pages, never the custom title or text', () => {
  const demo = () => ({
    ...Leaf.blank('Sample'),
    sampleTitle: true,
    pages: Array.from({ length: 5 }, () => ({
      ...Leaf.page(image, 1, 1, 'Demo words'),
      sampleArt: true,
      sampleText: true,
    })),
  })
  const incoming = (n = 3) => Array.from({ length: n }, () => Leaf.page(image, 1, 1))
  const text = '一只纸船。\nMira: Hello!\n最后一页。'
  for (const edited of [false, true]) {
    for (const mode of ['balanced', 'lines']) {
      const start = demo()
      if (edited) {
        delete start.sampleTitle
        start.title = 'My own title'
      }
      start.pendingMode = mode
      Leaf.caption(start.pages, Leaf.distribute(text, 5, mode))
      const disk = Leaf.read(JSON.parse(JSON.stringify(start)))
      assert(Leaf.allSampleArt(disk))
      const next = Leaf.addArt(disk, incoming(), 'Untitled')
      assert.equal(next.pages.length, 3)
      assert.equal(next.title, edited ? 'My own title' : 'Untitled')
      assert.deepEqual(
        next.pages.map((p) => p.text.trim()),
        text.split('\n'),
      )
      assert(!next.pages.some((p) => p.sampleArt))
      const after = Leaf.addArt(next, incoming(1), 'Untitled')
      assert.equal(after.pages.length, 4)
      assert.deepEqual(after.pages.slice(0, 3), next.pages)
      assert.deepEqual(disk, start)
    }
  }
  const title = demo()
  delete title.sampleTitle
  title.title = 'Changed'
  const book = Leaf.addArt(title, incoming(), 'Untitled')
  assert.equal(book.title, 'Changed')
  assert(book.pages.every((p) => p.text === ''))
  const together = Leaf.addArt(demo(), incoming(), 'Untitled', false, text)
  assert.equal(together.pages.map((p) => p.text).join(''), text)
  assert.deepEqual(Leaf.addArt(demo(), incoming(), 'Untitled', true, text), together)
})
test('recognize image signatures independently of suffix and count original bytes', () => {
  for (const [hex, mime] of [
    ['89504e470d0a1a0a', 'image/png'],
    ['ffd8ffe0', 'image/jpeg'],
    ['524946461000000057454250', 'image/webp'],
  ]) {
    const data = Buffer.from(hex, 'hex')
    const url = 'data:' + mime + ';base64,' + data.toString('base64')
    assert.equal(Leaf.imageType(data), mime)
    assert.equal(Leaf.imageBytes(url), data.length)
    assert.equal(Leaf.byteLength(url), data.length)
  }
  assert.throws(() => Leaf.imageType(new Uint8Array(12)))
  assert.throws(() => Leaf.imageType(Buffer.from('RIFF....WAVE')))
})
test('separate narration from times and chapter titles, carry one speaker across sentences', () => {
  assert.deepEqual(
    Leaf.lines('At 10:30 the boat left.\nChapter 1: The Sea\n第十章：出发\n米拉：灯亮了。').map((x) => x.key),
    ['base', 'base', 'base', 'voice:米拉'],
  )
  const text = 'Mira: Ask Dr. Owl. Please hurry! Then come back.'
  const parts = Leaf.distribute(text, 3)
  assert.deepEqual(parts, ['Mira: Ask Dr. Owl. ', 'Please hurry! ', 'Then come back.'])
  const b = sample()
  b.pages.push(Leaf.page(image, 1, 1))
  Leaf.caption(b.pages, parts)
  Leaf.fillColors(b)
  assert.deepEqual(
    b.pages.map((p) => Leaf.lines(p.text, p.continuation)[0].key),
    Array(3).fill('voice:Mira'),
  )
  b.narrators = ['voice:Mira']
  assert.equal(Leaf.displayedColors(b)['voice:Mira'], b.colors.base)
  assert.notEqual(b.colors['voice:Mira'], b.colors.base)
  assert.deepEqual(Leaf.read(JSON.parse(JSON.stringify(b))), b)
  const edited = Leaf.clone(b)
  edited.pages[0].text = 'A quiet sea.'
  Leaf.fillColors(edited)
  assert(!edited.pages.some((p) => p.continuation))
  assert(!readerHTML(edited).includes('Mira'))
  Leaf.caption(b.pages, ['Mira: Goodbye.\n', 'Plain narrative.\n', 'Finn: Hi.'])
  assert(!b.pages.some((p) => p.continuation))
  assert(!readerHTML(b, true).includes('sampleArt'))
})
test('find literal text within pages and filter by inclusive range or checkmarks', () => {
  const b = sample()
  b.pages[0].text = 'Mira: Mira, $& or [1]?'
  b.pages[0].checked = true
  b.pages[1].text = 'Mira said hello to mira.'
  b.pages.push(Leaf.page(image, 1, 1, '🍃Mira🍃Mira'))
  const found = Leaf.findText(b, 'Mira')
  assert.equal(found.count, 5)
  assert.deepEqual(
    found.pages.map((row) => [row.index, row.offsets, row.start]),
    [
      [0, [0, 6], 0],
      [1, [0], 2],
      [2, [2, 8], 3],
    ],
  )
  assert.equal(Leaf.findText(b, 'Mira', { first: 1, last: 1 }).count, 1)
  assert.equal(Leaf.findText(b, 'Mira', { unchecked: true }).count, 3)
  assert.equal(Leaf.findText(b, 'Mira', { first: 1, speakers: true }).count, 0)
  assert.equal(Leaf.findText(b, 'mira').count, 1)
  assert.equal(Leaf.findText(b, '🍃').count, 2)
  assert.equal(Leaf.findText(b, '[1]').count, 1)
  assert.equal(Leaf.findText(b, '').count, 0)
  assert.equal(Leaf.findText(b, '?Mira').count, 0)
  assert.equal(Leaf.findText(b, 'A story').count, 0)
  b.pages[1].text = 'Two\nlines'
  assert.equal(Leaf.findText(b, 'Two\nlines').count, 0)
})
test('replace one or all literal occurrences without side effects or recursive matches', () => {
  const b = sample()
  b.pages[0].text = 'aaa 🍃 a'
  b.pages[1].text = 'aa'
  b.pages.forEach((p) => {
    p.checked = true
    p.sampleText = true
  })
  Leaf.fillColors(b)
  const before = Leaf.clone(b)
  const found = Leaf.findText(b, 'aa')
  assert.equal(found.count, 2)
  const one = Leaf.replaceText(b, found, 'baa', 1)
  assert.deepEqual(one.pages[0], b.pages[0])
  assert.equal(one.pages[1].text, 'baa')
  assert.equal(one.pages[1].checked, false)
  assert(!('sampleText' in one.pages[1]))
  const all = Leaf.replaceText(b, found, '$&<>aa')
  assert.deepEqual(
    all.pages.map((p) => p.text),
    ['$&<>aaa 🍃 a', '$&<>aa'],
  )
  assert.deepEqual(
    all.pages.map((p) => p.src),
    b.pages.map((p) => p.src),
  )
  assert.deepEqual(b, before)
  assert.throws(() => Leaf.replaceText(b, found, 'wrong', 2), /match/)
  assert.throws(() => Leaf.replaceText(one, found, 'wrong'), /match/)
  assert.throws(() => Leaf.replaceText(b, found, 'aa'), /empty/)
  assert.throws(() => Leaf.replaceText(b, found, ''), /empty/)
})
test('speaker matches are complete labels only, preserving spacing and line endings', () => {
  const b = sample()
  b.pages[0].text = '米拉在海边。\r\n  米拉 ：米拉！\r米拉: 明天见。'
  b.pages[1].text = '第十章：纸船\n米拉娜：米拉。\nMira:Hi\n10:30'
  const speakers = { speakers: true }
  for (const key of ['第十章', '10', '米', 'Mir']) assert.equal(Leaf.findText(b, key, speakers).count, 0)
  const found = Leaf.findText(b, '米拉', speakers)
  assert.equal(found.count, 2)
  for (const name of ['第十章', ' 米拉', 'Mira:', 'A\nB', 'X'.repeat(26)])
    assert.throws(() => Leaf.replaceText(b, found, name), /label/)
  const edited = Leaf.replaceText(b, found, 'Mira Lee')
  assert.equal(edited.pages[0].text, '米拉在海边。\r\n  Mira Lee ：米拉！\rMira Lee: 明天见。')
  assert.deepEqual(edited.pages[1], b.pages[1])
})
test('renaming a speaker preserves the palette, narration and linked continuations', () => {
  const b = sample()
  b.pages.push(Leaf.page(image, 1, 1), Leaf.page(image, 1, 1))
  Leaf.caption(b.pages, ['Mira: Here. ', 'Carry this. ', 'For me.\n', 'Mira: Again.'])
  Leaf.fillColors(b)
  b.colors['voice:Mira'] = '#aabbcc'
  b.narrators = ['voice:Mira']
  b.pages.forEach((p) => (p.checked = true))
  const found = Leaf.findText(b, 'Mira', { last: 0, speakers: true })
  const split = Leaf.replaceText(b, found, 'Nora')
  assert.equal(split.colors['voice:Nora'], '#aabbcc')
  assert.equal(split.colors['voice:Mira'], '#aabbcc')
  assert.deepEqual(split.narrators, ['voice:Mira', 'voice:Nora'])
  assert.deepEqual(
    split.pages.map((p) => p.checked),
    [false, false, false, true],
  )
  assert.equal(split.pages[1].continuation, 'voice:Nora')
  assert.equal(split.pages[2].continuation, 'voice:Nora')
  assert.equal(b.pages[1].continuation, 'voice:Mira')
  const merged = Leaf.replaceText(split, Leaf.findText(split, 'Mira'), 'Nora')
  assert.deepEqual(merged.narrators, ['voice:Nora'])
  assert(!Object.hasOwn(merged.colors, 'voice:Mira'))
  assert(!readerHTML(merged).includes('Mira'))
  assert.deepEqual(Leaf.read(JSON.parse(JSON.stringify(merged))), merged)
})
test('an existing destination speaker keeps its own color and narration settings', () => {
  const b = sample()
  Leaf.fillColors(b)
  b.narrators = ['voice:Mira']
  const changed = Leaf.replaceText(b, Leaf.findText(b, 'Mira'), 'Finn')
  assert.deepEqual(changed.narrators, [])
  assert.equal(changed.colors['voice:Finn'], b.colors['voice:Finn'])
})
test('a book-size replacement is bounded before allocating expanded strings', () => {
  const b = sample()
  b.pages[0].text = 'a'.repeat(Leaf.maxText - 2)
  b.pages[1].text = 'b'
  const found = Leaf.findText(b, 'a')
  assert.equal(Leaf.replacementError(found, 'aa'), 'text')
  assert.equal(Leaf.replacementError(found, 'aa', 1), '')
  assert.throws(() => Leaf.replaceText(b, found, 'b'.repeat(400000)), /text/)
  const one = Leaf.replaceText(b, found, 'aa', 1)
  assert.equal(one.pages[0].text.length, Leaf.maxText - 1)
  const all = Leaf.replaceText(b, found, 'c')
  assert.equal(all.pages[0].text, 'c'.repeat(Leaf.maxText - 2))
})
test('moving whole pages and swapping only art are distinct operations', () => {
  const b = sample()
  b.pages[1].src = 'second'
  b.pages[0].checked = true
  const old = Leaf.clone(b)
  assert(Leaf.move(b, 0, 1, true))
  assert.equal(b.pages[0].text, old.pages[0].text)
  assert.equal(b.pages[0].src, 'second')
  assert.equal(b.pages[0].checked, false)
  assert(Leaf.move(b, 1, 0))
  assert.equal(b.pages[0].text, old.pages[1].text)
  assert(!Leaf.move(b, 2, 0))
  assert.equal(old.pages[0].src, image)
})
test('valid project round trip, allowed fields and bounds', () => {
  const b = sample()
  b.pages[0].checked = true
  Leaf.fillColors(b)
  assert.deepEqual(Leaf.read(JSON.parse(JSON.stringify(b))), b)
  assert.equal(Leaf.imageBytes(image), Buffer.from(image.split(',')[1], 'base64').length)
  b.style.size = 400
  b.style.font = 'url(bad)'
  b.colors.base = 'url(bad)'
  b.pages[0].filename = 'hidden'
  const out = Leaf.read(b)
  assert.equal(out.style.size, 8)
  assert.equal(out.style.font, 'serif')
  assert(!out.colors.base)
  assert(!out.pages[0].filename)
})
test('external URLs, SVG, malformed metadata and excessive sizes are rejected', () => {
  for (const src of [
    'https://example.org/a.png',
    'data:image/svg+xml;base64,PHN2Zz4=',
    'javascript:foo',
    'data:image/jpeg;base64,YWJjZA==',
    'data:image/png;base64,xx!',
  ]) {
    const b = sample()
    b.pages[0].src = src
    assert.throws(() => Leaf.read(b))
  }
  const b = sample()
  b.pages[0].w = Infinity
  assert.throws(() => Leaf.read(b))
  b.pages[0].w = 1
  b.pages[1].h = 48000001
  assert.throws(() => Leaf.read(b))
  assert.throws(() => Leaf.read({ ...sample(), version: 9 }))
  assert.throws(() => Leaf.distribute('X'.repeat(400001), 2))
  assert.throws(() => Leaf.distribute(' ', 2))
  assert.throws(() => Leaf.distribute('test', 121))
})
test('optional PNG export removes prompt and workflow chunks and leaves the source intact', () => {
  const original = Buffer.from(image.split(',')[1], 'base64')
  const rich = fixtures.pngWithPrompt(original)
  const data = Buffer.concat([rich, Buffer.from(fixtures.note)])
  assert.deepEqual(Buffer.from(clean(data)), original)
  assert(rich.includes(fixtures.note))
  assert.throws(() => clean(rich.subarray(0, rich.length - 1)))
  const rotated = Buffer.concat([
    original.subarray(0, 33),
    fixtures.pngChunk('eXIf', fixtures.exif(8).subarray(6)),
    original.subarray(33),
  ])
  const stripped = Buffer.from(clean(rotated))
  assert(!stripped.includes(fixtures.note))
  assert.equal(orientation(stripped.subarray(41)), 8)
  assert.equal(stripped.readUInt32BE(67), require('node:zlib').crc32(stripped.subarray(37, 67)))
})
test('JPEG segments between scans are cleaned, orientation and entropy data survive', () => {
  const a = Buffer.from([255, 216, 255, 218, 0, 2, 53, 255, 0, 87, 255, 213, 18])
  const b = Buffer.from([255, 218, 0, 2, 15, 255, 217])
  const joined = Buffer.concat([
    a,
    fixtures.jpgSegment(237, Buffer.from(fixtures.note)),
    b,
    Buffer.from(fixtures.note),
  ])
  for (let angle = 1; angle <= 8; angle++) {
    const jpeg = fixtures.jpgWithExif(joined, angle)
    const stripped = Buffer.from(clean(jpeg))
    assert(!stripped.includes(fixtures.note))
    assert.deepEqual(
      stripped.subarray(stripped.indexOf(Buffer.from([255, 218]))),
      Buffer.concat([a.subarray(2), b]),
    )
    if (angle !== 1) assert.equal(orientation(stripped.subarray(6)), angle)
    else assert(!stripped.includes('Exif'))
    assert.deepEqual(Buffer.from(clean(stripped)), stripped)
    assert(jpeg.includes(fixtures.note))
  }
  assert.throws(() => clean(a))
  assert.throws(() => clean(Buffer.from([255, 216, 255, 225, 254, 255])))
  assert.equal(orientation(Buffer.from('49492a00ffffffff0200', 'hex')), 1)
})
test('WebP export removes XMP and updates flags and padded RIFF length', () => {
  const frames = fixtures.webpChunk('VP8 ', Buffer.from([15, 120, 17]))
  const webp = fixtures.webpWithNote(Buffer.concat([Buffer.alloc(12), frames]), 200, 100)
  const out = Buffer.from(clean(webp))
  assert(!out.includes(fixtures.note))
  assert.equal(out.readUInt32LE(4), out.length - 8)
  assert.equal(out[20] & 0x0c, 0)
  assert.equal(webp[20] & 0x04, 4)
  assert.deepEqual(out.subarray(-frames.length), frames)
  assert.throws(() => clean(webp.subarray(0, webp.length - 1)))
  assert.deepEqual(Buffer.from(clean(out)), out)
})
test('standalone reader escapes user data and omits editing metadata', () => {
  const b = sample()
  b.title = '</script><img src=x>'
  b.pages[0].text = '</script><script>alert(1)</script>'
  b.pages[0].checked = true
  const html = readerHTML(b, true)
  assert.equal((html.match(/<\/script>/gi) || []).length, 1)
  assert(!html.includes('<img src=x>'))
  assert(!html.includes('"checked":true'))
  assert(html.includes('\\u003c/script\\u003e'))
  assert(html.includes('lang="zh-CN"'))
  assert(html.includes(image))
})
