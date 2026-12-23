const test = require('node:test')
const assert = require('node:assert/strict')
const Leaf = require('../web/core.js')
const { readerHTML } = require('../web/reader.js')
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
