// --- Работа с карточками: append-merge и загрузка seed ---
import { db } from './db'
import type { Card, CardBundle } from '../types/card'
import { trackConfig } from '../config/track.config'

// Все card-бандлы каталога подтягиваются Vite-глобом. Это и стартовый seed
// (trackConfig.seedFile), и любые догенерированные генератором файлы (Шаг 7):
// все они мёрджатся append-only, поэтому вывод генератора «готов к слиянию».
const seedModules = import.meta.glob('../data/*.json', {
  eager: true,
  import: 'default',
}) as Record<string, unknown>

function fileNameOf(globKey: string): string {
  return globKey.split('/').pop() ?? globKey
}

function asBundle(mod: unknown): CardBundle | null {
  const b = mod as Partial<CardBundle> | null
  if (!b || !Array.isArray(b.cards)) return null
  // приведение через unknown: JSON выводит широкие типы (string вместо union)
  return b as unknown as CardBundle
}

export interface MergeResult {
  added: number
  skipped: number
}

// Append-merge: добавляем только новые id, существующие карточки НЕ трогаем.
// Это гарантирует сохранность srs-состояния и любого прогресса (never replace).
// Контентные правки существующих карточек намеренно не применяются — защита прогресса.
export async function mergeCards(incoming: Card[]): Promise<MergeResult> {
  if (incoming.length === 0) return { added: 0, skipped: 0 }

  return db.transaction('rw', db.cards, async () => {
    const ids = incoming.map((c) => c.id)
    const existing = await db.cards.bulkGet(ids)
    const existingIds = new Set(
      existing.filter((c): c is Card => Boolean(c)).map((c) => c.id),
    )

    // дедупликация и внутри входящего набора (на случай повторов id в одном бандле)
    const seen = new Set<string>()
    const toAdd: Card[] = []
    for (const card of incoming) {
      if (existingIds.has(card.id) || seen.has(card.id)) continue
      seen.add(card.id)
      toAdd.push(card)
    }

    if (toAdd.length > 0) await db.cards.bulkAdd(toAdd)
    return { added: toAdd.length, skipped: incoming.length - toAdd.length }
  })
}

// Загрузка контента при старте: мёрджит ВСЕ card-бандлы из src/data (seed +
// догенерированные). Идемпотентно: per-file флаг версии в meta предотвращает
// повторный merge, а сам merge append-only — прогресс не сбрасывается.
export async function ensureSeeded(): Promise<MergeResult> {
  // основной seed обязан присутствовать (диагностика форка)
  const primaryKey = `../data/${trackConfig.seedFile}`
  if (!asBundle(seedModules[primaryKey])) {
    throw new Error(
      `Seed file "${trackConfig.seedFile}" not found in src/data/. ` +
        `Available: ${Object.keys(seedModules).map(fileNameOf).join(', ')}`,
    )
  }

  let added = 0
  let skipped = 0
  for (const [globKey, mod] of Object.entries(seedModules)) {
    const bundle = asBundle(mod)
    if (!bundle) continue
    const file = fileNameOf(globKey)
    const verKey = `${file}:v${bundle.schema_version ?? 1}`
    const flagKey = `seed:${file}`

    const loaded = await db.meta.get(flagKey)
    if (loaded?.value === verKey) {
      skipped += bundle.cards.length
      continue
    }
    const r = await mergeCards(bundle.cards)
    await db.meta.put({ key: flagKey, value: verKey })
    added += r.added
    skipped += r.skipped
  }
  return { added, skipped }
}

// --- Сводные счётчики (для дашборда/проверки) ---
export interface CardCounts {
  total: number
  active: number
  passive: number
}

export async function getCardCounts(): Promise<CardCounts> {
  const [total, active, passive] = await Promise.all([
    db.cards.count(),
    db.cards.where('track').equals('active').count(),
    db.cards.where('track').equals('passive').count(),
  ])
  return { total, active, passive }
}
