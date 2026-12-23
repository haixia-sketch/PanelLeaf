// Small synthetic metadata records, never files from a photo library.
const { crc32 } = require('node:zlib')
const note = 'synthetic-marker-45193'
function u32(n, le = false) {
  const b = Buffer.alloc(4)
  if (le) b.writeUInt32LE(n)
  else b.writeUInt32BE(n)
  return b
}
function pngChunk(type, data) {
  const inner = Buffer.concat([Buffer.from(type), data])
  return Buffer.concat([u32(data.length), inner, u32(crc32(inner))])
}
function exif(rotation = 6) {
  // A little-endian orientation value with a fake camera string after the IFD.
  return Buffer.concat([
    Buffer.from('Exif\0\0II'),
    Buffer.from([42, 0, 8, 0, 0, 0, 1, 0, 18, 1, 3, 0, 1, 0, 0, 0, rotation, 0, 0, 0, 0, 0, 0, 0]),
    Buffer.from(note),
  ])
}
function jpgSegment(marker, data) {
  const header = Buffer.from([255, marker, 0, 0])
  header.writeUInt16BE(data.length + 2, 2)
  return Buffer.concat([header, data])
}
function webpChunk(name, data) {
  return Buffer.concat([Buffer.from(name), u32(data.length, true), data, Buffer.alloc(data.length & 1)])
}
function pngWithPrompt(png) {
  return Buffer.concat([
    png.subarray(0, 33),
    pngChunk('tEXt', Buffer.from('prompt\0' + note)),
    pngChunk('iTXt', Buffer.from('workflow\0\0\0\0\0' + note)),
    png.subarray(33),
  ])
}
function jpgWithExif(jpg, angle = 6) {
  return Buffer.concat([
    jpg.subarray(0, 2),
    jpgSegment(225, exif(angle)),
    jpgSegment(225, Buffer.from('http://ns.adobe.com/xap/1.0/\0' + note)),
    jpgSegment(254, Buffer.from(note)),
    jpg.subarray(2),
  ])
}
function webpWithNote(webp, w, h) {
  const chunks = Buffer.from(webp.subarray(12))
  let extended = Buffer.alloc(0)
  if (chunks.toString('ascii', 0, 4) === 'VP8X') chunks[8] |= 0x04
  else {
    const header = Buffer.alloc(10)
    header[0] = 0x04
    header.writeUIntLE(w - 1, 4, 3)
    header.writeUIntLE(h - 1, 7, 3)
    extended = webpChunk('VP8X', header)
  }
  const body = Buffer.concat([Buffer.from('WEBP'), extended, chunks, webpChunk('XMP ', Buffer.from(note))])
  return Buffer.concat([Buffer.from('RIFF'), u32(body.length, true), body])
}
module.exports = { note, exif, pngChunk, jpgSegment, webpChunk, pngWithPrompt, jpgWithExif, webpWithNote }
