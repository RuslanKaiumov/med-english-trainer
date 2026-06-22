// =============================================================================
// Генератор карточек (Anthropic API) — Шаг 7.
// Что: генерирует новые карточки строго в схеме Card, используя seed как эталон
//      формата, и пишет JSON-бандл, готовый к слиянию (append-merge) в приложении.
// Зачем: наполнять спринты без ручного труда; темы/раскладка/seed берутся из
//        единого конфига src/config/track.config.ts (тот же источник правды).
// Как запускать:
//   node scripts/generate_cards.js <theme> [count] [--out file] [--model m] [--dry-run]
//   пример:  node scripts/generate_cards.js stats 40
// Ключ: ANTHROPIC_API_KEY из .env (никогда не хардкодить и не коммитить).
// =============================================================================
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dirname, join, resolve } from 'node:path'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(__dirname, '..')
const DATA_DIR = join(ROOT, 'src', 'data')

const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages'
const ANTHROPIC_VERSION = '2023-06-01'
const DEFAULT_MODEL = 'claude-sonnet-4-6'

// --- .env загрузка (без зависимостей) ---
function loadEnv() {
  const envPath = join(ROOT, '.env')
  if (!existsSync(envPath)) return
  for (const line of readFileSync(envPath, 'utf8').split('\n')) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line)
    if (!m) continue
    const key = m[1]
    let val = m[2].trim().replace(/^["']|["']$/g, '')
    if (process.env[key] === undefined) process.env[key] = val
  }
}

// --- разбор аргументов ---
function parseArgs(argv) {
  const args = { theme: null, count: 40, out: null, model: DEFAULT_MODEL, dryRun: false }
  const positional = []
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--dry-run') args.dryRun = true
    else if (a === '--out') args.out = argv[++i]
    else if (a === '--model') args.model = argv[++i]
    else positional.push(a)
  }
  if (positional[0]) args.theme = positional[0]
  if (positional[1]) args.count = parseInt(positional[1], 10) || args.count
  return args
}

// --- загрузка всех существующих бандлов (для дедупа и примеров) ---
function loadExisting() {
  const cards = []
  if (!existsSync(DATA_DIR)) return cards
  for (const f of readdirSync(DATA_DIR)) {
    if (!f.endsWith('.json')) continue
    try {
      const b = JSON.parse(readFileSync(join(DATA_DIR, f), 'utf8'))
      if (Array.isArray(b.cards)) cards.push(...b.cards)
    } catch {
      /* пропускаем некорректные */
    }
  }
  return cards
}

const norm = (s) => String(s || '').trim().toLowerCase()

function slug(s) {
  return norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)
}

const EMPTY_SRS = {
  state: 'new',
  due: null,
  stability: 0,
  difficulty: 0,
  reps: 0,
  lapses: 0,
  last_seen: null,
}

// --- схема инструмента для structured output ---
function emitCardsTool() {
  return {
    name: 'emit_cards',
    description: 'Return the generated flashcards strictly in the required schema.',
    input_schema: {
      type: 'object',
      properties: {
        cards: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              track: { type: 'string', enum: ['active', 'passive'] },
              term: { type: 'string' },
              definition: { type: 'string', description: 'English definition.' },
              example: { type: 'string' },
              context_sentence: { type: 'string' },
              translation_ru: { type: 'string' },
              audio_text: { type: 'string' },
              explain_prompt: {
                type: 'string',
                description: 'Interview-style prompt, or empty string for a plain card.',
              },
              tags: { type: 'array', items: { type: 'string' } },
            },
            required: [
              'track', 'term', 'definition', 'example',
              'context_sentence', 'audio_text', 'explain_prompt', 'tags',
            ],
          },
        },
      },
      required: ['cards'],
    },
  }
}

function buildPrompt(domain, count, examples, theme) {
  const sample = JSON.stringify(examples.slice(0, 3), null, 2)
  return [
    `You generate professional-English flashcards for a Data/Marketing/ML specialist.`,
    `Target user level B2-C2, preparing for relocation and interviews in English.`,
    ``,
    `Generate exactly ${count} cards for domain "${domain}" (current sprint theme: "${theme}").`,
    `English is the medium; definitions, examples and context are in English.`,
    `Mix tracks: some "active" (productive recall of key terms/phrases) and some`,
    `"passive" (recognition). For ~40% of cards include a non-empty interview-style`,
    `explain_prompt; for the rest use an empty string.`,
    `Keep audio_text as a short spoken form of the term. tags: 2-4 short topic tags.`,
    `Do NOT include id or srs — they are assigned by the pipeline.`,
    `Match the quality and format of these reference cards:`,
    sample,
  ].join('\n')
}

