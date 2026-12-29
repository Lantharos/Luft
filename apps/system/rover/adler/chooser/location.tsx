import { createEffect, createSignal, onKey, post, type Accessor } from "@lantharos/adler";
import { focus, focused, textFocused, dialogOpen, HistoryButtons, IconButton, t } from "@luft/porcelain";
import { Breadcrumbs } from "../navigation/address.tsx";
import { LocationInput } from "../navigation/completion.tsx";
import type { Folder } from "./main.tsx";

export function Location({
  folder,
  hidden,
  visit,
  up,
}: {
  folder: Accessor<Folder | undefined>;
  hidden: Accessor<boolean>;
  visit: (uri: string) => void;
  up: () => void;
}) {
  const id = Symbol("chooser-path");
  const [address, update] = createSignal("");
  const [index, move] = createSignal(-1);
  const [history, replace] = createSignal<string[]>([]);
  let pending: number | undefined;
  let selectAll = true;
  const location = () => folder()?.uri;
  const start = (root = false) => {
    const here = folder();
    if (!here) return;
    selectAll = !root;
    update(root ? "/" : here.path);
    focus(id);
  };
  const finish = () => focus(null);
  const submit = () => {
    if (address().trim()) post("chooser", { action: "address", path: address() });
    finish();
  };
  createEffect(() => {
    const uri = location();
    if (!uri) return;
    if (pending !== undefined && history()[pending] === uri) move(pending);
    else if (history()[index()] !== uri) {
      const stack = history().slice(0, index() + 1);
      replace([...stack, uri]);
      move(stack.length);
    }
    pending = undefined;
  });
  const go = (step: number) => {
    const i = index() + step;
    const uri = history()[i];
    if (!uri) return;
    pending = i;
    visit(uri);
  };
  const back = () => go(-1);
  const forward = () => go(1);
  onKey((key) => {
    if (dialogOpen()) return;
    if ((key.ctrl || key.logo) && key.key.toLowerCase() === "l") return start();
    if (textFocused()) return;
    if (key.alt && key.key === "Left") back();
    if (key.alt && key.key === "Right") forward();
    if (key.key === "slash") start(true);
  });
  return (
    <view class="items-center mx-5 pb-3 shrink-0">
      <HistoryButtons
        back={back}
        forward={forward}
        canBack={() => index() > 0}
        canForward={() => index() + 1 < history().length}
        backLabel={t("rover-toolbar-back")}
        forwardLabel={t("rover-toolbar-forward")}
      >
        <IconButton icon="arrow-up" label={t("rover-toolbar-parent")} disabled={() => !folder()?.parent} onClick={up} />
      </HistoryButtons>
      {() =>
        focused() === id ? (
          <LocationInput
            app={{ hidden, location }}
            id={id}
            value={address}
            change={update}
            submit={submit}
            cancel={finish}
            selectAll={selectAll}
          />
        ) : (
          <Breadcrumbs
            trail={() => folder()?.trail ?? []}
            start={() => start()}
            visit={visit}
            reload={() => {
              const uri = location();
              if (uri) visit(uri);
            }}
          />
        )
      }
    </view>
  );
}
