const keys = [
  [0, '101632', '42416a', '766689', '191c3c', 'efedcd'],
  [5, '242349', 'a17194', 'fba98d', '353057', 'ffebc9'],
  [6.5, '8d99cf', 'ffb59b', 'ffe2b6', '504d74', 'fffae0'],
  [9, '7fb5db', 'c6dce9', 'ffeed8', '385a72', 'fffadc'],
  [14, '639dce', 'c0dbe8', 'ffe5c0', '395776', 'ffface'],
  [16.5, '8591cb', 'f7b4ab', 'ffdb9d', '473665', 'fff4c7'],
  [17.5, '59519f', 'ed8e9a', 'ffc17d', '34254e', 'fff2be'],
  [18.7, '272455', '956895', 'fca182', '251e48', 'fff5cb'],
  [20, '121937', '414170', '816899', '171936', 'fff8d4'],
  [24, '101632', '42416a', '766689', '191c3c', 'efedcd'],
]
const rgb = (str) => str.match(/../g).map((x) => parseInt(x, 16)),
  mix = (a, b, p) => a.map((v, i) => v + (b[i] - v) * p),
  col = (a) => 'rgb(' + a.map(Math.round).join(',') + ')',
  clamp = (x) => Math.max(0, Math.min(1, x))
function westLake(canvas, s) {
  const h = s.time / 60,
    w = s.weather,
    fog = [0, 0.72, 0.38][w],
    W = 860,
    H = 600,
    L = 362
  const keys = [
    [0, '101731', '333760', 'a68ba6', '323154', '081425', 'ffe2b8'],
    [5, '273259', '886f98', 'ddb093', '524163', '1c203c', 'ffdfbc'],
    [6.6, '8da4cb', 'f2c2bf', 'ffdfaa', '685879', '253451', 'ffefc9'],
    [9, '80b6cf', 'c8dedd', 'fff1d7', '5c8486', '193f4b', 'fff6dd'],
    [14, '6296c6', 'a7c7dd', 'fbdfbf', '526b8b', '21354f', 'fff2d0'],
    [16.7, '9189c4', 'f4b2b5', 'ffd298', '725587', '342448', 'fff0bf'],
    [17.75, '7064ab', 'eba7b3', 'ffcb88', '79547b', '282142', 'fff1bb'],
    [18.6, '39386f', 'b575a2', 'ffac79', '584575', '1d1b38', 'ffe9ba'],
    [20, '131c3e', '454479', 'ac83a0', '3e335a', '0c1430', 'ffdfa5'],
    [24, '101731', '333760', 'a68ba6', '323154', '081425', 'ffe2b8'],
  ]
  let ki = keys.findIndex((k) => k[0] > h),
    a = keys[ki - 1],
    b = keys[ki],
    night = clamp(Math.max(7 - h, h - 17) / 2),
    dusk = clamp(Math.max(7.4 - h, h - 16.65) / 1.45)
  const [high, mid, haze, mountain, ink, gold] = a.slice(1).map((v, i) => {
    const tone = mix(rgb(v), rgb(b[i + 1]), (h - a[0]) / (b[0] - a[0]))
    return mix(
      tone,
      mix(rgb(['899fae', 'c0cdd1', 'e9e6d7', '637985', '172e3b', 'ffe8b6'][i]), rgb('26344a'), night * 0.76),
      [0, 0.76, 0.9][w],
    )
  })
  canvas.width = 1720
  canvas.height = 1200
  const c = canvas.getContext('2d')
  c.scale(2, 2)
  let seed = 1919
  const r = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296,
    pi = Math.PI
  const path = (p, color, alpha = 1) => {
    c.globalAlpha = alpha
    c.fillStyle = col(color)
    c.fill(new Path2D(p))
    c.globalAlpha = 1
  }
  function line(x, y, X, Y, t, color, alpha = 1) {
    c.globalAlpha = alpha
    c.strokeStyle = col(color)
    c.lineWidth = t
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(X, Y)
    c.stroke()
    c.globalAlpha = 1
  }
  function dot(x, y, u, v, color, alpha = 1) {
    c.globalAlpha = alpha
    c.fillStyle = col(color)
    c.beginPath()
    c.ellipse(x, y, u, v, 0, 0, pi * 2)
    c.fill()
    c.globalAlpha = 1
  }
  function block(x, y, a, b, color) {
    c.fillStyle = col(color)
    c.fillRect(x, y, a, b)
  }
  function grad(y, Y, colors) {
    const g = c.createLinearGradient(0, y, 0, Y)
    colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), col(v)))
    return g
  }
  function glow(x, y, t, color, alpha) {
    let g = c.createRadialGradient(x, y, 0, x, y, t)
    g.addColorStop(0, col(color))
    g.addColorStop(1, 'transparent')
    c.fillStyle = g
    c.globalCompositeOperation = 'screen'
    c.globalAlpha = alpha
    c.fillRect(x - t, y - t, 2 * t, 2 * t)
    c.globalCompositeOperation = 'source-over'
    c.globalAlpha = 1
  }
  const noise = (x, i) =>
    Math.cos(0.024 * x + i) * 4 +
    Math.sin(0.061 * x - i) * 1.9 +
    Math.sin(0.15 * x + 3 * i) * 0.9 +
    Math.sin(0.38 * x) * 0.4
  function land(fn, g, jitter = 1, end = 364) {
    c.fillStyle = g
    c.beginPath()
    c.moveTo(0, end)
    for (let x = 0; x <= W; x++) c.lineTo(x, fn(x) + (r() - 0.5) * jitter)
    c.lineTo(W, end)
    c.fill()
  }
  const white = rgb('fff6d6'),
    amber = rgb('ffc076'),
    rose = mix(rgb('ffacb2'), mountain, 0.12 + night * 0.64)
  c.fillStyle = grad(0, L, [high, mix(mid, high, 0.49), mid, haze])
  c.fillRect(0, 0, W, H)
  for (let i = 0; i < 300; i++) {
    let t = r() * 0.85 + 0.18
    dot(r() * W, r() * 280, t, t, white, r() * night * (w ? 0.17 : 0.83))
  }
  const sunX = 473,
    sunY = 103 + 158 * Math.exp(-((Math.abs(h - 12) - 6.1) ** 2) / 2.6)
  const air = clamp(1 - Math.abs(h - 17.5) / 1.8) * (1 - fog)
  glow(480, 252, 292, amber, 0.49 * air)
  glow(270, 226, 215, rose, 0.42 * (1 - night))
  glow(sunX, sunY, 194, white, (w ? 0.22 : 0.63) * (1 - night * 0.52))
  glow(sunX, sunY, 79, gold, 0.42 * (1 - fog))
  dot(sunX, sunY, 26 - night * 9, 26 - night * 9, white, 1 - fog * 0.85)
  for (let j = 0; j < 39; j++) {
    let x = r() * 1100 - 190,
      y = 19 + r() * 276,
      length = r() * 170 + 44,
      v = r() * 2 + 1
    for (let i = 0; i < 48; i++) {
      let t = r()
      dot(
        x + length * t,
        y + Math.sin(t * pi * 2) * v + r() * v,
        r() * 33 + 3,
        r() * v + 0.7,
        haze,
        (0.025 + fog * 0.03) * (1 - night * 0.65),
      )
    }
  }
  for (let j = 0; j < 4; j++) {
    const base = 286 + 22 * j
    const edge = (x) =>
      base +
      Math.sin(x * 0.008 + j * 0.81) * 18 +
      11 * Math.cos(0.019 * x + 1.74 * j) -
      Math.abs(x - 473) * 0.078 +
      noise(x, j) * 0.67
    const deep = mix(haze, mountain, (0.31 + j * 0.184) * (1 - 0.54 * fog))
    land(edge, grad(base - 55, base + 17, [deep, mix(deep, mid, 0.16), mix(deep, haze, 0.72)]), 1.3)
    for (let i = 0; i < 85; i++) {
      let x = r() * W
      dot(x, base - 5 + r() * 19, 21 + r() * 120, 0.4 + r() * 5, haze, 0.093 + fog * 0.055)
    }
  }
  glow(469, 281, 115, amber, 0.47 * air)
  const bank = (x) =>
    361 -
    48 * Math.exp(-((x - 655) ** 2) / 9260) -
    39 * Math.exp(-((x - 852) ** 2) / 2340) -
    26 * Math.exp(-((x - 95) ** 2) / 7000) +
    noise(x, 9) * 0.54
  const near = mix(ink, mountain, 0.42 + fog * 0.42),
    tile = mix(ink, mountain, 0.21 + fog * 0.47),
    light = mix(mountain, amber, 0.13 + 0.83 * dusk)
  land(bank, grad(304, 361, [near, mix(near, mid, 0.12)]), 3)
  function pagoda(x, y) {
    c.save()
    c.translate(x, y)
    block(-24, -5, 48, 6, tile)
    for (let i = 0; i < 5; i++) {
      const v = -i * 14 - 4,
        z = 23 - i * 1.65
      block(-z, v - 12, z * 2, 13, tile)
      block(-z + 1, v - 9, z * 2 - 2, 6, mix(mountain, amber, 0.18 * dusk))
      for (let j = -4; j <= 4; j++) {
        const u = (j * z) / 4.7
        block(u - 1, v - 9, 2.3, 5, light)
        line(u - 2.1, v - 11, u - 2.1, v, 1.2, tile)
      }
      line(-z - 2, v - 3, z + 2, v - 3, 1, tile)
      line(-z - 3, v, z + 3, v, 2, tile)
      line(-z, v + 0.8, z, v + 0.8, 0.56, light)
      c.save()
      c.translate(0, v - 11)
      c.scale(z / 23, i === 4 ? 1.55 : 1)
      path('M-34 -6 Q-32 -1 -20 -4 Q-5 -7 0 -12 Q5 -7 20 -4 Q32 -1 34 -6 L31 -1 Q22 2 0 1 Q-22 2 -31 -1Z', tile)
      line(-30, -1, 0, 0.1, 0.6, light, 0.9)
      line(0, 0.1, 30, -1, 0.6, light, 0.9)
      c.restore()
    }
    line(0, -88, 0, -105, 1.25, tile)
    dot(0, -93, 2.2, 2.1, tile)
    dot(0, -99, 1.35, 1.35, tile)
    c.restore()
  }
  pagoda(652, 318)
  glow(650, 283, 53, amber, 0.14 * dusk)
  for (const [x, y, z] of [
    [58, 341, 0.66],
    [94, 335, 0.92],
    [729, 343, 0.82],
    [765, 351, 0.67],
    [801, 343, 0.47],
    [609, 331, 0.63],
  ]) {
    c.save()
    c.translate(x, y)
    c.scale(z, z)
    block(-13, -12, 26, 12, tile)
    for (let j = 0; j < 5; j++) block(-10 + j * 4.2, -10, 2.6, 6, light)
    path('M-20 -16 Q-17 -11 -7 -19 L7 -19 Q17 -11 20 -16 L16 -11 L-16 -11Z', tile)
    c.restore()
  }
  for (let i = 0; i < 1900; i++) {
    let x = r() * W,
      y = bank(x) + 1 + r() * 7,
      z = 0.25 + r() * 4.4
    dot(x, y, z, z * 1.24, mix(near, tile, r()))
    if (i % 4 === 0) dot(x - 1, y - z, z * 0.75, z * 0.58, mix(near, mid, 0.16))
  }
  for (let i = 0; i < 165; i++) {
    let x = r() * W
    dot(x, 358 - r() * 5, r() * 1.7 + 0.42, 0.87, amber, r() * (0.21 + dusk * 0.74))
  }
  for (let i = 0; i < 91; i++) dot(r() * W, 351 + r() * 10, r() * 114, r() * 3.6, haze, 0.05 + fog * 0.1)
  const far = new OffscreenCanvas(1, 1)
  far.width = 1720
  far.height = 1200
  far.getContext('2d').drawImage(c.canvas, 0, 0)
  c.fillStyle = grad(L, H, [mix(mid, haze, 0.45), mix(mid, high, 0.38), mix(mountain, ink, 0.48)])
  c.fillRect(0, L, W, H - L)
  for (let j = 0; j < 238; j += 0.5) {
    c.globalAlpha = 0.81 - 0.0026 * j
    let shift = (r() - 0.5) * (2 + 0.135 * j)
    c.drawImage(far, 0, 2 * (L - j * 1.19 - 1), 1720, 1, shift, L + j, W, 0.55)
  }
  c.globalAlpha = 1
  for (let i = 0; i < 4100; i++) {
    let x = r() * W,
      y = L + r() * 237
    line(x, y, x + r() * 24, y + 0.2, r() * 0.9 + 0.28, i % 3 ? haze : ink, r() * 0.19)
  }
  for (let i = 0; i < 690; i++) {
    let v = r() * 217,
      x = sunX + (r() + r() - 1) * (28 + v * 0.66)
    line(x, L + v, x + 2 + r() * 14, L + v, r() * 1.24 + 0.26, white, r() * 0.85 * (1 - fog))
  }
  for (let i = 0; i < 110; i++) {
    let v = r() * 102,
      x = 650 + (r() - 0.5) * (18 + 0.23 * v)
    line(x, L + v, x + r() * 6, L + v, 0.93, amber, r() * 0.84 * dusk)
  }
  for (let j = 0; j < 5; j++) {
    let x = 358 + r() * 49,
      y = 218 + r() * 25,
      t = r() * 4 + 2.5
    line(x - t, y - 2, x, y + 0.7, 0.92, tile, 0.84)
    line(x, y + 0.7, x + t, y - 2.4, 0.92, tile, 0.84)
  }
  for (let i = 0; i < 125; i++) dot(r() * W, 270 + r() * 134, r() * 133, 2 + r() * 13, haze, fog * 0.096)
  function skiff() {
    c.save()
    c.translate(558, 422)
    for (let j = 0; j < 145; j++) {
      let x = (r() - 0.5) * 76,
        v = r() * 25
      line(x, v + 2, x + r() * 15, v + 2, 0.7, Math.abs(x - 12) < 6 ? gold : ink, 0.54 * (1 - v / 25))
    }
    path('M-54 -10 Q-38 -5 -4 -5 Q32 -5 49 -11 L39 -1 Q3 3 -44 0Z', ink)
    path('M-18 -5 Q-16 -26 -3 -26 L19 -26 Q31 -25 33 -5Z', tile)
    path('M-16 -6 Q-14 -23 -5 -23 Q5 -23 6 -6Z', ink)
    for (let i = 0; i < 4; i++) {
      line(6 + i * 6, -23, 11 + i * 6, -8, 0.89, mid, 0.42)
    }
    line(-30, -7, -31, -17, 3.5, ink)
    dot(-31, -20, 2.7, 2.9, ink)
    path('M-38 -20 L-31 -24 L-24 -20Z', ink)
    line(-34, -16, -60, 4, 1.2, ink)
    line(-27, -15, -36, -13, 1.8, ink)
    dot(3, -15, 2.5, 3.2, gold, 0.42 + 0.58 * dusk)
    glow(3, -15, 15, amber, 0.86 * dusk)
    c.restore()
  }
  skiff()
  const ground = (x) => 433 + Math.max(0, x - 109) ** 1.38 * 0.036 + noise(x, 6) * 0.73
  land(ground, col(ink), 2, 1250)
  for (let i = 0; i < 500; i++) {
    let x = r() * 329,
      y = ground(x) + 4,
      t = r() * (16 + 17 * (0.5 + 0.5 * Math.cos(x * 0.057))) * (Math.abs(x - 153) < 28 ? 0.25 : 1),
      drift = -2 + r() * 9
    const tone = mix(ink, mountain, r() * 0.26)
    line(x, y, x + drift * 0.34, y - t * 0.56, 1.7, tone)
    line(x + drift * 0.34, y - t * 0.56, x + drift, y - t, 0.87, tone)
    if (i % 9 === 0) dot(x + drift, y - t, 1.3, 2.3, mix(rose, mountain, 0.51), 0.92)
  }
  for (let i = 0; i < 72; i++) {
    let x = r() * 224,
      y = ground(x) + r() * 48
    dot(x, y, 3 + r() * 10, 1 + r() * 3, mix(ink, high, r() * 0.23))
  }
  c.save()
  c.translate(128, 384)
  c.scale(0.58, 0.58)
  path(
    'M30 95 C18 95 13 83 19 73 C23 65 31 59 39 55 C43 47 45 39 46 31 L44 5 Q46 2 49 6 L55 19 L60 4 Q62 2 63 6 L64 22 Q71 25 74 29 L86 34 Q92 39 85 41 L74 42 Q64 47 68 64 L70 94 L63 94 L60 80 L57 96 L21 98 Q6 95 19 76 Z',
    ink,
  )
  c.restore()
  function branch(x, y, l, angle, thick, depth) {
    const X = x + l * Math.cos(angle),
      Y = y + l * Math.sin(angle),
      mx = (X + x) / 2,
      my = (Y + y) / 2 + 6
    line(x, y, mx, my, thick, ink)
    line(mx, my, X, Y, thick * 0.77, ink)
    dot(mx, my, thick * 0.49, thick * 0.49, ink)
    if (depth > 0) {
      branch(X, Y, l * (0.65 + r() * 0.19), angle - 0.45 + r() * 0.6, thick * 0.65, depth - 1)
      branch(X, Y, l * (0.48 + r() * 0.29), angle + 0.14 + r() * 0.72, thick * 0.53, depth - 1)
    } else
      for (let j = 0; j < 12; j++) {
        const u = X + (r() - 0.5) * 38,
          v = Y + (r() - 0.5) * 27,
          t = r() ** 1.6 * 3.8 + 0.68,
          f = mix(mix(rose, ink, r() * 0.68), white, (1 - night) * r() * 0.29),
          rot = r() * 3
        line(X, Y, u, v, 0.58, tile, 0.52)
        for (let k = 0; k < 5; k++)
          dot(u + Math.cos(rot + k * 1.257) * t, v + Math.sin(rot + k * 1.257) * t, t, t * 0.86, f, 0.94)
        dot(u, v, t * 0.38, t * 0.38, gold, 0.53)
      }
  }
  branch(889, 68, 78, 2.53, 8, 4)
  branch(887, 161, 65, 2.16, 7, 4)
  branch(873, 123, 46, 2.63, 4, 3)
  for (let i = 0; i < 44; i++) {
    let x = 675 + r() * 220,
      y = 156 + r() * 271
    c.save()
    c.translate(x, y)
    c.rotate(r() * pi)
    dot(0, 0, r() * 2.9 + 1, 1.22, mix(rose, white, 0.26), 0.36 + 0.52 * r())
    c.restore()
  }
  for (let i = 0; i < 48; i++) {
    let x = 90 + r() * 755,
      y = 417 + r() * 170
    if (y < ground(x) - 4) {
      dot(x, y, 2.8 + r() * 2, 1, rose, 0.69)
      line(x - 5, y + 1, x + 4, y + 1, 0.65, white, 0.63)
    }
  }
  glow(475, 382, 100, amber, 0.31 * air)
  for (let i = 0; i < 38; i++) {
    let x = r() * 255,
      y = 386 + r() * 73
    if (x > 126 && x < 184) continue
    dot(x, y, r() + 0.4, 1, amber, 0.5 + dusk * 0.45)
    glow(x, y, 6, amber, 0.43 * dusk)
  }
  if (w === 2)
    for (let i = 0; i < 2050; i++) {
      let x = r() * W,
        y = r() * H
      line(x, y, x - 2, y + r() * 11 + 4, 0.72, white, r() * 0.21)
      if (i < 84) {
        c.beginPath()
        c.ellipse(x, L + 238 * r(), r() * 10 + 1, 0.6 + r(), 0, 0, 2 * pi)
        c.strokeStyle = col(haze)
        c.lineWidth = 0.56
        c.stroke()
      }
    }
  const pic = c.getImageData(0, 0, 1720, 1200)
  for (let i = 0; i < pic.data.length; i += 4) {
    let n = (r() - 0.5) * 18
    for (let j = 0; j < 3; j++) pic.data[i + j] += n
  }
  c.putImageData(pic, 0, 0)
}
function paint(canvas, s) {
  if (s.place === 3) return westLake(canvas, s)
  const W = 860,
    H = 420,
    above = 180,
    water = 193,
    h = s.time / 60,
    k = keys.findIndex((a) => a[0] > h),
    a = keys[k - 1],
    b = keys[k],
    f = (h - a[0]) / (b[0] - a[0]),
    wet = s.weather,
    place = s.place
  let [top, mid, haze, ink, cream] = a.slice(1).map((v, i) => mix(rgb(v), rgb(b[i + 1]), f))
  const night = clamp(Math.max(6 - h, h - 18.3)),
    mist = wet === 1 ? 0.65 : wet === 2 ? 0.38 : 0
  if (wet) {
    const grey = mix(rgb(wet === 2 ? '8798ac' : 'c1c5d1'), rgb('393850'), night)
    top = mix(top, grey, 0.64)
    mid = mix(mid, grey, 0.76)
    haze = mix(haze, grey, 0.56)
    ink = mix(ink, rgb('22384f'), 0.49)
  }
  if (place === 2) {
    ink = mix(ink, rgb('113f45'), 0.52)
    top = mix(top, ink, 0.18)
  }
  if (place > 3) {
    const tone = ['365955', '476378', 'ac562e', '2163a7', '683e62', '284f7a', '7a352a'][place - 3]
    ink = mix(ink, rgb(tone), 0.32 - night * 0.16)
    if (place === 5 || place === 9) {
      haze = mix(haze, rgb('ffb554'), 0.4 * (1 - night))
      mid = mix(mid, rgb('f27844'), 0.38 * (1 - night))
    }
    if (place === 8 || place === 6) {
      top = mix(top, rgb('056e9c'), 0.32 * (1 - night))
      mid = mix(mid, rgb('67c5cb'), 0.25 * (1 - night))
    }
  }
  canvas.width = W * 2
  canvas.height = (H + above) * 2
  const c = canvas.getContext('2d')
  c.scale(2, 2)
  c.translate(0, above)
  let seed = 1952 + place
  const r = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  function grad(y, e, colors) {
    const g = c.createLinearGradient(0, y, 0, e)
    colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), col(v)))
    return g
  }
  function poly(p, color) {
    c.beginPath()
    p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
    c.closePath()
    c.fillStyle = color
    c.fill()
  }
  function oval(x, y, w, t, color, alpha = 1) {
    c.globalAlpha = alpha
    c.beginPath()
    c.ellipse(x, y, w, t, 0, 0, Math.PI * 2)
    c.fillStyle = col(color)
    c.fill()
    c.globalAlpha = 1
  }
  function ray(x, y, X, Y, width, color, alpha = 1) {
    c.globalAlpha = alpha
    c.lineWidth = width
    c.strokeStyle = col(color)
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(X, Y)
    c.stroke()
    c.globalAlpha = 1
  }
  c.fillStyle = grad(-above, water, [top, mix(top, mid, 0.32), mid, haze])
  c.fillRect(0, -above, W, H + above)
  for (let i = 0; i < 340; i++)
    oval(r() * W, r() * 332 - above, r() * 0.9 + 0.2, 0.75, cream, night * r() * (wet ? 0.38 : 0.85))
  const sunX = [714, 366, 469, 423, 708, 460, 385, 719, 325, 499][place],
    sunY = night > 0.5 ? 4 : 116 - 129 * clamp(1 - Math.abs(h - 12) / 6.5)
  const glow = c.createRadialGradient(sunX, sunY, 5, sunX, sunY, 175)
  glow.addColorStop(0, col(cream))
  glow.addColorStop(1, 'transparent')
  c.globalCompositeOperation = 'screen'
  c.globalAlpha = (wet ? 0.32 : 0.54) * (1 - night * 0.65)
  c.fillStyle = glow
  c.fillRect(0, -above, W, water + above)
  c.globalCompositeOperation = 'source-over'
  c.globalAlpha = 1
  oval(sunX, sunY, night > 0.5 ? 18 : 26, night > 0.5 ? 18 : 26, cream, wet === 2 ? 0.52 : wet ? 0.45 : 1)
  for (let j = 0; j < 28; j++) {
    let x = r() * W,
      y = -135 + r() * 278,
      size = 22 + r() * 92
    for (let i = 0; i < 42; i++) {
      let u = r()
      oval(x + size * u, y + Math.sin(u * 6) * 1.6 + r() * 4, 6 + r() * 24, r() * 2 + 1, haze, 0.028 + mist * 0.03)
    }
  }
  const noise = (x, z) =>
    Math.sin(x * 0.042 + z) * 4 + Math.sin(x * 0.09 + z) * 1.7 + Math.sin(x * 0.21 + z) * 0.7 + Math.cos(x * 0.37) * 0.5
  function ridge(fn, base, color, jitter = 1) {
    const p = [[0, base]]
    for (let x = 0; x <= W; x++) p.push([x, fn(x) + jitter * (r() - 0.5)])
    poly([...p, [W, base]], color)
  }
  if (!place) {
    const peak = (x) => {
      const d = Math.abs(x - 548)
      return 63 + (Math.max(0, d - 16) * 0.7) / (1 + d * 0.0022) + noise(x, 3) * 0.37
    }
    ridge(peak, 196, grad(62, 187, [mix(ink, top, 0.36), mix(ink, mid, 0.46), mix(haze, mid, 0.4)]), 1.3)
    for (let j = 0; j < 330; j++) {
      const x = 476 + r() * 145,
        y = peak(x),
        dx = (x - 548) / 70,
        dy = (10 + r() ** 3 * 40) * (1 - Math.abs(dx) * 0.65)
      poly(
        [
          [x, y],
          [x + 3, peak(x + 3)],
          [x + dx * dy * 0.56 + 3, y + dy * 0.56],
          [x + dx * dy * 1.4 + r() * 6 - 4, y + dy],
        ],
        col(mix(mid, cream, (0.18 + 0.72 * r()) * (dx < 0 ? 0.44 : 1) * (1 - night * 0.35))),
      )
    }
    for (let i = 0; i < 130; i++) {
      const x = r() * W
      oval(x, 142 + Math.sin(x / 140) * 5 + r() * 9, r() * 60, 1 + r() * 3, haze, 0.045)
    }
  }
  if (place === 2) {
    for (let j = 0; j < 4; j++) {
      const hills = Array.from({ length: 11 }, (_, i) => [i * 89 + r() * 56, 24 + r() * 47, 35 + r() * 115])
      ridge(
        (x) =>
          192 -
          Math.max(
            ...hills.map(
              ([cx, w, t]) => t * Math.exp(-Math.pow(Math.abs(x - cx) / w, 3)) * (0.26 + Math.abs(x - 438) / 450),
            ),
          ) -
          noise(x, j),
        195,
        col(mix(ink, haze, 0.79 - j * 0.15)),
        3,
      )
      for (let m = 0; m < 130; m++) oval(r() * W, 157 + r() * 34, r() * 90, r() * 5, haze, 0.055)
    }
  }
  if (place < 3)
    for (let j = 0; j < 3; j++) {
      let fn = (x) =>
        water -
        7 -
        ((place === 1 ? 12 : 0) + Math.abs((x - 450) / 450) ** 1.7 * (95 - j * 22)) *
          (0.86 + Math.cos(x / 57 + j * 2) * 0.22) -
        noise(x, j) * 0.64 +
        j * 1.7
      ridge(fn, 197, grad(90, 194, [mix(ink, top, 0.22), mix(ink, haze, 0.55 - j * 0.165)]), j + 1.3)
    }
  if (place === 1) {
    const gate = col(mix(ink, rgb('c14528'), 0.66 - night * 0.49)),
      roof = col(ink)
    for (const x of [511, 603]) {
      poly(
        [
          [x - 5, 106],
          [x + 5, 106],
          [x + 8, 200],
          [x - 8, 200],
        ],
        gate,
      )
      for (let d of [-1, 1]) {
        let a = x + d * 15
        poly(
          [
            [a - 3, 155],
            [a + 3, 155],
            [a + 4, 200],
            [a - 4, 200],
          ],
          gate,
        )
      }
    }
    poly(
      [
        [481, 125],
        [633, 125],
        [633, 132],
        [481, 132],
      ],
      gate,
    )
    poly(
      [
        [462, 93],
        [508, 99],
        [605, 99],
        [652, 93],
        [646, 105],
        [609, 111],
        [509, 111],
        [468, 105],
      ],
      gate,
    )
    poly(
      [
        [456, 87],
        [505, 94],
        [608, 94],
        [658, 87],
        [651, 97],
        [607, 102],
        [507, 102],
        [463, 97],
      ],
      roof,
    )
    poly(
      [
        [552, 104],
        [562, 104],
        [562, 129],
        [552, 129],
      ],
      roof,
    )
  }
  const lamp = rgb('ffcb82'),
    snow = mix(cream, mid, 0.2 + night * 0.52),
    dark = mix(ink, rgb('11182a'), 0.43)
  function box(x, y, w, t, color) {
    c.fillStyle = col(color)
    c.fillRect(x, y, w, t)
  }
  function shape(path, color) {
    c.fillStyle = col(color)
    c.fill(new Path2D(path))
  }
  function tower(x, y, z, levels) {
    c.save()
    c.translate(x, y)
    c.scale(z, z)
    for (let i = 0; i < levels; i++) {
      const w = 25 - i * 2.3,
        t = -i * 17
      box(-w, t - 17, 2 * w, 17, mix(ink, mid, 0.18))
      box(-w, t - 6, 2 * w, 5, ink)
      for (let j = -3; j <= 3; j++) {
        box((j * w) / 3.8 - 1.4, t - 14, 3, 7, mix(rgb('cd7244'), lamp, night * 0.8))
        ray((j * w) / 3.8 - 3, t - 15, (j * w) / 3.8 - 3, t - 4, 1, dark)
      }
      poly(
        [
          [-w - 11, t - 20],
          [-w - 6, t - 17],
          [-w * 0.6, t - 21],
          [0, t - (i === levels - 1 ? 35 : 26)],
          [w * 0.6, t - 21],
          [w + 6, t - 17],
          [w + 11, t - 20],
          [w + 7, t - 13],
          [0, t - 15],
          [-w - 7, t - 13],
        ],
        col(dark),
      )
      ray(-w - 3, t - 5, w + 3, t - 5, 1.6, dark)
    }
    const cap = -17 * levels - 18
    ray(0, cap, 0, cap - 16, 1.7, dark)
    oval(0, cap - 5, 2.6, 2.6, dark)
    c.restore()
  }
  if (place === 6) {
    ridge(
      (x) => 190 - 30 * Math.max(0, Math.sin(x * 0.008 + 1.38)) ** 2 - noise(x, 1) * 0.5,
      195,
      col(mix(ink, mid, 0.44)),
    )
    ridge((x) => 194 - 60 * Math.exp(-((x - 662) ** 2) / 16000) - noise(x, 2), 195, col(mix(ink, mid, 0.28)))
  }
  if (place === 7) {
    for (let j = 0; j < 3; j++)
      for (let x = -4; x < W;) {
        let w = 13 + r() * 32,
          y = 119 + j * 21 + r() * 26,
          d = mix(ink, haze, 0.48 - j * 0.17)
        box(x, y, w, 199 - y, d)
        poly(
          [
            [x - 2, y],
            [x + 4, y - 8],
            [x + w - 3, y - 8],
            [x + w + 1, y],
          ],
          col(mix(d, ink, 0.4)),
        )
        box(x + 7, y - 13, 3, 8, d)
        for (let xx = x + 3; xx < x + w - 2; xx += 6)
          for (let yy = y + 4; yy < 188; yy += 9)
            box(xx, yy, 2.5, 4, r() < 0.26 ? mix(d, lamp, 0.25 + night * 0.7) : mix(d, dark, 0.5))
        x += w
      }
    c.save()
    c.translate(573, 161)
    const iron = mix(dark, rgb('9f632e'), night * 0.44)
    for (let sign of [-1, 1]) {
      c.save()
      c.scale(sign, 1)
      const leg = (t) => 2 + 61 * t ** 3
      for (let i = 0; i < 34; i++) {
        let t = i / 34,
          u = (i + 1) / 34,
          x = leg(t),
          X = leg(u),
          y = -217 + t * 217,
          Y = -217 + u * 217,
          w = 1 + t * 15
        ray(x, y, X, Y, 2.3, iron)
        ray(x - w, y, X - w, Y, 2, iron)
        ray(x, y, X - w, Y, 1, iron)
        ray(x - w, y, X, Y, 0.7, iron)
        oval(x, y, 1, 1, lamp, night)
      }
      c.restore()
    }
    for (let [y, w] of [
      [-213, 6],
      [-104, 19],
      [-53, 36],
    ])
      box(-w, y, 2 * w, 6, iron)
    ray(0, -230, 0, -209, 2, iron)
    oval(0, -230, 2, 2, lamp)
    shape('M-51 0 Q0 -78 51 0 L47 -14 Q0 -85 -47 -14Z', iron)
    c.restore()
    for (let i = 0; i < 240; i++) oval(r() * W, 165 + r() * 16, 6 + r() * 9, r() * 10 + 4, mix(dark, ink, r()))
    box(0, 174, W, 6, dark)
    for (let x = -25; x < W; x += 150) {
      c.save()
      c.translate(x, 175)
      shape('M0 0 H150 V22 H138 Q75 -10 12 22 H0Z', dark)
      ray(5, 0, 5, -15, 1.6, dark)
      oval(5, -16, 2.5, 3, lamp)
      c.restore()
    }
  }
  if (place === 8) {
    c.save()
    c.globalCompositeOperation = 'screen'
    for (let x = 0; x < W; x += 1) {
      let y = 48 * Math.sin(x * 0.011) + 23 * Math.sin(0.023 * x) - 15,
        t = 90 + 40 * Math.sin(x * 0.03) + Math.sin(x * 3) * 16,
        g = c.createLinearGradient(0, y - t, 0, y + 12)
      g.addColorStop(0, 'transparent')
      g.addColorStop(0.85, '#49ffbf')
      g.addColorStop(1, 'transparent')
      c.globalAlpha = night * (wet ? 0.14 : 0.58) * (0.56 + 0.38 * Math.sin(x * 0.017))
      c.fillStyle = g
      c.fillRect(x, y - t, 1, t + 12)
    }
    c.restore()
    for (const [cx, peak, width] of [
      [145, 11, 228],
      [314, 76, 150],
      [452, 28, 164],
      [590, -23, 180],
      [743, 16, 159],
      [826, -54, 133],
    ]) {
      const edge = (x) => Math.min(193, peak + ((193 - peak) * Math.abs(x - cx)) / width + noise(x, peak) * 1.5)
      ridge(edge, 195, grad(peak, 190, [mix(top, ink, 0.5), ink]), 2)
      for (let j = 0; j < 310; j++) {
        let x = cx + (r() - 0.5) * width * 1.65,
          y = edge(x),
          d = (x - cx) / width,
          len = r() * (100 - Math.abs(d) * 85)
        poly(
          [
            [x, y],
            [x + 4, edge(x + 4)],
            [x + len * (d - 0.26), y + len],
          ],
          col(mix(ink, snow, (d < 0 ? 0.79 : 0.42) * r())),
        )
      }
    }
    for (let i = 0; i < 9; i++) {
      let x = 445 + i * 44,
        y = 160 + Math.sin(i) * 5
      box(x, y, 40, 27, mix(rgb('b33829'), ink, night * 0.43))
      poly(
        [
          [x - 4, y],
          [x + 20, y - 17],
          [x + 44, y],
        ],
        col(dark),
      )
      ray(x - 4, y, x + 20, y - 17, 3, snow)
      ray(x + 20, y - 17, x + 44, y, 3, snow)
      for (let dx of [5, 17, 29]) {
        box(x + dx, y + 6, 6, 9, lamp)
        box(x + dx, y + 27, 2, 7, dark)
      }
    }
  }
  if (place < 3 || place === 7)
    for (let i = 0; i < 134; i++) {
      let x = r() * W
      oval(x, 190 - r() * 3, r() * 1.9, 0.65, rgb('ffdb9c'), (0.1 + 0.88 * night) * r())
    }
  const snapshot = new OffscreenCanvas(1, 1)
  snapshot.width = W * 2
  snapshot.height = (H + above) * 2
  snapshot.getContext('2d').drawImage(canvas, 0, 0)
  c.fillStyle = grad(water, H, [mix(haze, mid, 0.34), mix(top, ink, 0.45)])
  c.fillRect(0, water, W, H - water)
  for (let y = 0; y < H - water; y += 0.5) {
    c.globalAlpha = 0.55 - y * 0.0023
    c.drawImage(snapshot, 0, (above + water - y * 1.45) * 2, W * 2, 1, (r() - 0.5) * (y * 0.35 + 3), water + y, W, 0.55)
  }
  c.globalAlpha = 1
  for (let i = 0; i < 3450; i++) {
    let y = r() * 222,
      x = r() * W
    ray(x, water + y, x + r() * 23, water + y, 0.3 + r() * 0.8, i % 3 ? cream : ink, 0.035 + r() * 0.16)
  }
  for (let i = 0; i < 250; i++) {
    let y = r() * 86,
      x = sunX + (r() - 0.5) * (37 + y)
    ray(x, water + y, x + r() * 15, water + y, r() * 1.35, cream, r() * (wet ? 0.08 : 0.7))
  }
  if (place === 2) {
    poly(
      [
        [393, 212],
        [451, 212],
        [443, 217],
        [402, 217],
      ],
      col(ink),
    )
    ray(427, 214, 423, 200, 3, ink)
    oval(423, 198, 2.3, 2.3, ink)
    ray(420, 201, 443, 222, 1, ink)
    poly(
      [
        [416, 198],
        [423, 194],
        [430, 198],
      ],
      col(ink),
    )
  }
  function pine(x, y, z) {
    c.save()
    c.translate(x, y)
    c.scale(z, z)
    shape('M-6 0 L8 0 L-7 -47 L5 -83 L0 -114 L-5 -112 L-4 -83 L-16 -46Z', dark)
    for (let [a, b, w] of [
      [-51, -94, 30],
      [25, -131, 39],
      [74, -108, 37],
      [105, -91, 33],
      [43, -77, 21],
      [-39, -64, 24],
    ]) {
      ray(-6, b + 29, a, b, 4, dark)
      for (let i = 0; i < 88; i++) {
        let u = r() * 2 - 1
        oval(a + u * w, b - 8 * Math.sqrt(1 - u * u) + r() * 7, r() * 7 + 1, r() * 4 + 1, mix(dark, ink, r() * 0.72))
      }
    }
    c.restore()
  }
  if (place === 4) {
    box(0, 190, W, 240, mix(haze, mid, 0.6))
    for (let j = 0; j < 4; j++) {
      const peaks = Array.from({ length: 10 }, (_, i) => [i * 95 + r() * 55, 20 + r() * 67, 25 + r() * 150])
      if (j === 1) peaks.push([568, 76, 253], [651, 34, 191])
      let floor = 173 + j * 43
      const edge = (x) =>
        floor -
        Math.max(
          ...peaks.map(
            ([cx, w, t]) => t * Math.exp(-Math.pow(Math.abs(x - cx) / w, 2.7)) * (0.4 + Math.abs(x - 345) / 475),
          ),
        ) -
        noise(x, j) * 2
      const rock = mix(ink, mid, 0.51 - j * 0.13)
      ridge(edge, 425, grad(floor - 147, floor + 12, [rock, mix(rock, haze, 0.72)]), 4)
      for (let i = 0; i < 600; i++) {
        let x = r() * W,
          y = edge(x)
        poly(
          [
            [x, y],
            [x + 3, edge(x + 3)],
            [x + 4 + r() * 8, y + 14 + r() * 80],
          ],
          col(mix(rock, haze, r() * 0.28)),
        )
      }
      for (let i = 0; i < 580; i++) {
        let x = r() * W
        oval(x, floor + Math.sin(x / 53) * 8 + r() * 37, 16 + r() * 73, 4 + r() * 15, mix(snow, mid, r() * 0.6), 0.13)
      }
    }
    shape('M648 428 L681 297 L694 263 L718 241 L756 235 L773 241 L787 268 L842 300 L860 316 L860 428Z', dark)
    pine(728, 244, 1.14)
  }
  if (place === 5) {
    const sand = mix(rgb('ecad63'), ink, 0.16 + night * 0.57),
      shadow = mix(rgb('aa4935'), ink, 0.46 + night * 0.44)
    for (let j = 0; j < 6; j++) {
      const base = 78 + 31 * j,
        cx = [744, 207, 549, 885, 135, 728][j]
      const line = (x) => base + 56 * (1 - Math.exp(-((x - cx) ** 2) / 38500)) + 17 * Math.sin((x - cx) / 116)
      ridge(line, 425, grad(base, base + 98, [mix(sand, cream, 0.16), mix(shadow, sand, 0.42)]), 0.14)
      const pts = []
      for (let x = cx - 260; x <= cx; x++) pts.push([x, line(x)])
      for (let u = 0; u <= 1; u += 0.01) pts.push([cx - 260 * u, line(cx - 260 * u) + Math.sin(u * Math.PI) * 64])
      poly(pts, col(mix(shadow, sand, 0.06 * j)))
    }
    shape('M140 259 Q451 110 758 249 Q445 179 140 259Z', mix(rgb('1d9588'), ink, 0.4 + night * 0.42))
    for (let x = 338; x < 628; x += 9) {
      let y = 199 + (x - 484) ** 2 * 0.00054
      ray(x, y, x + 4 + r() * 18, y, 0.8, snow, 0.6)
    }
    for (let i = 0; i < 125; i++) {
      let x = 428 + r() * 244
      oval(x, 183 + (x - 460) ** 2 * 0.0008, 6, r() * 8, mix(ink, shadow, r()))
    }
    for (const [x, y, z, n] of [
      [488, 185, 0.52, 1],
      [526, 186, 0.5, 2],
      [563, 193, 0.89, 3],
      [611, 202, 0.62, 1],
      [644, 209, 0.43, 2],
    ])
      tower(x, y, z, n)
    ridge((x) => 281 + Math.sin(x / 150) * 33, 421, grad(265, 405, [mix(sand, shadow, 0.32), ink]), 0.2)
  }
  if (place === 6) {
    c.globalAlpha = 0.32 * (1 - night)
    box(0, 193, W, 230, rgb('067faa'))
    c.globalAlpha = 1
    for (const [x, y] of [
      [304, 228],
      [392, 204],
    ]) {
      poly(
        [
          [x, y],
          [x, y - 30],
          [x - 16, y],
        ],
        col(snow),
      )
      ray(x, y, x + 3, y - 33, 1, ink)
      ray(x - 19, y + 2, x + 9, y + 2, 2, ink)
    }
    const wall = mix(rgb('fff8e9'), mid, 0.18 + night * 0.58),
      blue = mix(rgb('165aae'), ink, 0.17 + night * 0.55)
    for (let j = 0; j < 7; j++)
      for (let i = 0; i < 10; i++) {
        const x = 440 + i * 49 + r() * 15 + j * 23,
          y = 260 - i * 20 + j * 29 + r() * 11,
          w = 54 + r() * 26,
          facade = mix(wall, ink, r() * 0.22)
        box(x, y, w, 54, facade)
        box(x, y, 14, 54, mix(ink, wall, 0.43))
        box(x - 2, y - 3, w + 5, 4, wall)
        box(x + 22, y + 12, 11, 23, blue)
        box(x + 39, y + 8, 9, 11, night > 0.5 ? lamp : blue)
      }
    function chapel(x, y, z) {
      c.save()
      c.translate(x, y)
      c.scale(z, z)
      box(-40, 0, 80, 82, wall)
      box(-40, 0, 17, 82, mix(wall, blue, 0.38))
      oval(0, -33, 35, 35, blue)
      box(-35, -33, 70, 35, wall)
      box(-37, -35, 74, 5, blue)
      for (let a = -25; a < 34; a += 16) {
        box(a, -23, 6, 14, blue)
        oval(a + 3, -23, 3, 3, blue)
      }
      ray(0, -79, 0, -66, 2, wall)
      ray(-5, -74, 5, -74, 2, wall)
      box(-9, 26, 18, 40, blue)
      oval(0, 26, 9, 11, blue)
      c.restore()
    }
    chapel(726, 124, 0.69)
    chapel(597, 185, 1.17)
  }
  if (place === 9) {
    const ochre = mix(rgb('e69c40'), ink, 0.12 + night * 0.69)
    for (let i = 0; i < 4; i++)
      ridge(
        (x) => 171 + i * 35 + 10 * Math.sin(i * 5 + x / 127) + noise(x, 4) * 0.34,
        424,
        grad(162 + i * 35, 277 + i * 31, [mix(ochre, mid, 0.16), mix(ink, ochre, 0.24)]),
        i,
      )
    for (let i = 0; i < 4100; i++) {
      let x = r() * 860,
        y = 183 + r() * 212
      ray(x, y, x - 3, y - r() * 9, 0.7, r() < 0.5 ? ochre : dark, 0.28)
    }
    function acacia(x, y, z) {
      c.save()
      c.translate(x, y)
      c.scale(z, z)
      shape('M-8 0 L-2 -83 L-58 -128 L-48 -128 L1 -98 L38 -152 L44 -150 L10 -92 L83 -133 L81 -126 L9 -80 L8 0Z', dark)
      for (let j = 0; j < 29; j++) {
        let a = r() * 231 - 115,
          b = -160 + Math.abs(a) * 0.31 + r() * 13
        ray(a * 0.45, -100, a, b, 2, dark)
        for (let i = 0; i < 28; i++) oval(a + r() * 35 - 17, b + r() * 18, r() * 18 + 2, r() * 7 + 1, dark)
      }
      c.restore()
    }
    acacia(134, 196, 0.43)
    acacia(356, 184, 0.24)
    acacia(661, 239, 1.06)
    for (let [x, y, z] of [
      [446, 235, 1],
      [379, 243, 0.67],
      [314, 245, 0.87],
    ]) {
      c.save()
      c.translate(x, y)
      c.scale(z, z)
      oval(0, -32, 30, 21, dark)
      oval(26, -35, 15, 15, dark)
      for (let d of [-23, -11, 11, 19]) ray(d, -26, d + (d > 0 ? -3 : 4), 1, 8, dark)
      ray(37, -34, 43, -9, 5, dark)
      ray(43, -9, 48, -12, 3, dark)
      ray(-27, -34, -34, -10, 2, dark)
      ray(30, -29, 45, -24, 1.6, snow)
      c.restore()
    }
  }
  for (let i = 0; i < 6; i++) {
    let x = 206 + r() * 92,
      y = 52 + r() * 35,
      z = 2 + r() * 4
    ray(x - z, y - z * 0.45, x, y, 1, ink, 0.8)
    ray(x, y, x + z, y - z * 0.6, 1, ink, 0.8)
  }
  for (let i = 0; i < 600; i++) oval(r() * W, 110 + r() * 113, r() * 100, r() * 14, haze, mist * 0.044)
  function fir(x, y, t, color) {
    ray(x, y, x, y - t, t * 0.026, color)
    for (let i = 0; i < 45; i++) {
      let n = r(),
        Y = y - t + n * t * 0.85,
        d = t * (0.014 + 0.17 * n) * (0.4 + r() * 0.6) * (i % 2 ? -1 : 1)
      poly(
        [
          [x, Y],
          [x + d, Y + t * 0.1],
          [x, Y + t * 0.068 + r() * t * 0.06],
        ],
        col(color),
      )
    }
  }
  if (place < 3 || place === 8)
    for (let side of [0, 1]) {
      const end = side ? 163 : 265,
        base = (x) => 253 - 58 * Math.pow(1 - x / end, 1.4) + noise(x, 3) + 12 * Math.pow(x / end, 7)
      let coast = [[side ? 860 : 0, H]]
      for (let i = 0; i < end; i++) {
        const x = side ? 860 - i : i,
          y = base(i)
        coast.push([x, y])
        if (i < end * 0.64 && r() < 0.5)
          fir(x, y + 3, (0.32 + r() * 0.84) * (1 - i / (end * 0.7)) * (side ? 130 : 100), mix(ink, top, r() * 0.24))
      }
      for (let i = 0; i < 239; i++) {
        const x = end + i
        coast.push([side ? 860 - x : x, 265 + i * 0.64 + noise(x, 3) + r() * 2])
      }
      poly([...coast, [side ? 860 - end - 239 : end + 239, H + 12]], col(ink))
    }
  if (place > 3 && place !== 8) {
    ridge((x) => 242 + 0.17 * (x - 180) + 0.00031 * (x - 180) ** 2 + noise(x, 3), 550, col(dark), 1)
    if (place === 4) pine(87, 239, 0.86)
    if (place === 9)
      for (let i = 0; i < 310; i++) {
        let x = r() * 310,
          y = 247 + 0.17 * (x - 180) + 0.00031 * (x - 180) ** 2 + noise(x, 3)
        ray(x, y, x + 8, y - r() * 24, 1, dark)
      }
  }
  const wolf = new Path2D(
    'M30 95 C18 95 13 83 19 73 C23 65 31 59 39 55 C43 47 45 39 46 31 L44.5 7 C44.5 4.5 47.5 4 48.5 6.5 L54.5 19.5 L58 5.5 C58.5 3 61.5 3 62 5.5 L63.5 22 C68 23.5 71.5 26 74 29 L86 34.5 C89 35.8 88.6 40 85.5 40.2 L74 41.5 C70.5 44 68.5 48 67.5 54 C66.5 62 68 72 69 82 L70 97 L24 97 C8 99 8 84 21 80 Z',
  )
  c.save()
  c.translate(177, 207)
  c.scale(0.43, 0.43)
  c.fillStyle = col(ink)
  c.fill(wolf)
  c.restore()
  if (wet === 2)
    for (let i = 0; i < 2700; i++) {
      let x = r() * W,
        y = r() * (H + above) - above
      ray(x, y, x - 2, y + 8 + r() * 6, 0.65, cream, r() * 0.25)
    }
  const img = c.getImageData(0, 0, W * 2, (H + above) * 2)
  for (let i = 0; i < img.data.length; i += 4) {
    let n = (r() - 0.5) * 19
    for (let j = 0; j < 3; j++) img.data[i + j] += n
  }
  c.putImageData(img, 0, 0)
}

// Render the landscape and its grain off the UI thread so streaming text stays responsive.
self.onmessage = ({ data }) => {
  const canvas = new OffscreenCanvas(1, 1)
  paint(canvas, data)
  const image = canvas.transferToImageBitmap()
  self.postMessage(image, [image])
}
