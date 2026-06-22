// --- Сводная статистика прогресса ---
import { db } from './db'
import { getStreak } from './review'
import { dayKey } from '../lib/dates'
import type { Card } from '../types/card'

// порог «освоено»: стабильность FSRS в днях, при которой интервал считается длинным
const MASTERY_STABILITY_DAYS = 21

export interface ForecastDay {
  label: string // напр. "Mon" или "Today"
  count: number
}

export interface Stats {
  total: number
  learnedActive: number // active, выведенные из состояния new
  learnedPassive: number
  mastered: number // длинный интервал FSRS
  dueToday: number
  streak: number
  longestStreak: number
  forecast: ForecastDay[] // due по дням на неделю вперёд
}

function endOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999)
}

export async function getStats(now: Date = new Date()): Promise<Stats> {
  const [cards, streak] = await Promise.all([db.cards.toArray(), getStreak()])

  let learnedActive = 0
  let learnedPassive = 0
  let mastered = 0
  let dueToday = 0
  const todayEnd = endOfDay(now).toISOString()

  // прогноз: 7 дней вперёд (включая сегодня), ключ — dayKey
  const buckets = new Map<string, number>()
  const labels: { key: string; label: string }[] = []
  const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  for (let i = 0; i < 7; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i)
    const key = dayKey(d)
    buckets.set(key, 0)
    labels.push({ key, label: i === 0 ? 'Today' : weekday[d.getDay()] })
  }

  for (const c of cards as Card[]) {
    if (c.srs.state !== 'new') {
      if (c.track === 'active') learnedActive += 1
      else learnedPassive += 1
    }
    if (c.srs.state === 'review' && c.srs.stability >= MASTERY_STABILITY_DAYS) {
      mastered += 1
    }
    if (c.srs.due) {
      if (c.srs.due <= todayEnd) dueToday += 1
      const dueKey = dayKey(new Date(c.srs.due))
      if (buckets.has(dueKey)) buckets.set(dueKey, (buckets.get(dueKey) ?? 0) + 1)
    }
  }

  return {
    total: cards.length,
    learnedActive,
    learnedPassive,
    mastered,
    dueToday,
    streak: streak.current,
    longestStreak: streak.longest,
    forecast: labels.map((l) => ({ label: l.label, count: buckets.get(l.key) ?? 0 })),
  }
}
