/** English resources for NSIS packaging and native UI tests. */
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const defaultDirectory = fileURLToPath(new URL('../installer/locales/', import.meta.url))

// The native installer calls these keys with fixed printf arguments and command names.
const installerFormats = {
  INSTALLER_UPDATE_WAIT: '',
  INSTALLER_INSTALL: '',
  INSTALLER_FINISH: '',
  INSTALLER_NATIVE_PROGRESS: '%d,%%',
  INSTALLER_PROGRESS_EXTRACT: '%d,%%',
  INSTALLER_PROGRESS_COPY: '%d,%%',
  INSTALLER_PROGRESS_REGISTER: '%d,%%',
  INSTALLER_PROGRESS_CLEAN: '%d,%%',
  INSTALLER_CHOOSE_PATH: '',
  INSTALLER_BROWSE: '',
  INSTALLER_LAUNCH: '',
  INSTALLER_LAUNCH_FAILED: '',
  INSTALLER_UI_ERROR: '',
  INSTALLER_THEME_ERROR: '/THEME=auto,/THEME=light,/THEME=dark',
  INSTALLER_FAILED: '',
  INSTALLER_RUNNING: '',
  INSTALLER_DIRECTORY_FAILED: '',
  INSTALLER_DIRECTORY_HINT: '',
  INSTALLER_DIRECTORY_RESTORE_HINT: '',
  INSTALLER_PATH_INVALID: '',
  INSTALLER_PATH_OWNERSHIP: '',
  INSTALLER_PATH_WRITABLE: '',
  INSTALLER_DISK_SPACE: '',
  INSTALLER_PER_USER: '',
  INSTALLER_EXTRACT_FAILED: '',
  INSTALLER_EXTRACT_HINT: '',
  INSTALLER_EXTRACT_COPY: '',
  INSTALLER_EXTRACT_EXPAND: '',
  INSTALLER_EXTRACT_COLLAPSE: '',
  INSTALLER_EXTRACT_SAVED: '%s',
  INSTALLER_EXTRACT_UNSAVED: '',
  INSTALLER_EXTRACT_COPIED: '',
  INSTALLER_UNINSTALL_OWNER: '',
  INSTALLER_UNINSTALL_REGISTRATION: '',
  INSTALLER_UNINSTALL_REGISTERED: '',
  INSTALLER_UNINSTALL_SCOPE: '',
  INSTALLER_UNINSTALL_CONTINUE: '',
  INSTALLER_UNINSTALL_SAVE: '',
  INSTALLER_UNINSTALL_SAVE_FAILED: '',
  INSTALLER_UNINSTALL_INCOMPLETE: '',
  INSTALLER_UNINSTALL_UNSAFE: '',
  INSTALLER_UNINSTALL_UNKNOWN: '',
  INSTALLER_UNINSTALL_BLOCKED: '',
  INSTALLER_UNINSTALL_COMPLETE: '',
}

/**
 * Read and validate English installer text before generating compiler input.
 * @param {string} directory - Directory containing en_US.json.
 * @returns {{id: string, nsisLanguage: string, strings: Record<string, string>, uninstaller: Record<string, string>}[]} Complete language resources.
 */
export function readInstallerLocales(directory = defaultDirectory) {
  const name = 'en_US.json'
  const files = readdirSync(directory).filter(file => file.endsWith('.json'))
  if (!files.includes(name)) throw new Error('installer locales: missing en_US.json')
  if (files.length !== 1) throw new Error('installer locales: only en_US.json is supported')
  /** @type {unknown} */
  const resource = JSON.parse(readFileSync(`${directory}/${name}`, 'utf8'))
  if (typeof resource !== 'object' || resource === null || !('nsisLanguage' in resource)
    || resource.nsisLanguage !== 'ENGLISH') {
    throw new Error(`${name}: invalid NSIS language identifier`)
  }
  /** @param {unknown} value - Parsed JSON dictionary. @returns {Record<string, string>} Nonempty text values. */
  const dictionary = (value) => {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error(`${name}: expected text dictionary`)
    /** @type {Record<string, string>} */
    const result = {}
    for (const [key, text] of Object.entries(value)) {
      if (typeof text !== 'string' || text.trim() === '') throw new Error(`${name}: ${key} must be nonempty text`)
      if (/[\u200b\ufeff]/u.test(text)) throw new Error(`${name}: ${key} contains an invisible locale character`)
      result[key] = text
    }
    return result
  }
  const strings = dictionary('strings' in resource ? resource.strings : undefined)
  if (Object.keys(strings).some(key => !/^INSTALLER_[A-Z_]+$/u.test(key))) throw new Error(`${name}: invalid installer string key`)
  const uninstaller = dictionary('uninstaller' in resource ? resource.uninstaller : undefined)
  if (Object.keys(uninstaller).sort().join(',') !== 'finished,welcome') throw new Error('installer locales: expected uninstaller welcome and finished text')
  if (Object.keys(strings).sort().join(',') !== Object.keys(installerFormats).sort().join(',')) {
    throw new Error('installer locales: string keys differ from the installer')
  }
  for (const [key, expected] of Object.entries(installerFormats)) {
    const placeholders = (strings[key]?.match(/%.?|(?<![A-Za-z0-9/])\/[A-Z][A-Z_]*(?:=[\w-]+)?/gu) ?? []).join(',')
    if (placeholders !== expected) throw new Error(`installer locales: ${key} changes format placeholders or commands`)
  }
  return [{ id: 'en_US', nsisLanguage: resource.nsisLanguage, strings, uninstaller }]
}

/**
 * Generate guarded NSIS LangString declarations from validated JSON resources.
 * @param {ReturnType<typeof readInstallerLocales>} locales - Validated English resources.
 * @returns {string} UTF-8 NSIS source, with literal dollar signs, quotes and line breaks escaped.
 */
export function renderInstallerStrings(locales) {
  const escape = (/** @type {string} */ text) => text.replace(/\$|"|\r|\n/gu, character => ({ '$': '$$', '"': '$\\"', '\r': '$\\r', '\n': '$\\n' })[character])
  return '; Generated from installer/locales/*.json.\n' + locales.map(locale =>
    `!ifdef LANG_${locale.nsisLanguage}\n` + Object.entries(locale.strings).map(([key, text]) =>
      `LangString ${key} \${LANG_${locale.nsisLanguage}} "${escape(text)}"\n`).join('') + '!endif\n').join('')
}

if (import.meta.main) {
  readInstallerLocales()
  console.log('verify-installer-locales: English installer strings and placeholders verified.')
}
