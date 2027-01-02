import type { Drive, InstallerState } from "../commands.ts";
import { after, change, emit, every, is, opened, phase } from "./app.ts";

const GB = 1e9;
const windows = (size: number, used: number, more = {}) => ({
  block: "nvme0n1p3", offset: 0, size, used, smallest: used + 10 * GB, room: size - used - 30 * GB,
  version: "Windows 11", fastStartup: true, universalClock: false, bluetooth: 3, blocked: null, ...more,
});
const drive = (block: string, name: string, kind: Drive["kind"], size: number, more: Partial<Drive> = {}): Drive => ({
  block, device: "/dev/" + block, name, size, kind, removable: false, blocked: null, partitions: 0, esp: null,
  startupSpace: 0, windows: null, linux: [], free: [], meet: false, ...more,
});
const samsung = (more: Partial<Drive> = {}) =>
  drive("nvme0n1", "Samsung 990 PRO", "nvme", 1000 * GB, { partitions: 4, windows: windows(998 * GB, 212 * GB), ...more });
const crucial = drive("sda", "Crucial MX500", "ssd", 2000 * GB);
const wd = drive("sdb", "WD Blue", "hdd", 4000 * GB);
const stick = drive("sdc", "SanDisk Ultra", "usb", 64 * GB, { removable: true, blocked: "running", partitions: 3 });

function drives(): Drive[] {
  for (const why of ["bitlocker", "hibernated", "dirty", "full"] as const)
    if (is(why)) return [samsung({ windows: windows(998 * GB, 212 * GB, { blocked: why, room: 20 * GB }) }), crucial, stick];
  if (is("none")) return [stick];
  if (is("small")) return [drive("sda", "SanDisk SSD Plus", "ssd", 32 * GB, { blocked: "too-small" }), stick];
  if (is("here")) return [samsung({ blocked: "running" })];
  if (is("single")) return [samsung()];
  if (is("meet"))
    return [samsung({ windows: windows(720 * GB, 212 * GB), free: [{ offset: 7, size: 278 * GB }] }), crucial, stick];
  if (is("meet-other")) return [samsung(), { ...crucial, partitions: 1, free: [{ offset: 7, size: 900 * GB }] }, stick];
  if (is("free"))
    return [
      samsung({ windows: windows(600 * GB, 212 * GB), linux: ["Fedora Linux 45"], free: [{ offset: 601 * GB, size: 120 * GB }, { offset: 900 * GB, size: 100 * GB }] }),
      crucial, stick,
    ];
  if (is("linux")) return [drive("nvme0n1", "Samsung 990 PRO", "nvme", 1000 * GB, { partitions: 3, linux: ["Ubuntu 26.04"] }), stick];
  if (is("many"))
    return [samsung(), crucial, wd, drive("sdd", "Kingston A400", "ssd", 480 * GB, { partitions: 2 }), drive("sde", "Seagate IronWolf", "hdd", 8000 * GB, { blocked: "read-only", partitions: 1 }), stick];
  return [samsung(), crucial, wd, stick];
}

const policy = {
  organization: { name: "Kleiner Verlag" },
  encryption: { "trusted-startup-required": false, "recovery-key-required": true },
  software: { "system-packages": false, "package-sources": false, "app-sources": ["schelf-store", "flathub"] },
  "screen-lock": { enabled: true, "screen-off": 300, "lock-after": 0 },
  updates: { schedule: "daily", download: true, channel: "stable" },
  developer: { tools: false }, extensions: { unreviewed: false },
  firewall: { "home-networks": true, "public-access": true, "open-ports": true },
  accounts: { add: false, administrators: false }, "remote-login": { allowed: false, passwords: false },
  "nearby-sharing": { "visible-to": null }, "crash-reports": { send: null },
  "sign-in": { ways: null, "security-keys": null, "key-attestation": false, "card-issuers": null, "taken-out": null, administrators: null },
  usb: { protection: null, "read-only": false }, erase: { allowed: null }, devices: { camera: true, microphone: true, bluetooth: true },
  "screen-capture": { screenshots: true, recording: true }, network: { wifi: [1, 2], profiles: [] }, certificates: { authorities: [] },
  printers: [1], appearance: { wallpaper: "x" }, region: { "time-zone": null, language: null }, settings: { hidden: [] },
  apps: { hidden: [], blocked: [], installed: [1, 2, 3, 4], downloaded: true },
  kiosk: { account: null }, "one-app": { accounts: [] },
};
const bare = {
  ...policy, encryption: { "trusted-startup-required": false, "recovery-key-required": false },
  software: { "system-packages": true, "package-sources": true, "app-sources": null }, "screen-lock": { enabled: null, "screen-off": null, "lock-after": null },
  updates: { schedule: null, download: null, channel: null }, developer: { tools: null }, extensions: { unreviewed: true },
  accounts: { add: true, administrators: true }, "remote-login": { allowed: true, passwords: true }, network: { wifi: [], profiles: [] }, printers: [],
  appearance: { wallpaper: null }, apps: { hidden: [], blocked: [], installed: [], downloaded: true },
};
const joining = () => ({ name: "Kleiner Verlag", address: "verlag.example", key: "", policy: is("nothing") ? bare : policy, text: "x" });

