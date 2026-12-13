/** Explain why retained debugging packages cannot enter either publication environment. */

/**
 * Return rebuilding instructions for debugging packages.
 * @param {string} qualification Recorded package qualification.
 * @returns {string | undefined} Diagnostic, or undefined for a non-debugging qualification.
 */
export function desktopPublishQualificationError(qualification) {
  const remedy = qualification === 'unsigned'
    ? 'The package is unsigned. Run Windows packaging again and select signing=signed.'
    : qualification === 'unnotarized'
      ? 'The package skipped notarization (unnotarized). Run macOS packaging again, clear “Skip notarization” and complete notarization and stapling.'
      : undefined
  return remedy && `desktop publish: ${remedy} These artifacts are for internal debugging only. They cannot be published to test or production or used for automatic updates. After packaging succeeds, publish with the new run ID and attempt. Rerunning the current publish job will not work.`
}
