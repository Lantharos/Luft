import { createSignal } from "@lantharos/adler";
import { Button, colors, Dialog, materials, OptionTile, t, TextField, Tiles } from "@lantharos/kontur";
import type { DialogState } from "../files/state.ts";
import { fileTints } from "../listing/art/types.ts";
import type { Browser } from "../model.ts";

/** A bag with its zip done up. */
function Zipped() {
  return (
    <view
      class="w-[76px] h-[84px] items-start justify-center rounded-row"
      style={{ background: fileTints.archive, boxShadow: { y: 3, blur: 8, color: "#00000033" } }}
    >
      <view class="flex-col items-center h-full">
        {Array.from({ length: 8 }, (_, i) => (
          <view class="w-3 h-[5px]" style={{ justify: i % 2 ? "end" : "start" }}>
            <view class="w-[7px] h-[3px]" style={{ background: "#00000059" }} />
          </view>
        ))}
        <view class="w-3.5 h-[22px] rounded-small justify-center pt-3" style={{ background: "#fffffff0", radius: 4 }}>
          <view class="w-1 h-1.5" style={{ background: "#00000059", radius: 2 }} />
        </view>
      </view>
    </view>
  );
}

/** Files squeezed flat between two plates. */
function Pressed() {
  const plate = <view class="w-[92px] h-2.5" style={{ background: materials.metal, radius: 4 }} />;
  const screw = <view class="w-1.5 h-4" style={{ background: materials.metal }} />;
  return (
    <view class="h-[84px] flex-col items-center justify-end">
      <view class="w-8 h-1.5" style={{ background: materials.metal, radius: 3 }} />
      {screw}
      {plate}
      {[fileTints.document, fileTints.archive, fileTints.audio, fileTints.document, fileTints.video].map((color) => (
        <view class="w-[70px] h-1.5" style={{ background: color ?? colors.accent, margin: [1, 0, 1, 0], radius: 2 }} />
      ))}
      <view class="w-[92px] h-2.5" style={{ background: materials.metal, radius: 4 }} />
    </view>
  );
}

export function Compress({ app, edit }: { app: Browser; edit: Extract<DialogState, { type: "compress" }> }) {
  const [zip, setZip] = createSignal(true);
  const single = edit.entries.length === 1 ? edit.entries[0] : null;
  const original = single
    ? single.directory
      ? single.name
      : single.name.replace(/(?!^)\.[^.]+$/, "")
    : t("rover-compress-default-name");
  const [name, setName] = createSignal(original);
  const invalid = () => !name().trim() || name().includes("/");
  const submit = () => {
    if (!invalid())
      app.execute({
        action: "compress",
        uris: edit.entries.map((entry) => entry.uri),
        name: name().trim(),
        zip: zip(),
      });
  };
  return (
    <Dialog
      size="medium"
      title={t("rover-compress-title", { count: edit.entries.length })}
      onClose={app.close}
      actions={
        <>
          <Button label={t("ui-dialog-cancel")} onClick={app.close} />
          <Button primary label={t("rover-compress-confirm")} disabled={invalid} onClick={submit} />
        </>
      }
    >
      <view class="items-center gap-2">
        <TextField
          value={name}
          label={t("rover-compress-name")}
          onChange={setName}
          autoFocus
          selectAll
          onSubmit={submit}
          onCancel={app.close}
        />
        <view class="text-body text-muted">{() => (zip() ? ".zip" : ".tar.zst")}</view>
      </view>
      <Tiles>
        {[true, false].map((value) => (
          <OptionTile
            label={t(value ? "rover-archive-zip" : "rover-archive-tar")}
            detail={t(value ? "rover-compress-zip-hint" : "rover-compress-tar-hint")}
            selected={() => zip() === value}
            onClick={() => setZip(value)}
          >
            {value ? <Zipped /> : <Pressed />}
          </OptionTile>
        ))}
      </Tiles>
    </Dialog>
  );
}
