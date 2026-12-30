const FEWEST_MEDIA = 3;
const MEDIA_SHARE = 2 / 3;

export function mostlyMedia<T extends { mimeType?: string | null }>(
  entries: readonly T[],
  visibleFile: (entry: T) => boolean,
) {
  let files = 0;
  let media = 0;
  for (const entry of entries) {
    if (!visibleFile(entry)) continue;
    files++;
    if (entry.mimeType?.startsWith("image/") || entry.mimeType?.startsWith("video/")) media++;
  }
  return media >= FEWEST_MEDIA && media >= files * MEDIA_SHARE;
}
