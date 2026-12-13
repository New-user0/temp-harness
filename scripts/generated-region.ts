/**
 * Wrap generated Markdown in the marker lines of one region.
 *
 * @param slug - Region slug, unique within its page.
 * @param body - Region content without markers.
 * @returns The marker-delimited region text.
 */
export function renderGeneratedRegion(slug: string, body: string): string {
  return [`<!-- BEGIN GENERATED ${slug} -->`, body, `<!-- END GENERATED ${slug} -->`].join('\n')
}
