'use strict'
// Original, deterministic cut-paper illustrations. No requests or external fonts.
function lighthouseScene(index) {
  const canvas = document.createElement('canvas'),
    w = 1600,
    h = 900
  canvas.width = w
  canvas.height = h
  const g = canvas.getContext('2d')
  let seed = 2718 + index * 117
  const rnd = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const tau = Math.PI * 2
  const palettes = [
    ['#6fa7bc', '#f9b28c', '#ffe4a5', '#faaf7d', '#33667a', '#122f40', '#203949', '#316063', '#f5b060'],
    ['#425f93', '#ea8490', '#ffd292', '#efa194', '#384d78', '#172640', '#252846', '#3a4558', '#f09773'],
    ['#081532', '#2d4c83', '#96b1bf', '#577998', '#193a57', '#0b182f', '#0a1830', '#172d48', '#b4d1d8'],
    ['#18375a', '#6385ad', '#f5c7aa', '#b8798a', '#36577c', '#142644', '#172e4a', '#27415f', '#f4a678'],
    ['#6899af', '#f7ceb1', '#ffedb9', '#ffdb9f', '#559498', '#173e4a', '#214047', '#416458', '#f6bd70'],
  ]
  const [sky, mid, haze, shore, sea, deep, ink, moss, spark] = palettes[index]
  const dark = index === 2 || index === 3,
    horizon = [502, 478, 446, 508, 505][index]
  const sunX = [541, 1105, 1160, 380, 957][index],
    sunY = [305, 422, 205, 294, 325][index]
  function gradient(y1, y2, ...colors) {
    const a = g.createLinearGradient(0, y1, 0, y2)
    colors.forEach((color, i) => a.addColorStop(i / (colors.length - 1), color))
    return a
  }
  function fill(color) {
    g.fillStyle = color
    g.fill()
  }
  function poly(color, points) {
    g.beginPath()
    points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
    g.closePath()
    fill(color)
  }
  function oval(x, y, rx, ry, color) {
    g.beginPath()
    g.ellipse(x, y, rx, ry, 0, 0, tau)
    fill(color)
  }
  function line(c, width, x, y, u, v) {
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(u, v)
    g.lineWidth = width
    g.strokeStyle = c
    g.stroke()
  }
  function glow(x, y, r, a, b) {
    const grad = g.createRadialGradient(x, y, 0, x, y, r)
    grad.addColorStop(0, a)
    grad.addColorStop(1, b)
    oval(x, y, r, r, grad)
  }
  function rect(x, y, xw, yh, c) {
    g.fillStyle = c
    g.fillRect(x, y, xw, yh)
  }
  rect(0, 0, w, horizon + 10, gradient(0, horizon, sky, mid, haze))
  if (dark) {
    for (let i = 0; i < 300; i++) {
      const x = rnd() * w,
        y = rnd() * horizon * 0.88,
        r = rnd() ** 4 * 1.7 + 0.35
      oval(x, y, r, r, '#fffcedab')
      if (r > 1.95) {
        line('#fff8d6a0', 1, x - r * 3, y, x + r * 3, y)
        line('#fff8d6a0', 1, x, y - r * 3, x, y + r * 3)
      }
    }
  }
  glow(sunX, sunY, 410, dark ? '#d4e6ff42' : '#ffe7a780', '#ffefcc00')
  const radius = dark ? 53 : index === 1 ? 122 : 91
  oval(sunX, sunY, radius, radius, dark ? '#fffadc' : '#fff6cc')
  // Wind-swept cloud banks and distant silhouettes.
  for (let i = 0; i < 19; i++) {
    const x = rnd() * 1850 - 120,
      y = 60 + rnd() * 335,
      scale = 0.5 + rnd() * 1.3
    g.save()
    g.translate(x, y)
    g.scale(scale, scale * 0.6)
    g.globalAlpha = dark ? 0.12 + rnd() * 0.12 : 0.32 + rnd() * 0.32
    g.beginPath()
    g.moveTo(-120, 13)
    g.quadraticCurveTo(-105, 4, -57, 3)
    g.quadraticCurveTo(-39, -22, -14, -9)
    g.quadraticCurveTo(33, -68, 71, -17)
    g.quadraticCurveTo(117, -21, 125, 2)
    g.lineTo(205, 9)
    g.closePath()
    fill(gradient(-38, 9, mid, '#ffe3bd'))
    line(haze, 1.6, -60, 17, 85, 17)
    g.restore()
  }
  function ridge(floor, range, color, p) {
    const pts = [[-10, horizon + 30]]
    for (let x = -10; x <= 1640; x += 20) {
      const y =
        floor -
        range *
          (0.28 +
            0.21 * Math.sin(x * 0.014 + p) +
            0.24 * Math.cos(x * 0.0063 + p * 0.8) +
            0.1 * rnd() +
            0.1 * Math.sin(x * 0.03))
      pts.push([x, y])
    }
    pts.push([1650, horizon + 50])
    poly(color, pts)
  }
  ridge(horizon - 27, 109, sea + '53', index)
  ridge(horizon - 8, 66, deep + '64', 3 + index)
  rect(0, horizon, w, h - horizon, gradient(horizon, h, shore, sea, deep))
  line(haze, 2, 0, horizon, w, horizon)
  for (let i = 0; i < 1600; i++) {
    const k = rnd() ** 1.18,
      x = rnd() * w,
      y = horizon + k * (h - horizon)
    const len = (5 + rnd() * 56) * (0.44 + k)
    const c = rnd() > 0.48 ? '#ffe5c233' : ink + '31'
    oval(x, y, len, 0.38 + k * 1.95, c)
  }
  for (let i = 0; i < 460; i++) {
    const y = rnd(),
      x = sunX + (rnd() + rnd() - 1) * (120 + 180 * y)
    oval(
      x,
      horizon + (h - horizon) * y ** 1.25,
      1 + rnd() * (18 + 16 * y),
      0.6 + rnd() * 1.5,
      dark ? '#d5f5ff77' : '#fff0be96',
    )
  }
  // A tapering tower with separate light room, railings, roof and keeper's house.
  function tower(x, y, s) {
    g.save()
    g.translate(x, y)
    g.scale(s, s)
    const light = dark ? '#bdc9c5' : '#fff1cc',
      shadow = dark ? '#415b76' : '#b58271',
      red = dark ? '#ae5245' : '#c65339'
    poly(shadow, [
      [-43, 0],
      [-25, -226],
      [25, -226],
      [47, 0],
    ])
    poly(light, [
      [-43, 0],
      [-25, -226],
      [6, -226],
      [12, 0],
    ])
    for (const offset of [57, 143]) {
      const a = -offset,
        b = a - 36,
        L = 42 - offset * 0.078,
        R = 45 - offset * 0.089
      poly(red, [
        [-L, a],
        [-L + 3, b],
        [R - 3, b],
        [R, a],
      ])
      poly('#602e3870', [
        [9, a],
        [8, b],
        [R - 3, b],
        [R, a],
      ])
    }
    for (let i = 0; i < 3; i++) {
      const q = -177 + i * 54
      rect(-6, q, 10, 21, ink)
      rect(-4, q + 2, 4, 13, i === 0 ? '#ffe485' : shadow)
    }
    rect(-12, -38, 23, 39, ink)
    rect(-46, -226, 92, 9, ink)
    rect(-31, -272, 62, 45, deep)
    rect(-26, -265, 52, 32, '#ffda86')
    for (const x0 of [-15, 0, 15]) line(ink, 3, x0, -267, x0, -229)
    for (let i = 0; i < 11; i++) line(ink, 2, -45 + i * 9, -245, -45 + i * 9, -222)
    rect(-47, -246, 94, 3, ink)
    poly(red, [
      [-39, -269],
      [0, -299],
      [40, -269],
    ])
    poly('#75333f', [
      [0, -299],
      [40, -269],
      [7, -269],
    ])
    rect(-40, -272, 80, 5, ink)
    line(ink, 4, 0, -296, 0, -313)
    oval(0, -315, 5, 5, ink)
    rect(42, -53, 106, 61, light)
    rect(116, -51, 31, 60, shadow)
    rect(114, -86, 11, 26, ink)
    poly(red, [
      [26, -49],
      [52, -79],
      [136, -79],
      [164, -49],
    ])
    poly(shadow, [
      [110, -50],
      [134, -79],
      [157, -50],
    ])
    for (const xx of [56, 87, 129]) {
      rect(xx, -38, 12, 17, ink)
      rect(xx + 2, -36, 8, 12, '#ffd980')
    }
    if (index !== 4) {
      const glowBeam =
        index === 3 ? g.createLinearGradient(0, -248, -495, 403) : g.createLinearGradient(0, 0, -930, 0)
      glowBeam.addColorStop(0, '#fffbc9ad')
      glowBeam.addColorStop(1, '#fff4be00')
      poly(glowBeam, [
        [3, -254],
        index === 3 ? [-640, 287] : [-930, -400],
        index === 3 ? [-445, 465] : [-930, -137],
        [3, -239],
      ])
      glow(0, -249, 76, '#ffda80e6', '#ffbd6500')
      oval(-4, -248, 8, 11, '#fffee0')
    }
    g.restore()
  }
  function pine(x, y, size, c) {
    line(c, 3, x, y, x, y - size)
    for (let i = 0; i < 6; i++) {
      const dy = y - size + i * size * 0.117,
        d = (0.08 + 0.025 * i) * size
      poly(c, [
        [x, dy - size * 0.12],
        [x - d, dy + size * 0.24],
        [x + 2, dy + size * 0.19],
        [x + d, dy + size * 0.24],
      ])
    }
  }
  g.save()
  if (index === 1 || index === 2 || index === 4) {
    g.translate(1600, 0)
    g.scale(-1, 1)
  }
  const tx = [1210, 1170, 1240, 1180, 1240][index],
    ty = horizon - [62, 34, 23, 72, 30][index]
  const sc = [1.13, 0.72, 0.57, 1.18, 0.82][index]
  const top = ty + 8
  const outline = [
    [785, horizon + 64],
    [836, horizon + 34],
    [954, horizon + 10],
    [995, top + 38],
    [1080, top + 30],
    [1138, top + 5],
    [1247, top - 2],
    [1310, top + 11],
    [1400, top - 16],
    [1500, top - 36],
    [1630, top - 47],
    [1650, horizon + 125],
    [1400, horizon + 119],
    [1280, horizon + 102],
    [1100, horizon + 96],
  ]
  for (let i = 0; i < 38; i++) {
    const x = 1360 + rnd() * 271
    pine(x, top - 8 - (x - 1360) * 0.12, 32 + rnd() * 102, moss)
  }
  tower(tx, ty + 16, sc)
  poly(ink, outline)
  poly(
    moss,
    outline.slice(1, 11).concat([
      [1630, top + 23],
      [1400, top + 40],
      [1180, top + 25],
      [1040, top + 66],
    ]),
  )
  for (let i = 0; i < 75; i++) {
    const x = 830 + rnd() * 810,
      y = horizon + 60 + Math.max(0, (x - 850) * 0.099) - rnd() * 30
    const s = 6 + rnd() * 47
    poly(i % 4 ? ink : deep, [
      [x - s, y],
      [x - s * 0.4, y - 0.32 * s],
      [x + s * 0.65, y - 0.26 * s],
      [x + s, y + 0.2 * s],
    ])
    if (i % 3 === 0) line('#f2d49b75', 1.3, x - s * 0.55, y - s * 0.36, x + s * 0.25, y - s * 0.36)
  }
  g.restore()
  // Paper boat and its reflection.
  const bx = [338, 904, 987, 728, 518][index],
    by = [660, 632, 610, 660, 672][index],
    scale = [1.08, 1.33, 0.93, 1.48, 0.72][index]
  g.save()
  g.translate(bx, by)
  g.scale(scale, scale)
  oval(0, 4, 123, 9, deep + 'a6')
  poly('#ffefd1', [
    [-100, -48],
    [0, -13],
    [93, -44],
    [54, 0],
    [-51, 0],
  ])
  poly('#da8d68', [
    [-100, -48],
    [0, -13],
    [-51, 0],
  ])
  poly('#f9b998', [
    [0, -13],
    [93, -44],
    [54, 0],
  ])
  poly('#fff3dd', [
    [-56, -32],
    [8, -86],
    [53, -30],
    [0, -13],
  ])
  poly('#c7836c', [
    [8, -86],
    [53, -30],
    [0, -13],
  ])
  for (let i = 0; i < 15; i++)
    oval((rnd() - 0.5) * 95, 9 + rnd() * 46, 5 + rnd() * 28, 1 + rnd() * 1.9, '#ffeacc72')
  g.restore()
  for (let i = 0; i < 7; i++) {
    const x = sunX + (rnd() - 0.5) * 480,
      y = Math.min(sunY - 48, 240) + (rnd() - 0.5) * 142,
      k = 6 + rnd() * 18
    g.beginPath()
    g.moveTo(x - k, y - k * 0.32)
    g.quadraticCurveTo(x - k * 0.5, y - k * 0.34, x, y + k * 0.25)
    g.quadraticCurveTo(x + k * 0.4, y - k * 0.55, x + k, y - k * 0.35)
    g.strokeStyle = ink
    g.lineWidth = 2.4
    g.stroke()
  }
  // Sea grass frames the caption area.
  for (let side = 0; side < 2; side++) {
    g.save()
    if (side) {
      g.translate(w, 0)
      g.scale(-1, 1)
    }
    for (let i = 0; i < 84; i++) {
      const x = rnd() * 300,
        y = h - (1 - x / 330) * (45 + rnd() * 155),
        dx = (rnd() - 0.4) * 90
      g.beginPath()
      g.moveTo(x, h)
      g.quadraticCurveTo(x - 14, y + 32, x + dx, y)
      g.quadraticCurveTo(x - 2, y + 32, x + 16, h)
      fill(i % 3 ? ink : deep)
      if (i % 8 === 0) oval(x + dx, y, 4, 8, spark)
    }
    g.restore()
  }
  // A subtle paper grain.
  const pixels = g.getImageData(0, 0, w, h)
  for (let i = 0; i < pixels.data.length; i += 4) {
    const n = (rnd() - 0.5) * 10
    pixels.data[i] += n
    pixels.data[i + 1] += n
    pixels.data[i + 2] += n
  }
  g.putImageData(pixels, 0, 0)
  return canvas.toDataURL('image/jpeg', 0.9)
}
