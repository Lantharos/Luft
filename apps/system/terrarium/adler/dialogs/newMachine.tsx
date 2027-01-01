import { createSignal } from "@lantharos/adler";
import {
  Button,
  Dialog,
  Icon,
  NavTile,
  openDialog,
  OptionTile,
  SelectTile,
  t,
  Tiles,
  ToggleTile,
} from "@luft/kontur";
import { sample } from "../sample.ts";
import { machines, setMachines } from "../state.ts";
import type { Kind } from "../types.ts";

const PICTURE = 104;

const Screen = ({ kind }: { kind: Kind }) => (
  <view class="grow rounded-row overflow-hidden items-center justify-center" style={{ height: PICTURE }}>
    {kind === "luft" ? (
      <image class="size-full" src={sample[0]!.picture} fit="cover" />
    ) : kind === "windows" ? (
      <view class="absolute inset-0 items-center justify-center" style={{ background: "#0a63c9" }}>
        <Icon name="windows" size={44} color="#ffffff" />
      </view>
    ) : (
      <view class="absolute inset-0 items-center justify-center bg-control">
        <Icon name="disc-3" size={52} />
      </view>
    )}
  </view>
);

const names: Record<Kind, string> = {
  luft: "terrarium-kind-luft",
  windows: "terrarium-kind-windows",
  disc: "terrarium-kind-disc",
};

/** Asks what to run. Everything else has an answer already. */
export function openNewMachine() {
  const [kind, setKind] = createSignal<Kind>("luft");
  const [version, setVersion] = createSignal("nightly");
  const [disc, setDisc] = createSignal("");
  const [graphics, setGraphics] = createSignal(false);
  const [fresh, setFresh] = createSignal(false);
  const fits = () => kind() !== "disc" || !!disc();
  const own = () =>
    kind() === "luft" ? (
      <SelectTile
        icon="monitor"
        label={t("terrarium-version")}
        current={version}
        options={[
          ["nightly", t("terrarium-nightly")],
          ["stable", t("terrarium-stable")],
          ["local", t("terrarium-this-build")],
        ]}
        choose={setVersion}
      />
    ) : kind() === "windows" ? (
      <ToggleTile icon="gamepad-2" label={t("terrarium-graphics")} checked={graphics} onChange={setGraphics} />
    ) : (
      <NavTile
        icon="disc-3"
        label={disc() || t("terrarium-choose-disc")}
        onClick={() => setDisc("debian-13-netinst.iso")}
      />
    );
  openDialog((close) => {
    const create = () => {
      const name = kind() === "disc" ? "Debian 13" : t(names[kind()]);
      setMachines([
        ...machines(),
        { ...sample[5]!, id: String(Date.now()), name, kind: kind(), agent: undefined, fresh: fresh(), preparing: 0.04 },
      ]);
      close();
    };
    return (
      <Dialog
        title={t("terrarium-new")}
        size="large"
        onClose={close}
        actions={<Button primary label={t("terrarium-create")} disabled={() => !fits()} onClick={create} />}
      >
        <view class="flex-col gap-2">
          <view focusGroup class="flex-col" accessibility={{ role: "group", label: t("terrarium-kind") }}>
            <Tiles columns={3} narrowest={150}>
              {(["luft", "windows", "disc"] as const).map((each) => (
                <OptionTile framed label={t(names[each])} selected={() => kind() === each} onClick={() => setKind(each)}>
                  <Screen kind={each} />
                </OptionTile>
              ))}
            </Tiles>
          </view>
          {() => (
            <Tiles columns={2} narrowest={200}>
              {[
                own(),
                <ToggleTile icon="leaf" label={t("terrarium-fresh")} checked={fresh} onChange={setFresh} />,
              ]}
            </Tiles>
          )}
        </view>
      </Dialog>
    );
  });
}
