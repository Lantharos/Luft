import { app, type Accessor } from "@lantharos/adler";
import { Button, bytes, colors, Icon, Ring, t } from "@luft/kontur";
import { activityFor, createActivity, Failed, observe } from "../management/activity.tsx";
import { locked, Managed } from "../permissions/policy.tsx";
import { checking } from "../store/actions.ts";

import { path } from "../store/media/pictures.ts";
import { versions, type UpdateGroup } from "./model.ts";

const PLACE = 60;

export function iconOf({ entry, group }: UpdateGroup) {
  if (group.length || entry.platform) return "";
  return entry.icon || app((entry.desktop ?? entry.id).replace(/\.desktop$/, "")).icon || "";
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

export function UpdateRow({ update }: { update: Accessor<UpdateGroup> }) {
  const { keys } = update();
  const { op, id, failed, stage, fraction, cancel } = createActivity(activityFor(keys));
  const about = () => {
    const { entry, group, action } = update();
    const version = group.length ? group.map((item) => item.name).join(", ") : versions(entry);
    return [version, action.size ? bytes(action.size) : ""].filter(Boolean).join(" · ");
  };
  return (
    <view class="items-center gap-3 px-2 py-1">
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
          {() => (failed() ? op()!.error : stage() ? t(stage()) : about())}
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
