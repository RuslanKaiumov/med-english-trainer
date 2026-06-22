// --- LearnSession: дневная сессия и Mixed-практика ---
// daily: очередь из buildDailySession (dual-track + interleaving), оценки идут в FSRS.
// mixed: произвольная тренировка по домену/всем, ВНЕ расписания (без записи в FSRS).
import { useCallback, useEffect, useState } from 'react'
import { buildDailySession, getMixedCards } from '../db/session'
import { applyReview } from '../db/review'
import { type ReviewGrade } from '../lib/fsrs'
import { trackConfig } from '../config/track.config'
import Flashcard from './Flashcard'
import type { Card } from '../types/card'

export interface LearnSessionProps {
  mode: 'daily' | 'mixed'
  showRussianHint: boolean
  onProgress?: () => void // дернуть обновление дашборда
}

export default function LearnSession({
  mode,
  showRussianHint,
  onProgress,
}: LearnSessionProps) {
  const [queue, setQueue] = useState<Card[] | null>(null)
  const [pool, setPool] = useState<Card[]>([])
  const [idx, setIdx] = useState(0)
  const [done, setDone] = useState(0)
  const [domain, setDomain] = useState<string>('all')

  const loadDaily = useCallback(async () => {
    const [session, all] = await Promise.all([
      buildDailySession(),
      getMixedCards('all', 100000),
    ])
    setPool(all)
    setQueue(session.queue)
    setIdx(0)
    setDone(0)
  }, [])

  const loadMixed = useCallback(async (dom: string) => {
    const [cards, all] = await Promise.all([
      getMixedCards(dom, 30),
      getMixedCards('all', 100000),
    ])
    setPool(all)
    setQueue(cards)
    setIdx(0)
    setDone(0)
  }, [])

  useEffect(() => {
    if (mode === 'daily') void loadDaily()
    else void loadMixed(domain)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode])

  const schedule = mode === 'daily'
  const card = queue && idx < queue.length ? queue[idx] : null

  const complete = useCallback(
    async (grade?: ReviewGrade) => {
      if (card && schedule && grade !== undefined) {
        await applyReview(card.id, grade)
        onProgress?.()
      }
      setDone((d) => d + 1)
      setIdx((i) => i + 1)
    },
    [card, schedule, onProgress],
  )

  // выбор домена в mixed
  if (mode === 'mixed') {
    return (
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-1.5">
          <DomainChip
            id="all"
            label="all"
            active={domain === 'all'}
            onClick={() => {
              setDomain('all')
              void loadMixed('all')
            }}
          />
          {trackConfig.domains.map((d) => (
            <DomainChip
              key={d.id}
              id={d.id}
              label={d.label}
              active={domain === d.id}
              onClick={() => {
                setDomain(d.id)
                void loadMixed(d.id)
              }}
            />
          ))}
        </div>
        <SessionBody
          queue={queue}
          card={card}
          pool={pool}
          idx={idx}
          done={done}
          schedule={schedule}
          showRussianHint={showRussianHint}
          onComplete={complete}
          onRestart={() => loadMixed(domain)}
        />
      </div>
    )
  }

  return (
    <SessionBody
      queue={queue}
      card={card}
      pool={pool}
      idx={idx}
      done={done}
      schedule={schedule}
      showRussianHint={showRussianHint}
      onComplete={complete}
      onRestart={loadDaily}
    />
  )
}

function SessionBody({
  queue,
  card,
  pool,
  idx,
  done,
  schedule,
  showRussianHint,
  onComplete,
  onRestart,
}: {
  queue: Card[] | null
  card: Card | null
  pool: Card[]
  idx: number
  done: number
  schedule: boolean
  showRussianHint: boolean
  onComplete: (g?: ReviewGrade) => void
  onRestart: () => void
}) {
  if (!queue) return <p className="px-1 text-sm text-muted">Loading…</p>

  if (queue.length === 0) {
    return (
      <div className="rounded-2xl border border-border bg-surface p-6 text-center">
        <p className="text-sm text-fg">Nothing to review right now.</p>
        <p className="mt-1 text-xs text-muted">
          {schedule
            ? 'No due cards and daily new-intake reached. Try Mixed practice.'
            : 'No cards in this domain.'}
        </p>
      </div>
    )
  }

  if (!card) {
    return (
      <div className="rounded-2xl border border-border bg-surface p-6 text-center">
        <p className="text-base font-semibold text-accent">Session complete</p>
        <p className="mt-1 text-sm text-muted">{done} cards reviewed</p>
        <button
          type="button"
          onClick={onRestart}
          className="mt-4 rounded-xl bg-accent px-4 py-2 text-sm font-medium text-bg active:bg-accent-strong"
        >
          New session
        </button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      {/* прогресс сессии */}
      <div className="flex items-center justify-between">
        <span className="text-[11px] uppercase tracking-wide text-muted">
          {idx + 1} / {queue.length}
        </span>
        <div className="h-1.5 w-32 overflow-hidden rounded-full bg-surface-2">
          <div
            className="h-full bg-accent transition-all"
            style={{ width: `${(idx / queue.length) * 100}%` }}
          />
        </div>
      </div>
      <Flashcard
        card={card}
        pool={pool}
        showRussianHint={showRussianHint}
        schedule={schedule}
        onComplete={onComplete}
      />
    </div>
  )
}

function DomainChip({
  label,
  active,
  onClick,
}: {
  id: string
  label: string
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full px-2.5 py-1 text-[11px] ${
        active
          ? 'bg-accent/15 text-accent'
          : 'border border-border text-muted'
      }`}
    >
      {label}
    </button>
  )
}
