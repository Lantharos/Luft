import { tw, untrack, type Accessor } from "@lantharos/adler";
import { app, apps } from "@lantharos/adler/shell";
import { Button, bytes, colors, Dialog, Icon, openDialog, Ring, t, ValueRow } from "@lantharos/kontur";
import { installedItems, type Item } from "../catalog.ts";
import { inventory } from "../commands.ts";
import { Failed } from "../management/activity.tsx";
import { activityFor, createActivity, observe } from "../management/operations.ts";
import { locked, Managed } from "../permissions/policy.tsx";
import { entryName } from "../store/data.ts";
import { path } from "../store/media/pictures.ts";
import { checking } from "./look.ts";
import { versions, type UpdateGroup } from "./model.ts";

const PLACE = 60;

export function iconOf({ entry, group }: UpdateGroup) {
  if (group.length || entry.platform) return "";
  return entry.icon || app(entryName(entry.desktop ?? entry.id)).icon || "";
}

function Picture({ update, size }: { update: UpdateGroup; size: number }) {
  const { entry, group } = update;
  const source = path(iconOf(update));
  const symbol = group.length
    ? "package"
    : entry.platform
      ? "layers"
      : entry.source === "extension"
        ? "puzzle"
        : "application-x-executable";
  return () =>
    source() ? (
      <image style={{ width: size, height: size }} src={source} fit="contain" />
    ) : (
      <Icon name={symbol} color={colors.soft} size={Math.round(size * 0.68)} />
    );
}

/** Every package in an update, with what each one goes to. */
const list = ({ group, action }: UpdateGroup) =>
  openDialog((close) => (
    <Dialog title={action.name} size="medium" onClose={close}>
      <view class="flex-col" style={{ margin: [0, -12, 0, -12] }}>
        {group.map((item) => (
          <ValueRow label={item.name} value={versions(item)} />
        ))}
      </view>
    </Dialog>
  ));

interface UpdateRowProps {
  update: Accessor<UpdateGroup>;
  show: (item: Item) => void;
}

export function UpdateRow({ update, show }: UpdateRowProps) {
  const { keys, group, entry } = untrack(update);
  const open = () => {
    if (group.length) return list(update());
    const item = installedItems(apps(), inventory() ?? []).find(({ record }) => record === entry.key);
    if (item) show(item);
  };
  const { op, id, failed, stage, fraction, transferred, cancel } = createActivity(activityFor(keys));
  const about = () => {
    const { entry, group, action } = update();
    const version = group.length ? group.map((item) => item.name).join(", ") : versions(entry);
    return [version, action.size ? bytes(action.size) : ""].filter(Boolean).join(" · ");
  };
  return (
    <view
      class="items-center gap-3 px-2 py-1 rounded-group"
      style={entry.platform && !group.length ? undefined : tw("hover:bg-raised active:bg-hover")}
      accessibility={{ role: "button", label: untrack(update).action.name }}
      onClick={entry.platform && !group.length ? undefined : open}
    >
      <view class="shrink-0 items-center justify-center" style={{ width: PLACE, height: PLACE }}>
        {() =>
          id() !== undefined && !failed() ? (
            <Ring label={update().action.name} size={PLACE} fraction={() => fraction() ?? 0}>
              <Picture update={update()} size={36} />
            </Ring>
          ) : (
            <Picture update={update()} size={44} />
          )
        }
      </view>
      <view class="flex-col grow min-w-0 gap-0.5">
        <view class="text-label font-medium truncate">{() => update().action.name}</view>
        <view class="text-body text-muted truncate">
          {() => {
            if (failed()) return op()!.error;
            return stage() ? [t(stage()!), transferred()].filter(Boolean).join(" · ") : about();
          }}
        </view>
      </view>
      {() => {
        const job = id();
        if (job === undefined) {
          const { action, label, run } = update();
          return locked(action.key) ? <Managed /> : <Button label={label} disabled={checking} onClick={run} />;
        }
        const { change } = observe(job);
        return (
          <view onVisibility={change}>
            {() => (failed() ? <Failed op={op()!} /> : <Button label={t("progress-cancel")} onClick={cancel} />)}
          </view>
        );
      }}
    </view>
  );
}
