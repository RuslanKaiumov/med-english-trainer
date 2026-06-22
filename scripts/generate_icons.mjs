// --- Генератор иконок PWA ---
// Что: создаёт PNG-иконки приложения (192, 512, maskable 512) без внешних зависимостей.
// Зачем: PWA должна быть устанавливаемой на Android; манифест требует 192/512 PNG + maskable.
// Как: рисуем пиксельный RGBA-буфер (тёмный фон + акцентный круг + буква-засечка),
//       кодируем вручную в PNG через zlib (встроенный в Node).
// Запуск: node scripts/generate_icons.mjs  (иконки кладутся в public/)
import { deflateSync, crc32 } from 'node:zlib'
import { writeFileSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const __dirname = dirname(fileURLToPath(import.meta.url))
const PUBLIC = join(__dirname, '..', 'public')
mkdirSync(PUBLIC, { recursive: true })

const BG = [11, 15, 23]      // #0b0f17 — тёмный фон приложения
const ACCENT = [45, 212, 191] // #2dd4bf — бирюзовый акцент

function hexPixel(x, y, w, h, maskable) {
  const cx = w / 2
  const cy = h / 2
  // для maskable оставляем безопасную зону ~80% (Android обрезает края)
  const r = (maskable ? 0.34 : 0.4) * w
  const dx = x - cx
  const dy = y - cy
  const dist = Math.sqrt(dx * dx + dy * dy)
  // кольцо акцента
  if (dist < r && dist > r * 0.62) return ACCENT
  // центральная точка
  if (dist < r * 0.22) return ACCENT
  return BG
}

function buildPNG(size, maskable) {
  const w = size
  const h = size
  // сырые данные: на каждую строку байт фильтра (0) + RGBA
  const raw = Buffer.alloc(h * (1 + w * 4))
  let p = 0
  for (let y = 0; y < h; y++) {
    raw[p++] = 0 // filter type none
    for (let x = 0; x < w; x++) {
      const [r, g, b] = hexPixel(x, y, w, h, maskable)
      raw[p++] = r
      raw[p++] = g
      raw[p++] = b
      raw[p++] = 255
    }
  }

  const chunk = (type, data) => {
    const len = Buffer.alloc(4)
    len.writeUInt32BE(data.length, 0)
    const typeBuf = Buffer.from(type, 'ascii')
    const body = Buffer.concat([typeBuf, data])
    const crc = Buffer.alloc(4)
    crc.writeUInt32BE(crc32(body) >>> 0, 0)
    return Buffer.concat([len, body, crc])
  }

  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // color type RGBA
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0
  const idat = deflateSync(raw, { level: 9 })

  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

const targets = [
  ['pwa-192x192.png', 192, false],
  ['pwa-512x512.png', 512, false],
  ['pwa-maskable-512x512.png', 512, true],
  ['apple-touch-icon.png', 180, false],
]

for (const [name, size, maskable] of targets) {
  writeFileSync(join(PUBLIC, name), buildPNG(size, maskable))
  console.log('written', name)
}
