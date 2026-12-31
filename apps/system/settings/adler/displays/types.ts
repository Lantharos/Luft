export type Brightness = {
  displays: { [key in string]: BrightnessControl };
  external: ExternalBrightness;
};

export type BrightnessControl =
  { state: "ready"; level: number } | { state: "unresponsive" } | { state: "unsupported" };

export type ExternalBrightness = "ready" | "missing-tool" | "needs-restart" | "no-access";
