// --- App shell ---
// Тёмный mobile-first каркас + роутинг по вкладкам: Home (дашборд), Learn
// (свайп-карточки: daily / mixed), Explain (репетиция интервью), Stats (метрики,
// прогноз, импорт/экспорт, настройки).
import { useCallback, useEffect, useState } from 'react'
import { ensureSeeded } from './db/cards'
import { ensureSprint } from './db/sprint'
import { getSettings, updateSettings } from './db/settings'
import { warmUpVoices } from './lib/tts'
import { trackConfig } from './config/track.config'
import Dashboard from './components/Dashboard'
import LearnSession from './components/LearnSession'
import ExplainIt from './components/ExplainIt'
import StatsScreen from './components/StatsScreen'

type NavKey = 'dashboard' | 'learn' | 'explain' | 'stats'

const NAV: { key: NavKey; label: string }[] = [
  { key: 'dashboard', label: 'Home' },
  { key: 'learn', label: 'Learn' },
  { key: 'explain', label: 'Explain' },
  { key: 'stats', label: 'Stats' },
]

function App() {
  const [tab, setTab] = useState<NavKey>('dashboard')
  const [learnMode, setLearnMode] = useState<'daily' | 'mixed'>('daily')
  const [showRu, setShowRu] = useState(false)
  const [version, setVersion] = useState(0)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const bump = useCallback(() => setVersion((v) => v + 1), [])

  useEffect(() => {
    warmUpVoices()
    let cancelled = false
    ;(async () => {
      try {
        await ensureSeeded()
        await ensureSprint()
        const s = await getSettings()
        if (cancelled) return
        setShowRu(s.showRussianHint)
        setReady(true)
      } catch (e) {
        if (!cancelled) setError((e as Error).message)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const toggleRu = useCallback(async (v: boolean) => {
    setShowRu(v)
    await updateSettings({ showRussianHint: v })
  }, [])

  return (
    <div className="mx-auto flex min-h-full max-w-md flex-col bg-bg">
      {/* Шапка */}
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-bg/80 px-4 py-3 backdrop-blur">
        <div className="flex items-center gap-2">
          <span className="inline-block h-6 w-6 rounded-md border-2 border-accent" />
          <h1 className="text-base font-semibold tracking-tight text-fg">
            English Trainer
          </h1>
        </div>
        <span className="text-xs text-muted">{trackConfig.specialtyLabel}</span>
      </header>

      {/* Контент */}
      <main className="flex flex-1 flex-col gap-4 px-4 py-5">
        {error && <p className="text-sm text-danger">DB error: {error}</p>}
        {!ready && !error && <p className="text-sm text-muted">Initializing…</p>}

        {ready && tab === 'dashboard' && (
          <Dashboard
            version={version}
            onStart={() => {
              setLearnMode('daily')
              setTab('learn')
            }}
          />
        )}

        {ready && tab === 'learn' && (
          <>
            {/* переключатель daily / mixed */}
            <div className="grid grid-cols-2 gap-2">
              <Seg
                label="Daily"
                active={learnMode === 'daily'}
                onClick={() => setLearnMode('daily')}
              />
              <Seg
                label="Mixed practice"
                active={learnMode === 'mixed'}
                onClick={() => setLearnMode('mixed')}
              />
            </div>
            <LearnSession
              key={learnMode}
              mode={learnMode}
              showRussianHint={showRu}
              onProgress={bump}
            />
          </>
        )}

        {ready && tab === 'explain' && <ExplainIt />}

        {ready && tab === 'stats' && (
          <StatsScreen
            version={version}
            showRussianHint={showRu}
            onToggleRu={toggleRu}
            onChanged={bump}
          />
        )}
      </main>

      {/* Нижняя навигация */}
      <nav className="sticky bottom-0 grid grid-cols-4 border-t border-border bg-surface">
        {NAV.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => {
              setTab(item.key)
              if (item.key === 'dashboard' || item.key === 'stats') bump()
            }}
            className={`flex flex-col items-center gap-1 py-3 text-xs transition-colors ${
              tab === item.key ? 'text-accent' : 'text-muted'
            }`}
          >
            {item.label}
          </button>
        ))}
      </nav>
    </div>
  )
}

function Seg({
  label,
  active,
  onClick,
}: {
  label: string
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-xl border py-2 text-sm transition-colors ${
        active
          ? 'border-accent bg-accent/10 text-accent'
          : 'border-border text-muted'
      }`}
    >
      {label}
    </button>
  )
}

export default App
