// --- Сборка дневной сессии: dual-track + intake cap + interleaving ---
import { db } from './db'
import { getDailyProgress } from './review'
import { ensureSprint } from './sprint'
import {
  DAILY_NEW_ACTIVE,
  DAILY_NEW_PASSIVE,
  SPRINT_COMPOSITION,
  WORK_DOMAIN,
  GENERAL_DOMAIN,
} from '../config'
import type { Card, Track } from '../types/card'

// Карточки, готовые к повторению: state learning/review с due <= now.
// due хранится ISO-строкой, лексикографическое сравнение == хронологическому.
export async function getDueCards(now: Date = new Date()): Promise<Card[]> {
  const iso = now.toISOString()
  return db.cards
    .where('srs.due')
    .belowOrEqual(iso)
    .filter((c) => c.srs.state !== 'new')
    .toArray()
}

// Новые карточки трека с составом спринта: 50% тема / 25% work / 25% general.
// Внутри бюджета трека распределяем по доменным «корзинам»; нехватку добираем
// из остального пула того же трека, чтобы бюджет был использован полностью.
async function getNewCards(
  track: Track,
  limit: number,
  theme: string,
): Promise<Card[]> {
  if (limit <= 0) return []

  const pool = await db.cards
    .where('track')
    .equals(track)
    .filter((c) => c.srs.state === 'new')
    .toArray()
  if (pool.length === 0) return []

  // корзины по доменам (тема может совпадать с work/general — приоритет у темы)
  const themeBucket = shuffle(pool.filter((c) => c.domain === theme))
  const workBucket = shuffle(
    pool.filter((c) => c.domain === WORK_DOMAIN && c.domain !== theme),
  )
  const generalBucket = shuffle(
    pool.filter((c) => c.domain === GENERAL_DOMAIN && c.domain !== theme),
  )

  const tTheme = Math.round(limit * SPRINT_COMPOSITION.theme)
  const tWork = Math.round(limit * SPRINT_COMPOSITION.work)
  const tGeneral = limit - tTheme - tWork

  const picked: Card[] = [
    ...themeBucket.slice(0, tTheme),
    ...workBucket.slice(0, tWork),
    ...generalBucket.slice(0, tGeneral),
  ]

  // добор до бюджета из оставшихся (любой домен этого трека)
  if (picked.length < limit) {
    const pickedIds = new Set(picked.map((c) => c.id))
    const rest = shuffle(pool.filter((c) => !pickedIds.has(c.id)))
    picked.push(...rest.slice(0, limit - picked.length))
  }

  return picked
}

// Fisher-Yates перемешивание (копия, исходный массив не мутируется).
function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// Interleaving: вплетаем новые карточки в повторения пропорционально,
// чтобы сессия НЕ была "сначала все новые, потом все повторения".
function interleave(reviews: Card[], news: Card[]): Card[] {
  if (reviews.length === 0) return news
  if (news.length === 0) return reviews
  const out: Card[] = []
  let ri = 0
  let ni = 0
  const total = reviews.length + news.length
  for (let i = 0; i < total; i++) {
    // выбираем ту "дорожку", что отстаёт по доле пройденного
    const reviewBehind = ri / reviews.length <= ni / news.length
    if (reviewBehind && ri < reviews.length) out.push(reviews[ri++])
    else if (ni < news.length) out.push(news[ni++])
    else out.push(reviews[ri++])
  }
  return out
}

// Mixed/Endless режим: произвольная тренировка ВНЕ расписания FSRS.
// Любой домен или 'all', включая карточки, не запланированные на сегодня.
export async function getMixedCards(
  domain: string | 'all',
  limit = 30,
): Promise<Card[]> {
  const pool =
    domain === 'all'
      ? await db.cards.toArray()
      : await db.cards.where('domain').equals(domain).toArray()
  return shuffle(pool).slice(0, limit)
}

export interface DailySession {
  queue: Card[]
  dueCount: number
  newActiveCount: number
  newPassiveCount: number
  newActiveRemaining: number
  newPassiveRemaining: number
  // в режиме grand_review приток новых карточек на паузе
  newPaused: boolean
}

// Главная сборка: повторения (без лимита) + новые в рамках остатка дневного бюджета,
// с составом спринта (50/25/25), перемешанные и взаимно вплетённые.
// На дне 50 (status grand_review) приток новых карточек ставится на паузу.
export async function buildDailySession(
  now: Date = new Date(),
): Promise<DailySession> {
  const [prog, sprint] = await Promise.all([
    getDailyProgress(now),
    ensureSprint(now),
  ])

  const newPaused = sprint.status !== 'active'
  const newActiveBudget = newPaused
    ? 0
    : Math.max(0, DAILY_NEW_ACTIVE - prog.newActive)
  const newPassiveBudget = newPaused
    ? 0
    : Math.max(0, DAILY_NEW_PASSIVE - prog.newPassive)

  const [due, newA, newP] = await Promise.all([
    getDueCards(now),
    getNewCards('active', newActiveBudget, sprint.theme),
    getNewCards('passive', newPassiveBudget, sprint.theme),
  ])

  const queue = interleave(shuffle(due), shuffle([...newA, ...newP]))

  return {
    queue,
    dueCount: due.length,
    newActiveCount: newA.length,
    newPassiveCount: newP.length,
    newActiveRemaining: newActiveBudget,
    newPassiveRemaining: newPassiveBudget,
    newPaused,
  }
}
