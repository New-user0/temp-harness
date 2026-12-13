/** English UI dictionaries and stable translation functions for the client renderer. */
import type { Context as ClientContext } from '@orbit/cordis'
import type { LocalizedText } from '@orbit/package-manifest'
import type { LocaleDictOf, LocaleNamespaceMap, Translate, TranslateNS } from '@orbit/client-ui-slots/client'
import type { ConfigForm } from '@orbit/client-ui-settings/client'
import type {} from '@orbit/client-ui-renderer/client'
import type { LocaleBootstrap, LocaleBridge } from './bootstrap.ts'
import { LOCALE_ID_PATTERN, type BuiltInLocaleId, type LocaleId, type LocaleSettings } from '../locale-settings.ts'
import { en, type CommonKey } from '../locales/index.ts'

export type { CommonKey } from '../locales/index.ts'
export type { BuiltInLocaleId, LocaleId, LocaleSettings } from '../locale-settings.ts'
export type { Translate, TranslateNS } from '@orbit/client-ui-slots/client'

declare module '@orbit/client-ui-slots/client' {
  interface LocaleNamespaceMap {
    /** Shared vocabulary available to every namespace. */
    common: CommonKey
  }
}

/** Flat dictionary of template strings with optional named placeholders. */
export type LocaleDict = Record<string, string>

/** Accepted for compatibility with plugins that previously registered language packs. */
export interface LanguageRegistration {
  id: LocaleId
  label: string
  fallback: LocaleId
}

/** Language metadata exposed to existing consumers. */
export interface LocaleDefinition {
  readonly id: LocaleId
  readonly label: string
  readonly fallback?: LocaleId
}

/** Immutable language metadata and dictionary revision. */
export interface LocaleSnapshot {
  active: LocaleId
  locales: readonly LocaleDefinition[]
  revision: number
}

declare module '@orbit/cordis' {
  interface Context {
    locale: LocaleRuntime
  }
  interface Events {
    /**
     * Legacy event retained for subscribers. English stays active for the entire session.
     * @param snapshot - Current locale state.
     * @mode emit
     */
    'locale/change'(snapshot: LocaleSnapshot): void
  }
}

/** The only supported interface language. */
export const FALLBACK_LOCALE: BuiltInLocaleId = 'en'

/** Shared namespace for shell-level text. */
export const COMMON_NS = 'common'

const locales = Object.freeze([Object.freeze({ id: FALLBACK_LOCALE, label: 'English' })])

/** English dictionary registry shared by plugins and the renderer. */
export class LocaleRuntime {
  private readonly dicts = new Map<string, { entries: LocaleDict }>()
  private readonly bound = new Map<string, Translate>()
  private readonly listeners = new Set<() => void>()
  private snapshot: LocaleSnapshot

  /**
   * Legacy constructor arguments cannot override the application language.
   * @param _ctx - Client context.
   * @param _host - Legacy preference store.
   * @param _bootstrap - Legacy native preferences.
   */
  constructor(_ctx: ClientContext, _host?: ConfigForm<LocaleSettings>, _bootstrap?: LocaleBootstrap) {
    this.snapshot = Object.freeze({ active: FALLBACK_LOCALE, locales, revision: 0 })
  }

  /**
   * Read the language and current dictionary revision.
   * @returns Immutable locale state.
   */
  getLocale(): LocaleSnapshot {
    return this.snapshot
  }

  /**
   * Resolve package descriptions and titles without altering literal strings.
   * @param text - English text or a package string map.
   * @returns The English entry or the unchanged literal.
   */
  resolveText(text: LocalizedText): string {
    return typeof text === 'string' ? text : text.en
  }

  /**
   * Supply the renderer with a stable snapshot between dictionary changes.
   * @returns Current immutable locale state.
   */
  getSnapshot(): LocaleSnapshot {
    return this.snapshot
  }

  /**
   * Observe dictionary changes.
   * @param fn - Callback invoked after each revision.
   * @returns A disposer for this subscription.
   */
  subscribe(fn: () => void): () => void {
    this.listeners.add(fn)
    return () => { this.listeners.delete(fn) }
  }

  /**
   * Ignore legacy language selections without changing settings.
   * @param _id - Previous language selection.
   */
  setLocale(_id: string): void {}

