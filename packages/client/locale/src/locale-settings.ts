/** Locale preference stored in the Host user-settings document. */

import z from '@orbit/schemastery'

/** Settings namespace owned by the locale plugin. */
export const LOCALE_SETTINGS_NAMESPACE = 'locale'

/** Field retained for existing settings files. */
export const LOCALE_PREFERENCE_FIELD = 'preference'

/** Accepted BCP 47-style language ids. */
export const LOCALE_ID_PATTERN = /^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/u

/** Baseline locales required by typed namespace dictionary registration. */
export const LOCALE_IDS = ['en'] as const

/** Baseline locale required by typed namespace dictionary registration. */
export type BuiltInLocaleId = typeof LOCALE_IDS[number]

/** Language identifier accepted by legacy callers. */
export type LocaleId = string

/** Durable locale section shared by the Host schema and the browser scope. */
export interface LocaleSettings {
  /** Legacy locale selection retained for existing settings files. */
  preference?: LocaleId
}

/** Durable locale schema; also the wire envelope the browser scope validates against. */
export const LocaleSettingsFields = {
  [LOCALE_PREFERENCE_FIELD]: z.string().pattern(LOCALE_ID_PATTERN).required(false),
}

/** Schema for the shared locale preference. */
export const LocaleSettingsSchema = z.object(LocaleSettingsFields)
