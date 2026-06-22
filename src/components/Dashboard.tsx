// --- Dashboard: чистый минималистичный экран обзора ---
// День спринта, остаток дневных лимитов, серия (streak), mastery, фраза дня,
// вход в дневную сессию. Внизу — свёрнутые dev-контролы спринта.
import { useCallback, useEffect, useState } from 'react'
import { buildDailySession, type DailySession } from '../db/session'
import { getPhraseOfTheDay } from '../db/phrase'
import { getStats, type Stats } from '../db/stats'
import {
  getSprintState,
  saveSprintState,
  buildGrandReview,
  gradeGrandReview,
  type SprintState,
} from '../db/sprint'
import { SPRINT_LENGTH_DAYS } from '../config'
import { isTTSAvailable, speak } from '../lib/tts'
import type { Card } from '../types/card'

export default function Dashboard({
  version,
  onStart,
}: {
  version: number
  onStart: () => void
}) {
  const [sprint, setSprint] = useState<SprintState | null>(null)
  const [session, setSession] = useState<DailySession | null>(null)
  const [phrase, setPhrase] = useState<Card | null>(null)
  const [stats, setStats] = useState<Stats | null>(null)
  const [grandMsg, setGrandMsg] = useState<string | null>(null)

  const load = useCallback(async () => {
    const [sp, ss, ph, st] = await Promise.all([
      getSprintState(),
      buildDailySession(),
      getPhraseOfTheDay(),
      getStats(),
    ])
    setSprint(sp)
    setSession(ss)
    setPhrase(ph)
    setStats(st)
  }, [])

  useEffect(() => {
    void load()
  }, [load, version])

  // --- DEV-контролы спринта ---
  const devSetDay = useCallback(
    async (day: number) => {
      const st = await getSprintState()
      if (!st) return
      st.activeDays = day
      st.status = day >= SPRINT_LENGTH_DAYS ? 'grand_review' : 'active'
      await saveSprintState(st)
      setGrandMsg(null)
      await load()
    },
    [load],
  )
  const devGrand = useCallback(async () => {
    const gr = await buildGrandReview()
    setGrandMsg(
      `Grand Review: ${gr.current.length} current + ${gr.crossSprint.length} cross-sprint`,
    )
  }, [])
  const devGrade = useCallback(
    async (c: number, t: number) => {
      const out = await gradeGrandReview(c, t)
      setGrandMsg(
        `${(out.accuracy * 100).toFixed(0)}% → ${
          out.passed ? `passed, sprint ${out.state.index}` : 'failed'
        }`,
      )
      await load()
    },
    [load],
  )

  return (
    <div className="flex flex-col gap-4">
      {/* Спринт */}
      {sprint && (
        <section className="rounded-2xl border border-border bg-surface p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wide text-muted">
              Sprint {sprint.index} · {sprint.theme}
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] ${
                sprint.status === 'grand_review'
                  ? 'bg-warning/20 text-warning'
                  : 'bg-accent/15 text-accent'
              }`}
            >
              {sprint.status}
            </span>
          </div>
          <div className="mt-2 flex items-end justify-between">
            <span className="text-sm text-fg">
              Day {sprint.activeDays} / {SPRINT_LENGTH_DAYS}
            </span>
            <span className="text-xs text-muted">unlocked: {sprint.unlocked}</span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
            <div
              className="h-full bg-accent"
              style={{
                width: `${Math.min(100, (sprint.activeDays / SPRINT_LENGTH_DAYS) * 100)}%`,
              }}
            />
          </div>
        </section>
      )}

      {/* Быстрые метрики */}
      {stats && (
        <section className="grid grid-cols-3 gap-2 text-center">
          <Stat label="streak" value={stats.streak} accent />
          <Stat label="due today" value={stats.dueToday} />
          <Stat label="mastered" value={stats.mastered} />
        </section>
      )}

      {/* Остаток дневных лимитов */}
      {session && (
        <section className="rounded-2xl border border-border bg-surface p-4">
          <span className="text-[11px] uppercase tracking-wide text-muted">
            Today's intake
          </span>
          <div className="mt-2 flex justify-between text-sm text-fg">
            <span>
              active{' '}
              <span className="text-accent">{session.newActiveRemaining}</span> left
            </span>
            <span>
              passive{' '}
              <span className="text-accent">{session.newPassiveRemaining}</span> left
            </span>
            <span className="text-muted">due {session.dueCount}</span>
          </div>
          {session.newPaused && (
            <p className="mt-2 text-xs text-warning">
              New cards paused — Grand Review time.
            </p>
          )}
        </section>
      )}

      {/* Фраза дня */}
      {phrase && (
        <section className="rounded-2xl border border-border bg-surface p-4">
          <div className="mb-1 flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wide text-muted">
              Phrase of the day
            </span>
            {isTTSAvailable() && (
              <button
                type="button"
                onClick={() => speak(phrase.audio_text)}
                className="rounded-lg border border-border px-2 py-1 text-xs text-accent active:bg-surface-2"
              >
                ▶ Listen
              </button>
            )}
          </div>
          <p className="text-base font-medium text-fg">{phrase.term}</p>
          <p className="mt-1 text-sm text-muted">{phrase.definition}</p>
        </section>
      )}

      {/* Старт сессии */}
      <button
        type="button"
        onClick={onStart}
        className="w-full rounded-2xl bg-accent py-3.5 text-sm font-semibold text-bg active:bg-accent-strong"
      >
        Start daily session
      </button>

      {/* DEV: контролы спринта */}
      {sprint && (
        <details className="rounded-xl border border-border bg-surface/50 p-3 text-xs">
          <summary className="cursor-pointer text-muted">dev · sprint controls</summary>
          <div className="mt-2 flex flex-wrap gap-2">
            <DevBtn label="Day +1" onClick={() => devSetDay(sprint.activeDays + 1)} />
            <DevBtn label="Jump to 50" onClick={() => devSetDay(SPRINT_LENGTH_DAYS)} />
            <DevBtn label="Reset to 1" onClick={() => devSetDay(1)} />
            {sprint.status === 'grand_review' && (
              <>
                <DevBtn label="Build GR" onClick={devGrand} />
                <DevBtn label="Pass 90%" onClick={() => devGrade(9, 10)} />
                <DevBtn label="Fail 50%" onClick={() => devGrade(5, 10)} />
              </>
            )}
          </div>
          {grandMsg && <p className="mt-2 text-accent">{grandMsg}</p>}
        </details>
      )}
    </div>
  )
}

function Stat({
  label,
  value,
  accent,
}: {
  label: string
  value: number | string
  accent?: boolean
}) {
  return (
    <div className="rounded-xl border border-border bg-surface py-3">
      <div className={`text-lg font-semibold ${accent ? 'text-accent' : 'text-fg'}`}>
        {value}
      </div>
      <div className="text-[11px] text-muted">{label}</div>
    </div>
  )
}

function DevBtn({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-lg border border-border px-2 py-1 text-[11px] text-muted active:bg-surface-2"
    >
      {label}
    </button>
  )
}
