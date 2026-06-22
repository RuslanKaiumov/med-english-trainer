// --- Explain-it: репетиция интервью ---
// Карточка с непустым explain_prompt: показываем вопрос, пользователь отвечает
// голосом (STT) ИЛИ текстом (fallback), затем раскрываем эталонное определение,
// пример и покрытие ключевых терминов (что прозвучало / что упущено).
import { useCallback, useEffect, useRef, useState } from 'react'
import { getExplainCards } from '../db/explain'
import { applyReview } from '../db/review'
import { Rating, type ReviewGrade } from '../lib/fsrs'
import {
  extractKeyTerms,
  matchCoverage,
  coverageScore,
  type TermCoverage,
} from '../lib/keyterms'
import { isTTSAvailable, speak } from '../lib/tts'
import { useSpeechRecognition } from '../hooks/useSpeechRecognition'
import type { Card } from '../types/card'

export default function ExplainIt() {
  const [cards, setCards] = useState<Card[] | null>(null)
  const [idx, setIdx] = useState(0)
  const [answer, setAnswer] = useState('')
  const [revealed, setRevealed] = useState(false)
  const [coverage, setCoverage] = useState<TermCoverage[]>([])
  const stt = useSpeechRecognition('en-US')
  const mergedRef = useRef(false)

  const load = useCallback(async () => {
    const c = await getExplainCards()
    setCards(c)
    setIdx(0)
    setAnswer('')
    setRevealed(false)
    setCoverage([])
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const card = cards && cards.length > 0 ? cards[idx % cards.length] : null

  // когда прослушивание завершилось — один раз вливаем распознанный текст в ответ
  useEffect(() => {
    if (stt.listening) {
      mergedRef.current = false
      return
    }
    if (!mergedRef.current && stt.transcript.trim()) {
      mergedRef.current = true
      setAnswer((a) => (a.trim() ? a.trim() + ' ' : '') + stt.transcript.trim())
      stt.reset()
    }
  }, [stt.listening, stt.transcript, stt])

  const toggleMic = useCallback(() => {
    if (stt.listening) stt.stop()
    else {
      stt.reset()
      stt.start()
    }
  }, [stt])

  const reveal = useCallback(() => {
    if (!card) return
    if (stt.listening) stt.stop()
    const kt = extractKeyTerms(card)
    setCoverage(matchCoverage(answer, kt))
    setRevealed(true)
  }, [card, answer, stt])

  const next = useCallback(
    async (grade?: ReviewGrade) => {
      if (card && grade !== undefined) await applyReview(card.id, grade)
      setAnswer('')
      setRevealed(false)
      setCoverage([])
      stt.reset()
      setIdx((i) => i + 1)
    },
    [card, stt],
  )

  if (!cards) {
    return <p className="px-1 text-sm text-muted">Loading…</p>
  }
  if (!card) {
    return (
      <p className="px-1 text-sm text-muted">
        No Explain-it cards in this set (cards with a non-empty prompt).
      </p>
    )
  }

  const score = coverageScore(coverage)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <span className="text-[11px] uppercase tracking-wide text-muted">
          Explain-it · {(idx % cards.length) + 1}/{cards.length}
        </span>
        <span className="text-[11px] text-muted">
          {card.track} · {card.domain}
        </span>
      </div>

      {/* Вопрос */}
      <section className="rounded-2xl border border-border bg-surface p-4">
        <div className="flex items-start justify-between gap-2">
          <p className="text-base font-medium text-fg">{card.explain_prompt}</p>
          {isTTSAvailable() && (
            <button
              type="button"
              onClick={() => speak(card.audio_text)}
              className="shrink-0 rounded-lg border border-border px-2 py-1 text-xs text-accent active:bg-surface-2"
            >
              ▶
            </button>
          )}
        </div>
        <p className="mt-1 text-xs text-muted">Topic: {card.term}</p>
      </section>

      {/* Ответ: голос или текст */}
      {!revealed && (
        <section className="rounded-2xl border border-border bg-surface p-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wide text-muted">
              Your answer
            </span>
            {stt.supported ? (
              <button
                type="button"
                onClick={toggleMic}
                className={`rounded-lg border px-2 py-1 text-xs ${
                  stt.listening
                    ? 'border-danger/50 text-danger'
                    : 'border-border text-accent'
                } active:bg-surface-2`}
              >
                {stt.listening ? '■ Stop' : '● Speak'}
              </button>
            ) : (
              <span className="text-[10px] text-muted">voice n/a — type</span>
            )}
          </div>

          <textarea
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            placeholder="Speak or type your explanation…"
            rows={4}
            className="w-full resize-none rounded-xl border border-border bg-surface-2 p-3 text-sm text-fg outline-none placeholder:text-muted focus:border-accent"
          />

          {/* живой превью распознавания */}
          {stt.listening && (
            <p className="mt-2 text-xs text-muted">
              {stt.transcript}{' '}
              <span className="italic opacity-60">{stt.interim}</span>
              <span className="ml-1 animate-pulse text-accent">●</span>
            </p>
          )}
          {stt.error && (
            <p className="mt-2 text-xs text-danger">STT: {stt.error}</p>
          )}

          <button
            type="button"
            onClick={reveal}
            className="mt-3 w-full rounded-xl bg-accent py-2.5 text-sm font-medium text-bg active:bg-accent-strong"
          >
            Reveal reference
          </button>
        </section>
      )}

      {/* Раскрытие эталона */}
      {revealed && (
        <section className="rounded-2xl border border-border bg-surface p-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wide text-muted">
              Reference
            </span>
            <span
              className={`text-xs font-medium ${
                score >= 0.6 ? 'text-accent' : 'text-warning'
              }`}
            >
              coverage {Math.round(score * 100)}%
            </span>
          </div>

          <p className="text-sm text-fg">{card.definition}</p>
          <p className="mt-2 text-xs italic text-muted">“{card.example}”</p>

          {/* ключевые термины: зелёные — прозвучали, серые — упущены */}
          <div className="mt-3 flex flex-wrap gap-1.5">
            {coverage.map((c) => (
              <span
                key={c.term}
                className={`rounded-full px-2 py-0.5 text-[11px] ${
                  c.hit
                    ? 'bg-accent/15 text-accent'
                    : 'bg-surface-2 text-muted line-through'
                }`}
              >
                {c.term}
              </span>
            ))}
          </div>

          {answer.trim() && (
            <p className="mt-3 border-t border-border pt-2 text-xs text-muted">
              You said: {answer.trim()}
            </p>
          )}

          {/* оценка → FSRS */}
          <div className="mt-4 grid grid-cols-4 gap-2">
            <RateBtn label="Again" danger onClick={() => next(Rating.Again)} />
            <RateBtn label="Hard" onClick={() => next(Rating.Hard)} />
            <RateBtn label="Good" onClick={() => next(Rating.Good)} />
            <RateBtn label="Easy" onClick={() => next(Rating.Easy)} />
          </div>
          <button
            type="button"
            onClick={() => next()}
            className="mt-2 w-full rounded-xl border border-border py-2 text-xs text-muted active:bg-surface-2"
          >
            Skip (no rating)
          </button>
        </section>
      )}
    </div>
  )
}

function RateBtn({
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
