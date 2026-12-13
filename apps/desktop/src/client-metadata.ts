/** Desktop client identity for one Platform account call. */
import type { AccountClientMetadata } from '@orbit/hosted-account/types'

/**
 * Read the client build version inlined by the Desktop build.
 * @returns the version embedded in this application build.
 * @throws Error when the build carries no client version, instead of reporting a guessed one.
 */
export function desktopClientVersion(): string {
  const version = process.env.ORBIT_HARNESS_CLIENT_VERSION
  if (version === undefined || version === '') {
    throw new Error('desktop account: this application build carries no ORBIT_HARNESS_CLIENT_VERSION')
  }
  return version
}

/**
 * Sample the Desktop client identity for one Platform request.
 * @param _locale - Legacy language hint accepted from existing callers.
 * @returns this call's build version, the English shell language, and the UTC offset in whole seconds east.
 */
export function desktopClientMetadata(_locale: string): AccountClientMetadata {
  return {
    version: desktopClientVersion(),
    locale: 'en',
    // Date.getTimezoneOffset reports minutes west of UTC; Platform wants seconds east.
    timezoneOffsetSeconds: -new Date().getTimezoneOffset() * 60,
  }
}
