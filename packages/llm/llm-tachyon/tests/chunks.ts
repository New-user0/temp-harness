/** Helpers for consuming a full gateway response. */

/**
 * Keep chunks in wire order and propagate a failure even after partial output.
 * @param stream - Streaming adapter or decoder under test.
 * @returns All chunks once the stream finishes.
 */
export async function collect<T>(stream: AsyncIterable<T>): Promise<T[]> {
  const chunks = []
  for await (const chunk of stream) chunks.push(chunk)
  return chunks
}
