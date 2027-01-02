export type Account = {
  id: string;
  provider: Provider;
  name: string;
  user: string;
  server: string | null;
  services: Service[];
  standing: Standing;
};

export type AccountsSnapshot = {
  accounts: Account[];
  drives: Drive[];
};

export type Answer = { kind: "code"; code: string } | { kind: "text" } | { kind: "phone"; id: string };

export type CalendarInfo = {
  id: string;
  title: string;
  /** `#rrggbb`. */
  color: string;
  shown: boolean;
  writable: boolean;
  source: Source;
  /** Why the calendar couldn't be brought up to date the last time. */
  problem: CalendarProblem | null;
};

/** What stands in a calendar's way, named after the kinds of the service's errors. */
export type CalendarProblem =
  /** Its server can't be reached. */
  | "offline"
  /** Its server has trouble of its own. */
  | "unavailable"
  /** Its account needs signing in to again. */
  | "signIn"
  /** Its server doesn't let Luft in. */
  | "refused"
  | "gone"
  /** There's no calendar at its address. */
  | "notCalendar"
  /** Its address doesn't start with `https://`. */
  | "unprotected"
  /** Its events are damaged. */
  | "unreadable"
  | "failed";

export type CloudConflict = {
  path: string;
  copy: string;
  copyFrom: Side;
  at: number;
};

export type Credentials = {
  server?: string | null;
  user?: string | null;
  password?: string | null;
  /** What the account is for; all its provider offers when empty. */
  services?: Service[];
};

export type Drive = {
  account: string;
  provider: Provider;
  name: string;
  path: string;
  state: DriveState;
  problem: string | null;
  paused: Pause | null;
  syncing: number;
  usage: Usage | null;
  kept: string[];
  conflicts: CloudConflict[];
  shareLinks: boolean;
  web: boolean;
};

export type DriveState = "connecting" | "ready" | "offline" | "signInAgain" | "problem";

export type EnrollProgress = {
  result: string;
  done: boolean;
};

export type Fingerprints = {
  swipe: boolean;
  stages: number;
  enrolled: string[];
};

export type FoundSecurityKey = {
  found: boolean;
  hasPin: boolean;
  checksFingerprints: boolean;
};

export type FoundSmartCard = {
  found: boolean;
  name: string;
};

/**
 *  Whether a key counts, must be added again so the organization can check its model, or
 *  doesn't count under the organization's policy.
 */
export type KeyStanding = "counts" | "add-again" | "refused";

export type LoginScreen = {
  sharedWallpaper: string | null;
  showUsers: boolean;
  hiddenUsers: string[];
  defaultSession: string;
  sessions: LoginSession[];
};

export type LoginSession = {
  id: string;
  name: string;
};

export type OnlineAccounts =
  | { state: "ready"; snapshot: AccountsSnapshot }
  | { state: "notInstalled" }
  | { state: "refused" }
  | { state: "failed"; error: string };

export type PasswordOutcome =
  "changed" | "wrongPassword" | ({ wait: number } & { tooWeak?: never }) | ({ tooWeak: Weakness } & { wait?: never });

export type Pause = "metered" | "battery";

export type Phone = {
  id: string;
  number: string;
};

export type Provider = "dropbox" | "icloud" | "nextcloud" | "webdav" | "google" | "caldav";

export type Removal = "removed" | "mayLoseFiles";

export type Service = "files" | "calendars";

export type Side = "thisDevice" | "cloud";

export type SignInChange = { outcome: "done" } | { outcome: "refused"; refusal: SignInRefusal };

export type SignInEnrolled = {
  id: string;
  name: string;
};

export type SignInKey = {
  id: string;
  name: string;
  lockOnRemoval: boolean;
  standing: KeyStanding;
};

export type SignInMethods = {
  securityKeys: SignInKey[];
  smartCards: SignInEnrolled[];
};

/** Why adding or changing failed, for the page to say in its own words. */
export type SignInRefusal =
  | "not-authorized"
  | "no-key"
  | "no-card"
  | "wrong-pin"
  | "blocked"
  | "pin-too-simple"
  | "timed-out"
  | "already-enrolled"
  | "key-not-allowed"
  | "key-unverified"
  | "key-compromised"
  | "managed"
  | "failed";

export type SignInWay = "security-key" | "smart-card" | "fingerprint" | "password";

/** Where a calendar comes from. */
export type Source =
  /** Kept on this computer only. */
  | { kind: "local" }
  /** One of an online account's calendars, `name` being the account's. */
  | { kind: "account"; account: string; name: string }
  /** A calendar read from an address, such as a `.ics` subscription. */
  | { kind: "subscription"; url: string };

export type Standing = { kind: "ready" } | { kind: "signInAgain"; reason: string };

export type Step =
  | { step: "working" }
  | { step: "browser"; url: string }
  | { step: "code"; prompt: string; texted: boolean }
  | { step: "phones"; phones: Phone[] }
  | { step: "approve" }
  | { step: "done"; account: string }
  | { step: "failed"; message: string };

export type StepUpdate = {
  session: string;
  step: Step;
};

export type Usage = {
  used: number;
  total: number;
};

export type User = {
  userName: string;
  realName: string;
  picture: string | null;
  administrator: boolean;
  hasPassword: boolean;
};

export type Users = {
  me: User;
  others: User[];
};

export type Weakness = "too-short" | "too-similar" | "dictionary-word" | "contains-name" | "too-simple" | "rejected";
