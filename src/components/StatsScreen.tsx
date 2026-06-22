// --- StatsScreen: mastery, прогноз FSRS, перенос прогресса, настройки ---
import { useCallback, useEffect, useRef, useState } from 'react'
import { getStats, type Stats } from '../db/stats'
import { exportProgress, importProgress } from '../db/transfer'

export default function StatsScreen({
  version,
  showRussianHint,
  onToggleRu,
  onChanged,
}: {
  version: number
  showRussianHint: boolean
  onToggleRu: (v: boolean) => void
  onChanged: () => void
}) {
  const [stats, setStats] = useState<Stats | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const load = useCallback(async () => {
    setStats(await getStats())
  }, [])

  useEffect(() => {
    void load()
  }, [load, version])

  const doExport = useCallback(async () => {
    const data = await exportProgress()
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: 'application/json',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `english-trainer-progress-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
    setMsg('Progress exported.')
  }, [])

  const doImport = useCallback(
    async (file: File) => {
      try {
        const text = await file.text()
        const res = await importProgress(JSON.parse(text))
        setMsg(`Imported ${res.cards} cards, ${res.meta} settings.`)
        onChanged()
        await load()
      } catch (e) {
        setMsg(`Import failed: ${(e as Error).message}`)
      }
    },
    [onChanged, load],
  )

  if (!stats) return <p className="px-1 text-sm text-muted">Loading…</p>

  const maxForecast = Math.max(1, ...stats.forecast.map((f) => f.count))

  return (
    <div className="flex flex-col gap-4">
      {/* Mastery */}
      <section className="grid grid-cols-2 gap-2 text-center">
        <Stat label="learned (active)" value={stats.learnedActive} accent />
        <Stat label="learned (passive)" value={stats.learnedPassive} accent />
        <Stat label="mastered" value={stats.mastered} />
        <Stat label="total cards" value={stats.total} />
        <Stat label="streak" value={stats.streak} />
        <Stat label="longest streak" value={stats.longestStreak} />
      </section>

      {/* Прогноз FSRS */}
      <section className="rounded-2xl border border-border bg-surface p-4">
        <span className="text-[11px] uppercase tracking-wide text-muted">
          Review forecast (7 days)
        </span>
        <div className="mt-3 flex items-end justify-between gap-1.5" style={{ height: 90 }}>
          {stats.forecast.map((f) => (
            <div key={f.label} className="flex flex-1 flex-col items-center gap-1">
              <span className="text-[10px] text-muted">{f.count}</span>
              <div
                className="w-full rounded-t bg-accent/70"
                style={{ height: `${(f.count / maxForecast) * 60}px` }}
              />
              <span className="text-[10px] text-muted">{f.label}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Настройки */}
      <section className="rounded-2xl border border-border bg-surface p-4">
        <span className="text-[11px] uppercase tracking-wide text-muted">
          Settings
        </span>
        <label className="mt-3 flex items-center justify-between">
          <span className="text-sm text-fg">Show Russian hint</span>
          <button
            type="button"
            role="switch"
            aria-checked={showRussianHint}
            onClick={() => onToggleRu(!showRussianHint)}
            className={`relative h-6 w-11 rounded-full transition-colors ${
              showRussianHint ? 'bg-accent' : 'bg-surface-2'
            }`}
          >
            <span
              className={`absolute top-0.5 h-5 w-5 rounded-full bg-fg transition-transform ${
                showRussianHint ? 'translate-x-5' : 'translate-x-0.5'
              }`}
            />
          </button>
        </label>
        <p className="mt-1 text-[11px] text-muted">
          Off by default → EN→EN training.
        </p>
      </section>

      {/* Перенос прогресса */}
      <section className="rounded-2xl border border-border bg-surface p-4">
        <span className="text-[11px] uppercase tracking-wide text-muted">
          Progress backup
        </span>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={doExport}
            className="rounded-xl border border-border py-2 text-sm text-fg active:bg-surface-2"
          >
            Export JSON
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="rounded-xl border border-border py-2 text-sm text-fg active:bg-surface-2"
          >
            Import JSON
          </button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="application/json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void doImport(f)
            e.target.value = ''
          }}
        />
        <p className="mt-2 text-[11px] text-muted">
          No cloud. Move the file to another device to transfer progress.
        </p>
        {msg && <p className="mt-2 text-xs text-accent">{msg}</p>}
      </section>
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
