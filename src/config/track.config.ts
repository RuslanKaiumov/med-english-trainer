// track.config.ts — медицинский форк (терапевт + психиатр)
// Это ЕДИНСТВЕННЫЙ файл с конфигурацией специальности.
// Чтобы сделать ещё один форк под другую профессию — меняешь только этот файл + seed + иконки.

export interface DomainConfig {
  id: string;
  label: string;
  color: string;
}

export interface TrackConfig {
  appName: string;
  appShortName: string;
  appDescription: string;
  specialtyLabel: string;
  seedFile: string;
  domains: DomainConfig[];
  roles: { work: string; general: string; phrase: string };
  sprintThemes: string[];
  composition: { theme: number; work: number; general: number };
  daily: { newActive: number; newPassive: number };
  sprint: { lengthDays: number; passThreshold: number; crossSprintSampleRatio: number };
}

export const trackConfig: TrackConfig = {
  appName: "Medical English Trainer",
  appShortName: "MedEnglish",
  appDescription:
    "Professional English trainer for physicians: general medicine and psychiatry. FSRS spaced repetition, dual-track vocabulary, 50-day sprints.",
  specialtyLabel: "Medicine / Psychiatry",

  seedFile: "seed_sprint1_med.json",

  // Все домены приложения. theme-домены ротируются по спринтам, work/general — сквозные.
  domains: [
    // --- Терапия (general medicine) ---
    { id: "symptoms-history", label: "Symptoms & History", color: "#4F86C6" },
    { id: "examination-diagnostics", label: "Examination & Diagnostics", color: "#5BA88A" },
    { id: "conditions-treatment", label: "Conditions & Treatment", color: "#C97B4A" },
    // --- Психиатрия ---
    { id: "mental-status", label: "Mental Status & Psych History", color: "#8E6FB0" },
    { id: "psych-disorders", label: "Psychiatric Disorders", color: "#B5567E" },
    { id: "psych-treatment", label: "Psychiatric Treatment", color: "#7A5C99" },
    // --- Сквозные ---
    { id: "clinical-communication", label: "Clinical Communication", color: "#3F8F8F" },
    { id: "medical-general", label: "Medical General (B2-C2)", color: "#9A9A4A" },
  ],

  // Роли сквозных доменов (заменяют work-english / general / phrase из английской версии)
  roles: {
    work: "clinical-communication",
    general: "medical-general",
    phrase: "clinical-communication",
  },

  // Порядок тем по спринтам: 3 терапии, 3 психиатрии = 50/50.
  // Wraparound: спринт 7 снова возьмёт первую тему и т.д.
  sprintThemes: [
    "symptoms-history",          // Sprint 1 — терапия: симптомы и анамнез
    "examination-diagnostics",   // Sprint 2 — терапия: осмотр и обследования
    "conditions-treatment",      // Sprint 3 — терапия: болезни и лечение
    "mental-status",             // Sprint 4 — психиатрия: психический статус
    "psych-disorders",           // Sprint 5 — психиатрия: расстройства
    "psych-treatment",           // Sprint 6 — психиатрия: лечение и терапия
  ],

  // Раскладка контента спринта (как в английской версии): 50% тема + 25% work + 25% general
  composition: { theme: 0.5, work: 0.25, general: 0.25 },

  daily: { newActive: 5, newPassive: 15 },

  sprint: { lengthDays: 50, passThreshold: 0.8, crossSprintSampleRatio: 0.2 },
};

export function themeForSprint(index: number): string {
  // index — номер спринта с 1
  const themes = trackConfig.sprintThemes;
  return themes[(index - 1) % themes.length];
}

// Поиск домена по id (для меток/цветов в UI).
export function getDomain(id: string): DomainConfig | undefined {
  return trackConfig.domains.find((d) => d.id === id);
}

// Sanity-проверка конфига: сумма раскладки ≈ 1, роли и темы существуют среди
// доменов. Возвращает список проблем (пустой = всё корректно). Вызывается из
// derive-слоя в DEV-режиме, чтобы ошибка форка всплыла сразу.
export function validateTrackConfig(cfg: TrackConfig = trackConfig): string[] {
  const errors: string[] = [];
  const ids = new Set(cfg.domains.map((d) => d.id));

  const sum = cfg.composition.theme + cfg.composition.work + cfg.composition.general;
  if (Math.abs(sum - 1) > 0.001) {
    errors.push(`composition must sum to 1, got ${sum}`);
  }
  for (const role of Object.values(cfg.roles)) {
    if (!ids.has(role)) errors.push(`role domain "${role}" is not in domains[]`);
  }
  for (const theme of cfg.sprintThemes) {
    if (!ids.has(theme)) errors.push(`sprint theme "${theme}" is not in domains[]`);
  }
  if (cfg.sprintThemes.length === 0) errors.push("sprintThemes must not be empty");
  return errors;
}