const wifi = () => ({
  device: "/w", enabled: !is("off"), hardwareEnabled: !is("switch"),
  networks: is("off") || is("switch") || is("looking") ? [] : [
    ["Lantharos", 88, "psk", null], ["FRITZ!Box 7590", 81, "psk", "/saved"], ["Café Mitte", 52, "open", null], ["Hochschule", 47, "enterprise", null],
    ["Vodafone-4F2A", 44, "sae", null], ["Drucker", 20, "psk", null], ["Nachbar", 18, "psk", null], ["Gast", 11, "open", null],
  ].map(([ssid, strength, security, saved]) => ({ ssid, strength, security, saved, joined: false, state: "disconnected" })),
});

const installer = (): InstallerState => ({
  phase: phase as InstallerState["phase"],
  stage: is("failed") || is("erased") ? "failed" : is("installed") ? "finished" : opened === "account" || opened === "finishing" ? "copying" : "idle",
  progress: is("installed") ? 1 : is("failed") || is("erased") ? 0.46 : 0.42,
  error: is("failed") || is("erased") ? "Couldn’t write the system: ostree: No space left on device (os error 28)" : "",
  secureBootCode: is("no-code") ? "" : "48203917", erased: is("erased"), early: !is("stable"),
});

export const topics = (name: string): unknown =>
  (({
    computer: {
      phase, nvidia: false, portable: true, fingerprint: !is("key-only"), securityKey: !is("finger-only"),
      fromWindows: is("from-windows") || is("meet"), onCable: false,
      encryption: { "trusted-startup-required": false, "recovery-key-required": is("required") },
      trust: { secureBoot: is("sb-off") ? "off" : "on", key: is("pending") ? "pending" : is("sb") || opened === "secure-boot" ? "none" : "enrolled", keyAvailable: true },
      newNetworks: [{ connection: "/c", name: "Lantharos" }], organization: is("member") ? "Kleiner Verlag" : null,
    },
    installer: installer(),
    networks: is("no-network") ? { wifi: null, wired: [] } : { wifi: is("cable-only") ? null : wifi(), wired: [{ device: "/e", state: is("cable") || is("cable-only") ? "connected" : "unplugged" }] },
    stick: is("stick") ? { kind: "valid", ...joining() } : is("bad-stick") ? { kind: "invalid", problem: "The signature doesn’t match the file." } : null,
    "key-drives": is("drives") ? [{ block: "/b", name: "SanDisk Ultra", size: 64 * GB }, { block: "/c", name: "Kingston DataTraveler", size: 128 * GB }] : [],
    "on-battery": is("battery"),
  }) as Record<string, unknown>)[name];

const WORDS = "harbor velvet lantern orbit maple thunder ribbon copper meadow signal walnut ember";
const refuse = (why: string): never => { throw new Error(why); };
let busyFinger = 0;

