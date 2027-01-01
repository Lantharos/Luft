import { createSignal, every, feed } from "@lantharos/adler";
import type { DriveKind } from "../../../disks/adler/state/types.ts";

const GB = 1e9;

export const languages = [
  ["sq", "Shqip", "Përshëndetje", "QWERTZUIOPASDFGHJKLYXCVBNM"],
  ["de", "Deutsch", "Hallo", "QWERTZUIOPASDFGHJKLYXCVBNM"],
  ["hr", "Hrvatski", "Bok", "QWERTZUIOPASDFGHJKLYXCVBNM"],
  ["en", "English", "Hello", "QWERTYUIOPASDFGHJKLZXCVBNM"],
  ["fr", "Français", "Bonjour", "AZERTYUIOPQSDFGHJKLMWXCVBN"],
  ["it", "Italiano", "Ciao", "QWERTYUIOPASDFGHJKLZXCVBNM"],
] as const;

export const keyboards = [
  ["sq", "Albanian", languages[0][3]],
  ["de", "German", languages[1][3]],
  ["hr", "Croatian", languages[2][3]],
  ["us", "English (US)", languages[3][3]],
  ["fr", "French", languages[4][3]],
] as const;

export const zones = [
  ["Europe/Tirane", "Tirana", 1],
  ["Europe/Berlin", "Berlin", 1],
  ["Europe/Zagreb", "Zagreb", 1],
  ["Europe/London", "London", 0],
  ["America/New_York", "New York", -5],
] as const;

export const networks = [
  { ssid: "Lantharos", signal: 3, secured: true },
  { ssid: "FRITZ!Box 7590", signal: 3, secured: true },
  { ssid: "Café Mitte", signal: 2, secured: false },
  { ssid: "Vodafone-4F2A", signal: 2, secured: true },
  { ssid: "Drucker", signal: 1, secured: true },
];

export interface Drive {
  id: string;
  name: string;
  kind: DriveKind;
  size: number;
  windows?: { name: string; used: number };
}

export const drives: Drive[] = [
  {
    id: "nvme0n1",
    name: "Samsung 990 PRO",
    kind: "nvme",
    size: 1000 * GB,
    windows: { name: "Windows 11", used: 212 * GB },
  },
  { id: "sda", name: "Crucial MX500", kind: "ssd", size: 2000 * GB },
  { id: "sdb", name: "WD Blue", kind: "hdd", size: 4000 * GB },
];

export const code = "48203917";

const launch = feed<string[]>("setup.launch");
const [done, advance] = createSignal(0.08);
export const progress = () => (launch()?.[2] ? Number(launch()![2]) : done());
export function install() {
  const stop = every(120, () => {
    advance((done) => Math.min(1, done + 0.004));
    if (progress() === 1) stop();
  });
}
