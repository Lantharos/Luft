import { createSignal, createTask, untrack } from "@lantharos/adler";
import {
  Button,
  ConfirmDialog,
  Dialog,
  NavTile,
  openDialog,
  SelectTile,
  t,
  Tiles,
  ToggleTile,
} from "@lantharos/kontur";
import { chooseDisc, createMachine, type Kind } from "../commands.ts";
import { host, refreshHost } from "../state/machines.ts";
import { open, leave } from "../state/open.ts";
import { kinds, KindTile } from "./kind.tsx";

const fileName = (path: string) => path.slice(path.lastIndexOf("/") + 1);

/** The Luft images built on this computer, by their tag when there are more. */
function builds(): [string, string][] {
  const { images } = host();
  const only = images.length === 1;
  return images.map((image) => [image, only ? t("terrarium-this-build") : image.slice(image.indexOf(":") + 1)]);
}

/** 3D graphics come with a price, which is told before they’re turned on. */
function askGraphics(turnOn: () => void) {
  openDialog((close) => (
    <ConfirmDialog
      title={t("terrarium-graphics-title")}
      detail={t("terrarium-graphics-detail")}
      confirm={t("terrarium-graphics-action")}
      destructive={false}
      onConfirm={() => {
        turnOn();
        close();
      }}
      onClose={close}
    />
  ));
}

/** Asks what to run. Everything else has an answer already. */
export function openNewMachine(wanted: Kind = "luft") {
  const [kind, setKind] = createSignal(wanted);
  const [image, setImage] = createSignal("nightly");
  const [disc, setDisc] = createSignal<string | null>(null);
  const [graphics, setGraphics] = createSignal(false);
  const [fresh, setFresh] = createSignal(false);
  const choosing = createTask(async () => {
    const chosen = await chooseDisc();
    if (chosen) setDisc(chosen);
  });
  const own = () =>
    kind() === "luft" ? (
      <SelectTile
        icon="monitor"
        label={t("terrarium-version")}
        value={image}
        options={[["nightly", t("terrarium-nightly")], ["stable", t("terrarium-stable")], ...builds()]}
        onChange={setImage}
      />
    ) : kind() === "disc" ? (
      <NavTile icon="disc-3" label={disc() ? fileName(disc()!) : t("terrarium-choose-disc")} onClick={() => choosing.run()} />
    ) : (
      host().graphics && (
        <ToggleTile
          icon="gamepad-2"
          label={t("terrarium-graphics")}
          checked={graphics}
          onChange={(on) => (on ? askGraphics(() => setGraphics(true)) : setGraphics(false))}
        />
      )
    );
  void refreshHost();
  openDialog((close) => {
    const creating = createTask(async () => {
      await createMachine({
        kind: kind(),
        image: kind() === "luft" ? image() : null,
        disc: kind() === "disc" ? disc() : null,
        graphics: kind() === "windows" && graphics() ? "accelerated" : "standard",
        fresh: fresh(),
      });
      close();
      if (untrack(open)) leave();
    });
    const problem = () => (creating.error() ?? choosing.error())?.message;
    return (
      <Dialog
        title={t("terrarium-new")}
        size="large"
        onClose={close}
        actions={
          <Button
            primary
            label={t("terrarium-create")}
            busy={creating.busy}
            disabled={() => kind() === "disc" && !disc()}
            onClick={() => creating.run()}
          />
        }
      >
        <view class="flex-col gap-2">
          <view focusGroup class="flex-col" accessibility={{ role: "group", label: t("terrarium-kind") }}>
            <Tiles columns={3} narrowest={150}>
              {kinds.map((each) => (
                <KindTile kind={each} selected={() => kind() === each} onClick={() => setKind(each)} />
              ))}
            </Tiles>
          </view>
          {() => (
            <Tiles columns={2} narrowest={200}>
              {[
                own(),
                <ToggleTile icon="leaf" label={t("terrarium-fresh")} checked={fresh} onChange={setFresh} />,
              ].filter(Boolean)}
            </Tiles>
          )}
          {() => problem() && <view class="text-body text-danger">{problem()}</view>}
        </view>
      </Dialog>
    );
  });
}
