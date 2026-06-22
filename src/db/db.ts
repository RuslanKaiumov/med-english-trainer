// --- Dexie: единственный источник истины по карточкам и прогрессу ---
// IndexedDB-обёртка. Прогресс пользователя живёт только здесь, на устройстве.
import Dexie, { type Table } from 'dexie'
import type { Card } from '../types/card'

// Запись в таблице meta: служебные флаги/настройки приложения.
export interface MetaEntry {
  key: string
  value: unknown
}

class TrainerDB extends Dexie {
  cards!: Table<Card, string>
  meta!: Table<MetaEntry, string>

  constructor() {
    super('english-trainer')
    // Индексы: id — первичный ключ; остальное для выборок дня/треков/планирования.
    // srs.due индексируется как вложенный ключ; записи с null в индекс не попадают
    // (карточки "new" с due=null просто не вернутся диапазонным запросом по due).
    this.version(1).stores({
      cards: 'id, domain, track, srs.state, srs.due',
      meta: 'key',
    })
  }
}

export const db = new TrainerDB()
