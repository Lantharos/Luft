import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

Gio._promisify(Gio.File.prototype, 'load_contents_async');

const DATABASE = 'mobile-broadband-provider-info/serviceproviders.xml';
const decoder = new TextDecoder();

const ENTITIES: Record<string, string> = { amp: '&', apos: "'", quot: '"', lt: '<', gt: '>' };

interface ProviderDatabase {
  networks: Map<string, string>;
  sids: Map<number, string>;
}

let database: Promise<ProviderDatabase> | null = null;

function unescape(text: string): string {
  return text.replace(/&(amp|apos|quot|lt|gt);/g, (_match, name: string) => ENTITIES[name]);
}

async function readDatabase(): Promise<string> {
  for (const dir of GLib.get_system_data_dirs()) {
    const path = GLib.build_filenamev([dir, DATABASE]);
    try {
      const [contents] = await Gio.File.new_for_path(path).load_contents_async(null);
      return decoder.decode(contents);
    } catch {
      continue;
    }
  }
  return '';
}

function providerName(provider: string, languages: string[]): string | null {
  const header = provider.split(/<(?:gsm|cdma)\b/, 1)[0];
  const names = new Map<string, string>();
  for (const [, language = '', name] of header.matchAll(/<name(?:\s+xml:lang="([^"]*)")?\s*>([^<]*)<\/name>/g)) {
    if (!names.has(language)) names.set(language, unescape(name.trim()));
  }
  const language = languages.find(candidate => names.has(candidate)) ?? '';
  return names.get(language) ?? names.values().next().value ?? null;
}

async function loadDatabase(): Promise<ProviderDatabase> {
  const networks = new Map<string, string>();
  const sids = new Map<number, string>();
  const languages = GLib.get_language_names().map(locale => locale.split(/[_.@]/)[0]);
  const contents = (await readDatabase()).replace(/<!--[\s\S]*?-->/g, '');

  for (const [provider] of contents.matchAll(/<provider\b[\s\S]*?<\/provider>/g)) {
    const name = providerName(provider, languages);
    if (!name) continue;

    for (const [, mcc, mnc] of provider.matchAll(/<network-id\s+mcc="(\d+)"\s+mnc="(\d+)"\s*\/>/g)) {
      const code = `${mcc}${mnc}`;
      if (!networks.has(code)) networks.set(code, name);
    }
    for (const [, sid] of provider.matchAll(/<sid\s+value="(\d+)"\s*\/>/g)) {
      if (!sids.has(Number(sid))) sids.set(Number(sid), name);
    }
  }
  return { networks, sids };
}

function getDatabase(): Promise<ProviderDatabase> {
  database ??= loadDatabase();
  return database;
}

export async function lookup3gppMccMnc(mccMnc: string): Promise<string | null> {
  const { networks } = await getDatabase();
  const mcc = mccMnc.slice(0, 3);
  const mnc = mccMnc.slice(3);
  return networks.get(mccMnc) ??
    networks.get(`${mcc}${mnc.length === 3 ? mnc.replace(/^0/, '') : `0${mnc}`}`) ??
    null;
}

export async function lookupCdmaSid(sid: number): Promise<string | null> {
  return (await getDatabase()).sids.get(sid) ?? null;
}
