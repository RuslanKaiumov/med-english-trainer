// --- Flashcard: dual-track карточка ---
// Active: флип-анимация (term → определение), самооценка/свайп.
// Passive: multiple-choice (узнавание определения), авто-оценка.
// schedule=false → Mixed/Endless практика вне расписания (без записи в FSRS).
import { useEffect, useMemo, useState } from 'react'
import { Rating, type ReviewGrade } from '../lib/fsrs'
import { isTTSAvailable, speak } from '../lib/tts'
import { useSwipe } from '../hooks/useSwipe'
import type { Card } from '../types/card'

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export interface FlashcardProps {
  card: Card
  pool: Card[] // для дистракторов passive-карточек
  showRussianHint: boolean
  schedule: boolean // true — daily (оценка идёт в FSRS), false — mixed (практика)
  onComplete: (grade?: ReviewGrade) => void
}

export default function Flashcard({
  card,
  pool,
  showRussianHint,
  schedule,
  onComplete,
}: FlashcardProps) {
  return card.track === 'passive' ? (
    <PassiveCard
      key={card.id}
      card={card}
      pool={pool}
      showRussianHint={showRussianHint}
      schedule={schedule}
      onComplete={onComplete}
    />
  ) : (
    <ActiveCard
      key={card.id}
      card={card}
      showRussianHint={showRussianHint}
      schedule={schedule}
      onComplete={onComplete}
    />
  )
}

// --- Active: флип + свайп ---
function ActiveCard({
  card,
  showRussianHint,
  schedule,
  onComplete,
}: Omit<FlashcardProps, 'pool'>) {
  const [flipped, setFlipped] = useState(false)

  const { dx, dragging, handlers } = useSwipe({
    enabled: flipped, // свайп для оценки доступен после раскрытия
    threshold: 90,
    onLeft: () => onComplete(schedule ? Rating.Again : undefined),
    onRight: () => onComplete(schedule ? Rating.Good : undefined),
    onTap: () => setFlipped((f) => !f),
  })

  const rotate = dx / 18
  const hint = dx < -40 ? 'Again' : dx > 40 ? 'Good' : ''

  return (
    <div className="flex flex-col gap-4">
      <div
        {...handlers}
        onClick={() => !dragging && setFlipped((f) => !f)}
        className="select-none touch-pan-y"
        style={{
          transform: `translateX(${dx}px) rotate(${rotate}deg)`,
          transition: dragging ? 'none' : 'transform .25s',
        }}
      >
        <div style={{ perspective: 1000 }}>
          <div
            className="relative min-h-[280px] w-full"
            style={{
              transformStyle: 'preserve-3d',
              transition: 'transform .5s',
              transform: flipped ? 'rotateY(180deg)' : 'none',
            }}
          >
            {/* лицо: термин */}
            <Face hidden={flipped}>
              <Badge>{card.domain} · active</Badge>
              <div className="flex flex-1 flex-col items-center justify-center gap-3">
                <p className="text-center text-2xl font-semibold text-fg">
                  {card.term}
                </p>
                {isTTSAvailable() && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      speak(card.audio_text)
                    }}
                    className="rounded-lg border border-border px-3 py-1 text-sm text-accent active:bg-surface-2"
                  >
                    ▶ Listen
                  </button>
                )}
              </div>
              <p className="text-center text-xs text-muted">tap to reveal</p>
            </Face>

            {/* оборот: определение */}
            <Face back hidden={!flipped}>
              <Badge>{card.term}</Badge>
              <div className="flex-1 overflow-auto">
                <p className="text-sm text-fg">{card.definition}</p>
                <p className="mt-2 text-xs italic text-muted">
                  “{card.example}”
                </p>
                <p className="mt-2 text-xs text-muted">{card.context_sentence}</p>
                {showRussianHint && card.translation_ru && (
                  <p className="mt-2 text-xs text-accent/80">
                    RU: {card.translation_ru}
                  </p>
                )}
              </div>
              {hint && (
                <p
                  className={`text-center text-sm font-medium ${
                    hint === 'Again' ? 'text-danger' : 'text-accent'
                  }`}
                >
                  {hint}
                </p>
              )}
            </Face>
          </div>
        </div>
      </div>

      {/* кнопки под карточкой */}
      {!flipped ? (
        <button
          type="button"
          onClick={() => setFlipped(true)}
          className="w-full rounded-xl bg-accent py-2.5 text-sm font-medium text-bg active:bg-accent-strong"
        >
          Reveal
        </button>
      ) : schedule ? (
        <div className="grid grid-cols-4 gap-2">
          <GradeBtn label="Again" danger onClick={() => onComplete(Rating.Again)} />
          <GradeBtn label="Hard" onClick={() => onComplete(Rating.Hard)} />
          <GradeBtn label="Good" onClick={() => onComplete(Rating.Good)} />
          <GradeBtn label="Easy" onClick={() => onComplete(Rating.Easy)} />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => onComplete()}
          className="w-full rounded-xl border border-border py-2.5 text-sm text-fg active:bg-surface-2"
        >
          Next
        </button>
      )}
    </div>
  )
}

