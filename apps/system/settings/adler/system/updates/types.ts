export type Area = "desktop" | "apps" | "system" | "installing";

export type Available = {
  size: number;
  needsKey: boolean;
} & Release;

/**
 *  Which of Luft's releases a computer follows: the stable versions, tagged with the major
 *  version alone such as `:1`, or the nightly builds, tagged `:1-nightly`.
 */
export type Channel = "stable" | "nightly";

export type ChannelChoice = {
  chosen: Channel;
  waiting: boolean;
};

export type ImageOverview = {
  available: Available | null;
  offer: Offer | null;
  channel: ChannelChoice | null;
} & Status;

export type Offer = {
  to: Variant;
  size: number | null;
};

export type Progress = {
  stage: Stage;
  fraction: number | null;
  transfer: Transfer | null;
};

export type Release = {
  version: string | null;
  notes: Section[] | null;
  released: number | null;
};

export type Schedule = "daily" | "weekly" | "never";

export type Section = {
  area: Area;
  title: string;
  changes: string[];
};

/** Whether a stable version of Luft is out, as far as the update server could say. */
export type StableRelease = "released" | "notYet" | "unknown";

export type Stage = "waiting" | "preparing" | "downloading" | "installing" | "removing" | "finishing";

export type Status = {
  current: Release;
  staged: Release | null;
  previous: Release | null;
  returning: Release | null;
  switching: Variant | null;
};

/** How many bytes of a download arrived, out of how many. */
export type Transfer = {
  done: number;
  total: number;
};

export type UpdateKind = "check" | "download" | "firmware" | "rollback" | "switch" | "channel";

/** How often the system looks for updates by itself, and whether it downloads what it finds. */
export type UpdatePolicy = {
  schedule: Schedule;
  download: boolean;
};

export type Variant = "standard" | "nvidia";
