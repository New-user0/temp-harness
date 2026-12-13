/** User-metadata line in the Hosted chat application's reminder format. */

/** Languages with a weekday and language-name entry, by ISO 639 language code. */
export const REMINDER_LANGUAGES = ['en'] as const

/** One language the reminder can be written in. */
export type ReminderLanguage = typeof REMINDER_LANGUAGES[number]

/** Platform segment. The chat application writes `App` for its mobile clients and `Web` for every other client. */
const PLATFORM = 'Web'

/**
 * Select the reminder language for a BCP 47 locale.
 * @param locale - a valid locale tag, such as the Host process locale.
 * @returns the entry for the tag's language subtag, or English when it has none.
 */
export function reminderLanguage(locale: string): ReminderLanguage {
  const language = new Intl.Locale(locale).language
  return REMINDER_LANGUAGES.find(candidate => candidate === language) ?? 'en'
}

/**
 * Render `<date>,<weekday>,<location>,<platform>,<language>` for one instant.
 * The location segment is empty: the Host has no location for the person.
 * @param now - epoch milliseconds to describe.
 * @param timeZone - IANA zone whose calendar date is reported.
 * @param _language - language of the weekday and language segments.
 * @returns the reminder line.
 * @throws RangeError when `timeZone` is not a zone the platform accepts.
 */
export function renderReminder(now: number, timeZone: string, _language: ReminderLanguage): string {
  const formatter = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'long' })
  const parts = Object.fromEntries(
    formatter.formatToParts(now).map(part => [part.type, part.value]),
  ) as Record<'year' | 'month' | 'day', string> & { weekday: string }
  return `${parts.year}-${parts.month}-${parts.day},${parts.weekday},,${PLATFORM},English`
}