  /**
   * Accept old plugin registrations without exposing additional interface languages.
   * @param _input - Legacy language metadata.
   * @returns An inert disposer for existing callers.
   */
  addLanguage(_input: LanguageRegistration): () => void {
    return () => {}
  }

  /**
   * Register the complete English dictionary for a typed namespace.
   * @param ns - Namespace declared by a client plugin.
   * @param dicts - Only the English dictionary is installed.
   * @returns An idempotent disposer.
   */
  register<N extends Extract<keyof LocaleNamespaceMap, string>>(
    ns: N,
    dicts: Record<BuiltInLocaleId, LocaleDictOf<N>> & Record<LocaleId, LocaleDictOf<N>>,
  ): () => void
  /**
   * Register one dictionary for a dynamic namespace.
   * @param ns - Namespace.
   * @param locale - Only English registrations take effect.
   * @param dict - Dictionary to install.
   * @returns An idempotent disposer.
   */
  register(ns: string, locale: string, dict: LocaleDict): () => void
  register(ns: string, localeOrDicts: string | Record<string, LocaleDict>, dict?: LocaleDict): () => void {
    let entries: LocaleDict | undefined
    if (typeof localeOrDicts === 'string') {
      if (!LOCALE_ID_PATTERN.test(localeOrDicts)) {
        throw /* plain-error: Invalid plugin locale key. */ new Error(`locale id "${localeOrDicts}" is not a BCP 47-style tag`)
      }
      if (localeOrDicts.toLowerCase() !== FALLBACK_LOCALE) return () => {}
      entries = dict
    } else {
      entries = localeOrDicts.en
    }
    if (!entries) {
      throw /* plain-error: Incomplete plugin registration. */ new Error(`locale namespace "${ns}" requires an English dictionary`)
    }
    if (this.dicts.has(ns)) {
      throw /* plain-error: Duplicate plugin namespace. */ new Error(`locale namespace "${ns}" already has locale "en"`)
    }
    const owner = { entries }
    this.dicts.set(ns, owner)
    this.publish()
    return () => {
      if (this.dicts.get(ns) !== owner) return
      this.dicts.delete(ns)
      this.publish()
    }
  }

  /**
   * Bind typed keys to a namespace.
   * @param ns - Declared namespace.
   * @returns A stable translation function.
   */
  bind<N extends Extract<keyof LocaleNamespaceMap, string>>(ns: N): TranslateNS<N>
  /**
   * Bind a dynamic namespace.
   * @param ns - Namespace.
   * @returns A stable translation function.
   */
  bind(ns: string): Translate
  bind(ns: string): Translate {
    let t = this.bound.get(ns)
    if (!t) {
      t = (key, params) => this.translate(ns, key, params)
      this.bound.set(ns, t)
    }
    return t
  }

  private translate(ns: string, key: string, params?: Record<string, unknown>): string {
    const template = this.dicts.get(ns)?.entries[key] ?? this.dicts.get(COMMON_NS)?.entries[key] ?? key
    if (!params) return template
    return template.replace(/\{(\w+)\}/g, (match, name: string) =>
      name in params ? String(params[name]) : match)
  }

  private publish(): void {
    this.snapshot = Object.freeze({ ...this.snapshot, revision: this.snapshot.revision + 1 })
    for (const fn of [...this.listeners]) {
      try {
        fn()
      } catch (error) {
        // Keep other subscribers synchronized when an outlet fails.
        console.error('locale subscriber crashed:', error)
      }
    }
  }
}

/** The renderer provides the translation seat. */
export const inject = ['slots']

/**
 * Install English dictionaries and synchronize the page and optional desktop shell.
 * @param ctx - Browser application context.
 */
export function apply(ctx: ClientContext): void {
  const locale = new LocaleRuntime(ctx)
  ctx.effect(() => locale.register(COMMON_NS, { en }), 'locale: common dictionary')
  ctx.provide('locale', locale)
  ctx.slots.installLocale(locale)
  if (typeof document !== 'undefined') document.documentElement.lang = FALLBACK_LOCALE
  const bridge = (globalThis as { __ORBIT_HARNESS_LOCALE__?: LocaleBridge }).__ORBIT_HARNESS_LOCALE__
  bridge?.onChange(FALLBACK_LOCALE)
}
