import { createResource } from "@lantharos/adler";
import { Button, bytes, Dialog, FigureTile, t, Tiles } from "@lantharos/kontur";
import { devices, exploreSpace, usage, type Place } from "../../commands.ts";
import { label } from "../../folder/entries.ts";
import type { Browser } from "../../model.ts";
import { capacity } from "../../sidebar/index.tsx";
import { DrivePicture } from "./picture.tsx";

export function Drive({ app, drive }: { app: Browser; drive: Place }) {
  const name = drive.uri === "file:///" ? label(drive) : drive.name;
  const used = createResource(() => drive.uri, usage);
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
            void exploreSpace(drive.uri);
          }}
        />
      }
    >
      {() => {
        const space = capacity(devices()?.find(({ uri }) => uri === drive.uri));
        return <DrivePicture icon={drive.icon} name={space?.total ?? name} space={() => space} />;
      }}
      {() => {
        const [full, free] = used() ?? [];
        if (full === undefined) return;
        return (
          <Tiles>
            {[
              <FigureTile label={t("rover-properties-used")} value={bytes(full)} />,
              <FigureTile label={t("rover-properties-free")} value={bytes(free!)} />,
            ]}
          </Tiles>
        );
      }}
    </Dialog>
  );
}
