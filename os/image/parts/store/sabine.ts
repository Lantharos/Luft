type Compatibility = { major: number; build: number; minimum_app_build: number };
type Requiring = { requires?: { sabine?: string } };

/** What the Sabine of release `tag`, such as v0.124, runs. */
export async function sabineOf(tag: string): Promise<Compatibility> {
  const response = await fetch(`https://github.com/Lantharos/Sabine/releases/download/${tag}/sabine-release.json`);
  if (!response.ok) throw new Error(`GitHub answered ${response.status} for Sabine ${tag}`);
  return ((await response.json()) as { compatibility: Compatibility }).compatibility;
}

/** Whether a Sabine like `sabine` runs `release`, as it is or once it installs the newer Sabine the release needs. */
export function runsOn(sabine: Compatibility, release: Requiring) {
  const needed = release.requires?.sabine;
  if (!needed) return true;
  const [major, build] = needed.split('.').map(Number);
  return major === sabine.major ? build >= sabine.minimum_app_build : major > sabine.major;
}