async function callAnthropic({ apiKey, model, domain, count, examples, theme }) {
  const body = {
    model,
    max_tokens: 8000,
    system:
      'You are a precise content generator. Always call the emit_cards tool with ' +
      'cards strictly matching the schema. No prose outside the tool call.',
    tools: [emitCardsTool()],
    tool_choice: { type: 'tool', name: 'emit_cards' },
    messages: [{ role: 'user', content: buildPrompt(domain, count, examples, theme) }],
  }
  const res = await fetch(ANTHROPIC_URL, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': ANTHROPIC_VERSION,
    },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    throw new Error(`Anthropic API ${res.status}: ${await res.text()}`)
  }
  const data = await res.json()
  const tool = (data.content || []).find((c) => c.type === 'tool_use')
  if (!tool?.input?.cards) throw new Error('No cards in API response')
  return tool.input.cards
}

// --dry-run: локальные карточки-заглушки (для проверки пайплайна без сети)
function fakeCards(domain, count, theme) {
  return Array.from({ length: count }, (_, i) => ({
    track: i % 3 === 0 ? 'active' : 'passive',
    term: `${domain} sample term ${i + 1} (${theme})`,
    definition: `Placeholder English definition for ${domain} concept ${i + 1}.`,
    example: `example_${i + 1}()`,
    context_sentence: `In context, ${domain} concept ${i + 1} matters here.`,
    translation_ru: `заглушка ${i + 1}`,
    audio_text: `${domain} term ${i + 1}`,
    explain_prompt: i % 2 === 0 ? `Explain ${domain} concept ${i + 1}.` : '',
    tags: [domain, 'generated'],
  }))
}

async function main() {
  loadEnv()
  const args = parseArgs(process.argv.slice(2))

  // конфиг — единый источник тем/раскладки/seed
  const cfgMod = await import(
    pathToFileURL(join(ROOT, 'src', 'config', 'track.config.ts'))
  )
  const cfg = cfgMod.trackConfig

  const theme = args.theme || cfg.sprintThemes[0]
  const count = args.count

  // раскладка 50/25/25 → числа по корзинам
  const nTheme = Math.round(count * cfg.composition.theme)
  const nWork = Math.round(count * cfg.composition.work)
  const nGeneral = count - nTheme - nWork
  const buckets = [
    { domain: theme, n: nTheme },
    { domain: cfg.roles.work, n: nWork },
    { domain: cfg.roles.general, n: nGeneral },
  ]

  const existing = loadExisting()
  const existingTerms = new Set(existing.map((c) => norm(c.term)))
  const existingIds = new Set(existing.map((c) => c.id))
  const examplesByDomain = (d) => existing.filter((c) => c.domain === d)
  const anyExamples = existing.slice(0, 3)

  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!args.dryRun && (!apiKey || apiKey.startsWith('<'))) {
    console.error('ANTHROPIC_API_KEY missing in .env (use --dry-run to test offline).')
    process.exit(1)
  }

  console.log(
    `Generating ${count} cards for theme "${theme}" ` +
      `(${nTheme} ${theme} / ${nWork} ${cfg.roles.work} / ${nGeneral} ${cfg.roles.general})` +
      (args.dryRun ? ' [dry-run]' : ` via ${args.model}`),
  )

  const out = []
  const batchTerms = new Set()
  for (const { domain, n } of buckets) {
    if (n <= 0) continue
    const ex = examplesByDomain(domain)
    const examples = ex.length ? ex : anyExamples
    const raw = args.dryRun
      ? fakeCards(domain, n, theme)
      : await callAnthropic({ apiKey, model: args.model, domain, count: n, examples, theme })

    for (const c of raw) {
      const key = norm(c.term)
      // дедуп по term: против существующих и внутри батча
      if (!key || existingTerms.has(key) || batchTerms.has(key)) continue
      batchTerms.add(key)

      // уникальный id
      let id = `${domain}-${slug(c.term)}`
      let k = 2
      while (existingIds.has(id)) id = `${domain}-${slug(c.term)}-${k++}`
      existingIds.add(id)

      out.push({
        id,
        domain,
        track: c.track === 'active' ? 'active' : 'passive',
        term: String(c.term).trim(),
        definition: String(c.definition || '').trim(),
        example: String(c.example || '').trim(),
        context_sentence: String(c.context_sentence || '').trim(),
        translation_ru: c.translation_ru ? String(c.translation_ru).trim() : undefined,
        audio_text: String(c.audio_text || c.term).trim(),
        explain_prompt: String(c.explain_prompt || ''),
        tags: Array.isArray(c.tags) ? c.tags.map(String) : [],
        srs: { ...EMPTY_SRS },
      })
    }
  }

  const bundle = {
    schema_version: 1,
    generated_for: `sprint-theme-${theme}`,
    sprint_theme: theme,
    cards: out,
  }

  const outPath = args.out
    ? resolve(args.out)
    : join(DATA_DIR, `generated-${slug(theme)}.json`)
  writeFileSync(outPath, JSON.stringify(bundle, null, 2) + '\n', 'utf8')

  console.log(`Wrote ${out.length} cards → ${outPath}`)
  console.log('Merge: appears automatically on next app start (append-merge).')
}

main().catch((e) => {
  console.error(e.message || e)
  process.exit(1)
})
