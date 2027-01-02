import { createMemo, For, tone, type Child } from "@lantharos/adler";
import { apps, feed } from "@lantharos/adler/shell";
import {
  Button,
  bytes,
  colors,
  Failure,
  formats,
  Icon,
  NavTile,
  Section,
  showMessage,
  Spinner,
  t,
  Tiles,
} from "@lantharos/kontur";
import type { Item } from "../catalog.ts";
import { beingWorkedOn } from "../management/activity.tsx";
import { locked } from "../permissions/policy.tsx";
import { check, checking, found, waiting as total } from "../store/actions.ts";
import { preview } from "../store/data.ts";
import { path } from "../store/media/pictures.ts";
import { Fan } from "./fan.tsx";
import { updateAll, updates, type UpdateGroup } from "./model.ts";
import { iconOf, UpdateRow } from "./row.tsx";

const failure = feed<{ revision: number; error: string }>("schelf.updateError");
const list = (names: string[]) => new Intl.ListFormat(formats()).format(names);

function Disc({ children, plain }: { children: Child; plain?: boolean }) {
  return (
    <view
      class="size-[110px] items-center justify-center rounded-full"
      style={() => ({ background: tone(plain ? colors.text : colors.accent) + "18" })}
    >
      <view
        class="size-[86px] items-center justify-center rounded-full"
        style={{ background: plain ? colors.popup : colors.accent, boxShadow: { y: 4, blur: 14, color: "#00000022" } }}
      >
        {children}
      </view>
    </view>
  );
}

function ownIcons() {
  const icons = apps()
    .filter((app) => app.launchable && app.icon)
    .map((app) => app.icon);
  return [...new Set(icons)];
}

type Standing = "preview" | "checking" | "failed" | "available" | "held" | "current";

function Hero({ standing }: { standing: Standing }) {
  const waiting = createMemo(() =>
    updates().filter(({ review, action, keys }) => !review && !locked(action.key) && !beingWorkedOn(keys)),
  );
  const size = () => updates().reduce((sum, { action }) => sum + action.size, 0);
  const icons = createMemo(() => [...new Set(updates().map(iconOf).filter(Boolean))].join("\n"));
  const titles: Record<Standing, () => string> = {
    preview: () => t("store-preview"),
    checking: () => t("updates-checking"),
    failed: () => t("updates-title"),
    available: () => t("updates-count", { count: total() }),
    held: () => t("updates-none-found"),
    current: () => t("updates-up-to-date"),
  };
  const fan = () => {
    const [middle, ...others] = icons().split("\n").filter(Boolean);
    if (standing === "available")
      return middle ? (
        <Fan icons={others}>
          <image class="size-[92px]" src={path(middle)} fit="contain" />
        </Fan>
      ) : (
        <Fan icons={[]}>
          <Disc>
            <Icon name="download" size={42} color={colors.accentText} />
          </Disc>
        </Fan>
      );
    return (
      <Fan icons={ownIcons()}>
        <Disc plain={standing !== "current"}>
          {standing === "checking" ? (
            <Spinner size={34} color={colors.text} />
          ) : standing === "current" ? (
            <Icon name="check" size={48} color={colors.accentText} />
          ) : (
            <Icon name={standing === "held" ? "hourglass" : "download"} size={38} color={colors.text} />
          )}
        </Disc>
      </Fan>
    );
  };
  return (
    <view class="flex-col items-center gap-5 pt-6 pb-5">
      {fan}
      <view class="flex-col items-center gap-1">
        <view class="text-title font-semibold text-center" accessibility={{ role: "heading" }}>
          {titles[standing]}
        </view>
        {() =>
          standing === "available" &&
          size() > 0 && <view class="text-body text-muted">{t("app-size-download", { size: bytes(size()) })}</view>
        }
      </view>
      {standing !== "checking" && standing !== "preview" && (
        <view class="items-center gap-2">
          <Button label={t("updates-check-now")} onClick={check} busy={checking} />
          {() =>
            waiting().length > 1 && (
              <Button
                primary
                label={t("updates-update-all")}
                disabled={checking}
                onClick={() => updateAll(waiting())}
              />
            )
          }
        </view>
      )}
    </view>
  );
}

function Notices() {
  return () => {
    const state = found()?.data;
    if (!state) return null;
    const { sabine, stranded, ahead, failed } = state;
    const broken = failure();
    const unfinished = broken?.revision === found()?.revision && broken?.error;
    const all = [
      unfinished && (
        <NavTile
          icon="triangle-alert"
          label={t("updates-not-started")}
          onClick={() => showMessage(t("updates-not-started"), unfinished)}
        />
      ),
      !!failed.length && (
        <NavTile
          icon="triangle-alert"
          label={t("updates-incomplete")}
          onClick={() => showMessage(t("updates-incomplete"), failed.join("\n\n"))}
        />
      ),
      sabine && (
        <NavTile
          icon="layers"
          label={t("updates-sabine-waiting", { version: sabine.version })}
          detail={t("updates-sabine-waiting-for", { apps: list(sabine.apps) })}
        />
      ),
      !!stranded.length && (
        <NavTile
          icon="hourglass"
          label={t("updates-sabine-stranded")}
          detail={t("updates-sabine-stranded-for", { apps: list(stranded) })}
        />
      ),
      !!ahead.length && <NavTile icon="refresh-cw" label={t("updates-with-restart")} detail={list(ahead)} />,
    ].filter(Boolean);
    return (
      !!all.length && (
        <Tiles columns={2} narrowest={300} fill>
          {all}
        </Tiles>
      )
    );
  };
}

function Rows({ platform, show }: { platform: boolean; show: (item: Item) => void }) {
  const shown = () => updates().filter(({ entry }) => entry.platform === platform);
  return (
    <view class="flex-col">
      <For each={shown} by={({ entry }: UpdateGroup) => entry.key}>
        {(update) => <UpdateRow update={update} show={show} />}
      </For>
    </view>
  );
}

export function Updates({ show }: { show: (item: Item) => void }) {
  const standing = createMemo((): Standing => {
    if (preview()) return "preview";
    const reply = found();
    if (!reply) return "checking";
    if (!reply.data) return "failed";
    if (reply.data.apps.length) return "available";
    const { sabine, stranded, failed } = reply.data;
    return sabine || stranded.length || failed.length ? "held" : "current";
  });
  const alone = createMemo(() => standing() !== "available" && !found()?.data?.ahead.length && standing() !== "held");
  const platforms = createMemo(() => updates().some(({ entry }) => entry.platform));
  return (
    <view class="grow flex-col gap-4 px-5 pb-6" style={() => ({ justify: alone() ? "center" : "start" })}>
      {() =>
        standing() === "failed" ? (
          <Failure title={t("updates-failed")} reason={found()?.error} onRetry={check} />
        ) : (
          <Hero standing={standing()} />
        )
      }
      <Notices />
      <Rows platform={false} show={show} />
      {() =>
        platforms() && (
          <Section title={t("updates-platforms")}>
            <Rows platform show={show} />
          </Section>
        )
      }
    </view>
  );
}
