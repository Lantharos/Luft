import { feed, post } from "@lantharos/adler/shell";
import { Button, bytes, Dialog, FigureTile, t, Tiles } from "@lantharos/kontur";
import { DrivePicture } from "./picture.tsx";
import { label, type Browser, type Place } from "../../model.ts";
import { capacity, devices } from "../../sidebar/index.tsx";

const usage = feed<[string, [used: number, free: number, total: number] | null]>("rover.usage");

export function Drive({ app, drive }: { app: Browser; drive: Place }) {
  const name = drive.uri === "file:///" ? label(drive) : drive.name;
  post("rover.usage", drive.uri);
  return (
    <Dialog
      size="medium"
      title={name}
      onClose={app.close}
      actions={
        <Button
          label={t("rover-free-up-space")}
          onClick={() => {
            app.close();
            post("rover.space", drive.uri);
          }}
        />
      }
    >
      {() => {
        const space = capacity(devices()?.find(({ uri }) => uri === drive.uri));
        return <DrivePicture icon={drive.icon} name={space?.total ?? name} space={() => space} />;
      }}
      {() => {
        const result = usage();
        if (result?.[0] !== drive.uri || !result[1]) return;
        const [used, free] = result[1];
        return (
          <Tiles>
            {[
              <FigureTile label={t("rover-properties-used")} value={bytes(used)} />,
              <FigureTile label={t("rover-properties-free")} value={bytes(free)} />,
            ]}
          </Tiles>
        );
      }}
    </Dialog>
  );
}
