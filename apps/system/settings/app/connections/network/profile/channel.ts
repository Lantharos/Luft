/** The band a Wi-Fi network is on, in GHz, and its channel there. */
export function channelOf(frequency: number) {
  if (frequency >= 5925) return { band: 6, channel: (frequency - 5950) / 5 };
  if (frequency >= 4900) return { band: 5, channel: (frequency - 5000) / 5 };
  return { band: 2.4, channel: frequency === 2484 ? 14 : (frequency - 2407) / 5 };
}
