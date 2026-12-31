export type Adapter = {
  path: string;
  powered: boolean;
  blocked: boolean;
  discovering: boolean;
  discoverable: boolean;
  discoverableTimeout: number;
  name: string;
};

export type Airplane = {
  enabled: boolean;
  hardware: boolean;
};

export type Bluetooth = {
  adapter: Adapter | null;
  hardwareBlocked: boolean;
  paired: BluetoothDevice[];
  nearby: BluetoothDevice[];
};

export type BluetoothDevice = {
  path: string;
  name: string;
  address: string;
  kind: BluetoothDeviceKind;
  connected: boolean;
  trusted: boolean;
  battery: number | null;
};

export type BluetoothDeviceKind =
  | "headphones"
  | "speaker"
  | "mouse"
  | "keyboard"
  | "gamepad"
  | "phone"
  | "computer"
  | "tablet"
  | "display"
  | "printer"
  | "camera"
  | "other";

export type Details = {
  ipv4: string[];
  ipv6: string[];
  gateway: string | null;
  dns: string[];
  mac: string;
};

export type EapMethod = "peap" | "ttls" | "tls";

export type Enterprise = {
  method: EapMethod;
  inner: string;
  identity: string;
  anonymousIdentity: string;
  caCertificate: string | null;
  systemCertificates: boolean;
  domain: string;
  clientCertificate: string | null;
  privateKey: string | null;
};

export type Failure = {
  path: string;
  name: string;
  reason: Reason;
};

export type Firewall = {
  networks: GuardedNetwork[];
  unclassified: NewNetwork[];
  openPorts: OpenPort[];
  apps: FirewallApp[];
};

export type FirewallAccess = "home" | "anywhere" | "blocked";

export type FirewallApp = {
  kind: FirewallAppKind;
  id: string;
  name: string;
  icon: string | null;
  access: FirewallAccess;
};

export type FirewallAppKind = "app" | "program";

export type GuardedNetwork = {
  connection: string;
  name: string;
  medium: Medium;
  networkType: NetworkType | null;
};

export type Ip = {
  method: string;
  addresses: string[];
  gateway: string;
  dns: string[];
  search: string[];
  automaticDns: boolean;
  automaticRoutes: boolean;
  routes: Route[];
};

export type Kind = "wired" | "wifi" | "vpn" | "other";

export type Known = {
  connection: string;
  ssid: string;
  networkType: NetworkType | null;
  managed: boolean;
};

export type KnownWired = {
  connection: string;
  name: string;
  networkType: NetworkType | null;
  managed: boolean;
};

export type Link = "connected" | "connecting" | "disconnected" | "unplugged";

export type Medium = "wifi" | "wired";

export type Metered = "automatic" | "yes" | "no";

export type Network = {
  wifi: Wifi | null;
  known: Known[];
  knownWired: KnownWired[];
  wired: Wired[];
  vpns: Vpn[];
  airplane: Airplane | null;
};

export type NetworkType = "home" | "public";

export type NewNetwork = {
  connection: string;
  name: string;
};

export type OpenPort = {
  port: number;
  protocol: Protocol;
  networks: PortNetworks;
};

export type PairingKind = "confirm" | "authorize" | "pin" | "passkey" | "display";

export type PairingRequest = {
  id: number;
  device: string;
  name: string;
  kind: PairingKind;
  code: string | null;
};

export type PortNetworks = "home" | "anywhere";

export type Profile = {
  kind: Kind;
  name: string;
  autoconnect: boolean;
  allUsers: boolean;
  metered: Metered;
  ipv4: Ip;
  ipv6: Ip;
  mtu: number;
  mac: string;
  wireless: Wireless | null;
};

export type Protocol = "tcp" | "udp";

export type Radio = {
  frequency: number;
  bssid: string;
  bitrate: number;
};

export type Reason = "password" | "other";

export type Route = {
  destination: string;
  gateway: string;
  metric: number | null;
};

export type Security = "open" | "owe" | "wep" | "psk" | "sae" | "enterprise";

export type Vpn = {
  connection: string;
  name: string;
  active: string | null;
  state: Link;
  managed: boolean;
  withoutPresharedKey: boolean;
};

export type Wifi = {
  device: string;
  enabled: boolean;
  hardwareEnabled: boolean;
  networks: WifiNetwork[];
};

export type WifiNetwork = {
  ssid: string;
  strength: number;
  security: Security;
  saved: string | null;
  joined: boolean;
  state: Link;
  details: Details | null;
  radio: Radio | null;
};

export type WindowsDevice = {
  device: string;
  name: string | null;
};

export type WireGuardKeys = {
  privateKey: string;
  publicKey: string;
};

export type Wired = {
  device: string;
  connection: string | null;
  name: string;
  phone: boolean;
  state: Link;
  speed: number | null;
  details: Details | null;
};

export type Wireless = {
  security: Security;
  enterprise: Enterprise | null;
};
