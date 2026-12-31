export type Family = "ipv4" | "ipv6";

interface Shape {
  address: string;
  router: string;
  network: string;
  longest: number;
}

/** What each family’s addresses look like, and how long their prefixes can be. */
export const EXAMPLES: Record<Family, Shape> = {
  ipv4: { address: "192.168.1.20/24", router: "192.168.1.1", network: "10.0.0.0/8", longest: 32 },
  ipv6: { address: "2001:db8::20/64", router: "2001:db8::1", network: "2001:db8::/32", longest: 128 },
};

const OCTET = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/;
const GROUP = /^[0-9a-f]{1,4}$/i;
const GROUPS = 8;
const DOMAIN = /^(?!-)[a-z0-9-]{1,63}(\.(?!-)[a-z0-9-]{1,63})*\.?$/i;

export const isDomain = (text: string) => DOMAIN.test(text);

function isIpv4(text: string) {
  const parts = text.split(".");
  return parts.length === 4 && parts.every((part) => OCTET.test(part));
}

function isIpv6(text: string) {
  const halves = text.split("::");
  if (halves.length > 2) return false;
  const groups = halves.flatMap((half) => (half ? half.split(":") : []));
  const embedded = isIpv4(groups.at(-1) ?? "");
  if (!(embedded ? groups.slice(0, -1) : groups).every((group) => GROUP.test(group))) return false;
  const length = groups.length + (embedded ? 1 : 0);
  return halves.length === 2 ? length < GROUPS : length === GROUPS;
}

export const isAddress = (family: Family, text: string) => (family === "ipv4" ? isIpv4(text) : isIpv6(text));

/** Whether this is an address with the length of its network’s prefix, which can be left out unless it’s needed. */
export function isNetwork(family: Family, text: string, prefixed: boolean) {
  const [address, prefix, ...rest] = text.split("/");
  if (rest.length || !isAddress(family, address!)) return false;
  if (prefix === undefined) return !prefixed;
  return /^\d+$/.test(prefix) && Number(prefix) <= EXAMPLES[family].longest;
}

export const familyOf = (text: string): Family => (text.includes(":") ? "ipv6" : "ipv4");
