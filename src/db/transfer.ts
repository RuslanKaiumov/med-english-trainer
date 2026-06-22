// --- Импорт/экспорт прогресса (перенос между устройствами, без облака) ---
import { db, type MetaEntry } from './db'
import type { Card } from '../types/card'

export interface ProgressExport {
  app: 'english-trainer'
  version: 1
  exportedAt: string
  cards: Card[]
  meta: MetaEntry[]
}

// Полный снимок: карточки (с srs-прогрессом и тегами спринтов) + служебная meta.
export async function exportProgress(): Promise<ProgressExport> {
  const [cards, meta] = await Promise.all([
    db.cards.toArray(),
    db.meta.toArray(),
  ])
  return {
    app: 'english-trainer',
    version: 1,
    exportedAt: new Date().toISOString(),
    cards,
    meta,
  }
}

export interface ImportResult {
  cards: number
  meta: number
}

// Восстанавливает прогресс из снимка: upsert карточек и meta (файл = источник
// истины при переносе). Локально существующие карточки получают srs/теги из файла;
// карточки, которых в файле нет, остаются нетронутыми.
export async function importProgress(data: unknown): Promise<ImportResult> {
  const d = data as Partial<ProgressExport>
  if (!d || d.app !== 'english-trainer' || !Array.isArray(d.cards)) {
    throw new Error('Invalid progress file')
  }
  const cards = d.cards as Card[]
  const meta = Array.isArray(d.meta) ? (d.meta as MetaEntry[]) : []

  return db.transaction('rw', db.cards, db.meta, async () => {
    if (cards.length) await db.cards.bulkPut(cards)
    if (meta.length) await db.meta.bulkPut(meta)
    return { cards: cards.length, meta: meta.length }
  })
}
