// --- Derive-слой над track.config ---
// Здесь НЕТ литералов специальности. Файл лишь реэкспортит производные из
// единственного источника правды (src/config/track.config.ts) под стабильными
// именами, чтобы движок и компоненты не меняли импорты. Правится только track.config.
import { trackConfig, themeForSprint, validateTrackConfig } from './config/track.config'

// дневные лимиты притока новых карточек
export const DAILY_NEW_ACTIVE = trackConfig.daily.newActive
export const DAILY_NEW_PASSIVE = trackConfig.daily.newPassive
export const DAILY_NEW_TOTAL = DAILY_NEW_ACTIVE + DAILY_NEW_PASSIVE

// доменные роли
export const WORK_DOMAIN = trackConfig.roles.work
export const GENERAL_DOMAIN = trackConfig.roles.general
export const PHRASE_DOMAIN = trackConfig.roles.phrase

// логика спринтов
export const SPRINT_LENGTH_DAYS = trackConfig.sprint.lengthDays
export const SPRINT_PASS_THRESHOLD = trackConfig.sprint.passThreshold
export const CROSS_SPRINT_SAMPLE_RATIO = trackConfig.sprint.crossSprintSampleRatio

// состав спринта (тема / work / general)
export const SPRINT_COMPOSITION = trackConfig.composition

// порядок тем спринтов
export const THEME_ROTATION = trackConfig.sprintThemes

export { themeForSprint }

// DEV: ранняя диагностика некорректного конфига после форка специальности.
if (import.meta.env.DEV) {
  const errors = validateTrackConfig()
  if (errors.length > 0) {
    console.error('[track.config] invalid configuration:\n' + errors.join('\n'))
  }
}
