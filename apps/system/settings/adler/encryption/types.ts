export type AntiCheat = {
  requirements: Requirement[];
  usesLuftKey: boolean;
};

export type Changing = {
  change: EncryptionChange | null;
  state: string;
  progress: number;
};

export type Disk = {
  device: string;
  encrypted: boolean;
  recoveryUsers: string[];
  keptHomes: KeptHome[];
  encryptionCompliant: boolean;
  tpmUnlocks: boolean;
  trusted: boolean;
  secureBootChanged: boolean;
};

export type Drives = {
  available: boolean;
  count: number;
  autoUnlock: number;
  changing: Changing | null;
};

export type EncryptionChange = "encrypt" | "decrypt";

/** The home of an account that was removed. */
export type KeptHome = {
  user: string;
  id: string;
  size: number;
};

export type Requirement = {
  id: string;
  met: boolean;
  missing: string;
};

export type SecureBoot = "on" | "off" | "setup" | "unsupported";

export type SigningKey = {
  state: SigningKeyState;
  nextKey: SigningKeyState | null;
  available: boolean;
  missed: number;
  otherKeys: string[];
  removingOtherKeys: boolean;
};

export type SigningKeyState = "none" | "pending" | "enrolled";

export type Startup = {
  installed: boolean;
  measured: boolean;
  available: boolean;
  withoutKey: boolean;
};

export type Tpm = {
  usable: boolean;
};

export type Trust = {
  secureBoot: SecureBoot;
  tpm: Tpm;
  signingKey: SigningKey;
  startup: Startup;
  disk: Disk;
  drives: Drives;
  antiCheat: AntiCheat;
};
