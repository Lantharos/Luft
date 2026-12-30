interface ChooserFilter {
  patterns: string[];
  mimeTypes: string[];
}

const EXTENSION = /^\*(\.[\w+-]+)+$/;
const SPECIAL = /[.+^${}()|\\]/g;

function globPattern(glob: string) {
  const source = glob.replace(SPECIAL, "\\$&").replaceAll("*", ".*").replaceAll("?", ".");
  return new RegExp(`^${source}$`, "i");
}

function matchesType(wanted: string, type: string | null) {
  if (!type) return false;
  return wanted.endsWith("/*") ? type.startsWith(wanted.slice(0, -1)) : wanted === type;
}

export function filterMatcher(filter: ChooserFilter) {
  const patterns = filter.patterns.map(globPattern);
  return (entry: { isDir: boolean; name: string; mimeType: string | null }) =>
    entry.isDir ||
    patterns.some((pattern) => pattern.test(entry.name)) ||
    filter.mimeTypes.some((type) => matchesType(type, entry.mimeType));
}

/** Gives `name` the extension of the kind of file it's saved as, unless it ends like one of the kinds in `filters`. */
export function completeName(name: string, kind: ChooserFilter, filters: ChooserFilter[]) {
  if (!kind.patterns.length || !kind.patterns.every((pattern) => EXTENSION.test(pattern))) return name;
  const complete = filters.some((filter) =>
    filter.patterns.some((pattern) => EXTENSION.test(pattern) && globPattern(pattern).test(name)),
  );
  return complete ? name : name + kind.patterns[0].slice(1);
}
