// --- Источник карточек для Explain-it ---
// Карточки с непустым explain_prompt. Приоритет: просроченные повторения → новые →
// остальные (будущие). Внутри приоритета — перемешивание, чтобы тренировка не была
// предсказуемой. Это режим репетиции интервью поверх обычного расписания.
import { db } from './db'
import type { Card } from '../types/card'

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// приоритет карточки: 0 — due/просрочена, 1 — новая, 2 — будущая
function priority(card: Card, now: Date): number {
  if (card.srs.state === 'new') return 1
  if (card.srs.due && card.srs.due <= now.toISOString()) return 0
  return 2
}

export async function getExplainCards(now: Date = new Date()): Promise<Card[]> {
  const all = await db.cards
    .filter((c) => c.explain_prompt.trim() !== '')
    .toArray()

  const buckets: Card[][] = [[], [], []]
  for (const c of all) buckets[priority(c, now)].push(c)

  return [...shuffle(buckets[0]), ...shuffle(buckets[1]), ...shuffle(buckets[2])]
}
