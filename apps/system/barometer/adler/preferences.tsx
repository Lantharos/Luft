import { Dialog, duration, openDialog, PictureTile, SelectTile, t, Tiles, ToggleTile } from "@lantharos/kontur";
import { settings } from "./commands.ts";
import { change } from "./settings.ts";

const SPEEDS = [
  [2000, "slow"],
  [1000, "normal"],
  [500, "fast"],
  [250, "faster"],
] as const;
const HISTORIES = [30, 60, 120, 300, 600];

const Unit = ({ name }: { name: string }) => <view class="text-title font-semibold">{name}</view>;

function Preferences({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title={t("barometer-preferences")} size="medium" onClose={onClose}>
      <view class="flex-col gap-2">
        <Tiles>
          <SelectTile
            icon="gauge"
            label={t("barometer-preferences-speed")}
            value={() => settings().interval}
            options={SPEEDS.map(([value, name]) => [value, t(`barometer-preferences-speed-${name}`)] as const)}
            onChange={(interval) => change({ interval })}
          />
          <SelectTile
            icon="history"
            label={t("barometer-preferences-history")}
            value={() => settings().history}
            options={HISTORIES.map((seconds) => [seconds, duration(seconds)] as const)}
            onChange={(history) => change({ history })}
          />
          <PictureTile
            label={t("barometer-temperature")}
            value={() => settings().temperature}
            options={[
              ["celsius", t("barometer-preferences-celsius")],
              ["fahrenheit", t("barometer-preferences-fahrenheit")],
            ]}
            onChange={(temperature) => change({ temperature })}
            picture={(unit) => <Unit name={unit === "celsius" ? "°C" : "°F"} />}
          />
          <PictureTile
            label={t("barometer-preferences-network")}
            value={() => settings().networkBits}
            options={[
              [false, t("barometer-preferences-bytes")],
              [true, t("barometer-preferences-bits")],
            ]}
            onChange={(networkBits) => change({ networkBits })}
            picture={(bits) => <Unit name={bits ? "Mb/s" : "MB/s"} />}
          />
        </Tiles>
        <Tiles columns={3} narrowest={130}>
          <ToggleTile
            tall
            icon="audio-waveform"
            label={t("barometer-preferences-glide")}
            checked={() => settings().animateGraphs}
            onChange={(animateGraphs) => change({ animateGraphs })}
          />
          <ToggleTile
            tall
            icon="cpu"
            label={t("barometer-preferences-share")}
            checked={() => settings().normalizeCpu}
            onChange={(normalizeCpu) => change({ normalizeCpu })}
          />
          <ToggleTile
            tall
            icon="box"
            label={t("barometer-preferences-virtual")}
            checked={() => settings().showVirtual}
            onChange={(showVirtual) => change({ showVirtual })}
          />
        </Tiles>
      </view>
    </Dialog>
  );
}

export const openPreferences = () => openDialog((close) => <Preferences onClose={close} />);