export function answer(name: string, args: Record<string, any>): unknown {
  const answers: Record<string, () => unknown> = {
    survey: () => is("broken") ? refuse("The installer isn’t answering.") : {
      drives: drives(), smallestSystem: 40 * GB,
      hints: { locale: "de_DE.UTF-8", language: "de", keyboards: [{ layout: "de", variant: "" }], timezone: "Europe/Berlin" },
      meet: is("meet") ? { drive: "nvme0n1", space: { offset: 7, size: 278 * GB }, otherDrive: false, movingBox: is("box") }
        : is("meet-other") ? { drive: "sda", space: { offset: 7, size: 900 * GB }, otherDrive: true, movingBox: false } : null,
    },
    open_moving_box: () => args.code.startsWith("X") ? refuse("That code doesn’t open the box.") : { bytes: 4.2 * GB, fullName: "Ada Lovelace", userName: "ada" },
    install: () => {
      change("installer", (now) => ({ ...now, stage: "copying", progress: 0.08 }));
      every(120, () => change("installer", (now) => (now.progress >= 1 ? { ...now, stage: "finished" } : { ...now, progress: Math.min(1, now.progress + 0.004) })));
    },
    join_with_code: () => args.code === "x" ? refuse("No organization has that code.") : joining(),
    catalog: () => ({
      keyboards: [["sq", "Albanian"], ["de", "German"], ["hr", "Croatian"], ["us", "English (US)"], ["fr", "French"]].map(([layout, name]) => ({ layout, variant: "", name })),
      zones: [["Europe/Tirane", "Tirana", "AL"], ["Europe/Berlin", "Berlin", "DE"], ["Europe/Zagreb", "Zagreb", "HR"], ["Europe/London", "London", "GB"], ["America/New_York", "New York", "US"]].map(([id, city, code]) => ({ id, city, code })),
    }),
    letters: () => args.layout === "us" ? "QWERTYUIOPASDFGHJKLZXCVBNM" : args.layout === "fr" ? "AZERTYUIOPQSDFGHJKLMWXCVBN" : "QWERTZUIOPASDFGHJKLYXCVBNM",
    locate: () => "Europe/Berlin",
    recovery_key: () => WORDS,
    save_key: () => is("full-drive") ? refuse("The drive is full.") : "SanDisk Ultra",
    print_key: () => true,
    enroll_signing_key: () => "48203917",
    fingerprints: () => is("no-reader") ? null : { swipe: is("swipe"), stages: 8, enrolled: [] },
    add_fingerprint: () => {
      let count = 0;
      const stop = every(700, () => {
        count++;
        if (is("duplicate") && count === 3) return stop(), args.progress({ result: "enroll-duplicate", done: true });
        if (count === 3) return args.progress({ result: "enroll-finger-not-centered", done: false });
        args.progress({ result: count === 9 ? "enroll-completed" : "enroll-stage-passed", done: count === 9 });
        if (count === 9) stop();
      });
      busyFinger++;
    },
    wait_for_security_key: () => is("waiting") ? new Promise(() => {}) : { found: true, hasPin: !is("new-pin"), checksFingerprints: is("bio") },
    add_security_key: () => is("touching") ? (args.touch(1), new Promise(() => {})) : is("wrong-pin") ? { outcome: "refused", refusal: "wrong-pin" } : (after(10, () => args.touch(1)), { outcome: "done" }),
    join_wifi: () => {
      const fails = args.join.password === "falsches";
      if (fails) return void after(600, () => emit("network-failed", { path: "/w", name: args.join.ssid, reason: "password" }));
      join(args.join.ssid);
    },
    activate_wifi: () => join("FRITZ!Box 7590"),
    set_wifi: () => change("networks", (now) => ({ ...now, wifi: { ...wifi(), enabled: true } })),
    country_without_formats: () => null,
    leave_to_owner: () => is("stuck") ? refuse("The account couldn’t be removed.") : null,
    restart: () => is("no-restart") ? refuse("The computer couldn’t restart.") : null,
  };
  return answers[name]?.();
}
const join = (ssid: string) => {
  const set = (state: string) => change("networks", (now) => ({ ...now, wifi: { ...now.wifi, networks: now.wifi.networks.map((it: any) => (it.ssid === ssid ? { ...it, state } : it)) } }));
  set("connecting");
  after(900, () => set("connected"));
};