// --- Passive: multiple-choice ---
function PassiveCard({
  card,
  pool,
  showRussianHint,
  schedule,
  onComplete,
}: FlashcardProps) {
  const [picked, setPicked] = useState<string | null>(null)

  const options = useMemo(() => {
    const others = pool.filter(
      (c) => c.id !== card.id && c.definition !== card.definition,
    )
    const distractors = shuffle(others).slice(0, 3)
    return shuffle([card, ...distractors])
  }, [card, pool])

  useEffect(() => {
    setPicked(null)
  }, [card.id])

  const choose = (opt: Card) => {
    if (picked) return
    setPicked(opt.id)
    const correct = opt.id === card.id
    // даём увидеть результат, затем продвигаемся
    window.setTimeout(() => {
      onComplete(schedule ? (correct ? Rating.Good : Rating.Again) : undefined)
    }, 900)
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-2xl border border-border bg-surface p-4">
        <Badge>{card.domain} · passive</Badge>
        <div className="mt-2 flex items-center justify-between">
          <p className="text-xl font-semibold text-fg">{card.term}</p>
          {isTTSAvailable() && (
            <button
              type="button"
              onClick={() => speak(card.audio_text)}
              className="rounded-lg border border-border px-2 py-1 text-xs text-accent active:bg-surface-2"
            >
              ▶
            </button>
          )}
        </div>
        {showRussianHint && card.translation_ru && (
          <p className="mt-1 text-xs text-accent/80">RU: {card.translation_ru}</p>
        )}
        <p className="mt-1 text-xs text-muted">Choose the correct definition</p>
      </section>

      <div className="flex flex-col gap-2">
        {options.map((opt) => {
          const isCorrect = opt.id === card.id
          const isPicked = picked === opt.id
          let cls = 'border-border bg-surface text-fg'
          if (picked) {
            if (isCorrect) cls = 'border-accent/60 bg-accent/10 text-accent'
            else if (isPicked) cls = 'border-danger/60 bg-danger/10 text-danger'
            else cls = 'border-border bg-surface text-muted'
          }
          return (
            <button
              key={opt.id}
              type="button"
              disabled={!!picked}
              onClick={() => choose(opt)}
              className={`rounded-xl border p-3 text-left text-sm transition-colors ${cls}`}
            >
              {opt.definition}
            </button>
          )
        })}
      </div>
    </div>
  )
}

// --- мелкие части ---
function Face({
  children,
  back,
  hidden,
}: {
  children: React.ReactNode
  back?: boolean
  hidden?: boolean
}) {
  return (
    <div
      aria-hidden={hidden}
      className="absolute inset-0 flex flex-col gap-2 rounded-2xl border border-border bg-surface p-4"
      style={{
        backfaceVisibility: 'hidden',
        transform: back ? 'rotateY(180deg)' : undefined,
      }}
    >
      {children}
    </div>
  )
}

function Badge({ children }: { children: React.ReactNode }) {
  return (
    <span className="text-[11px] uppercase tracking-wide text-muted">
      {children}
    </span>
  )
}

function GradeBtn({
  label,
  onClick,
  danger,
}: {
  label: string
  onClick: () => void
  danger?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-xl border py-2 text-xs active:bg-surface-2 ${
        danger ? 'border-danger/40 text-danger' : 'border-border text-fg'
      }`}
    >
      {label}
    </button>
  )
}
