import { createSignal } from "@lantharos/adler";
import {
  Button,
  bytes,
  Dialog,
  Empty,
  Group,
  Icon,
  language,
  Loading,
  NavTile,
  openDialog,
  Row,
  Section,
  Sections,
  t,
} from "@luft/kontur";
import type { Navigation } from "../pages";
import type { Release } from "../shared/types";
import { computer } from "../shared/system";
import { versionName } from "../system/about";
import { ComputerPicture } from "../system/computer";
import { allowedPath } from "../shell/visibility";
import { ChannelSetting, GraphicsSetting, Preferences } from "./options";
import { busy, detail, devices, image, run, summary, work, type Firmware, type Image } from "./state";
import { ask, statusIcon, UpdateAction, UpdateMeter } from "./status";

function showNotes({ version, released, notes }: Release) {
  openDialog((close) => (
    <Dialog
      size="medium"
      title={
        version
          ? t("settings-updates-notes-title", { version: versionName(version) })
          : t("settings-updates-notes-title-new")
      }
      onClose={close}
    >
      {!!released && (
        <view class="text-body text-muted">
          {t("settings-updates-released", {
            when: new Date(released * 1000).toLocaleDateString(language, { dateStyle: "long" }),
          })}
        </view>
      )}
      {notes?.map(({ title, changes }) => (
        <view class="flex-col gap-2">
          <view class="text-label font-semibold">{title}</view>
          {changes.map((text) => (
            <view class="text-body text-muted">{text}</view>
          ))}
        </view>
      ))}
    </Dialog>
  ));
}

function GoBack({ version }: { version: string | null }) {
  const title = t("settings-updates-go-back-title");
  const detail = version
    ? t("settings-updates-version", { version: versionName(version) })
    : t("settings-updates-previous-unversioned");
  const action = t("settings-updates-go-back");
  return (
    <NavTile
      icon="rotate-ccw"
      label={title}
      detail={detail}
      trailing={
        <Button
          label={action}
          disabled={() => !!busy()}
          busy={() => busy() === "rollback"}
          onClick={() => ask({ title, detail, action, run: () => run("rollback") })}
        />
      }
    />
  );
}

function Overview({ data, open }: { data: Image; open: Navigation["open"] }) {
  const { status, available, policy, channel, managed } = data;
  const release = status.returning ?? status.staged ?? available ?? status.current;
  const { os, preview } = computer();
  const { version } = status.current;
  const installed = version ? t("settings-about-version", { system: os, version: versionName(version) }) : os;
  const settled = !status.returning && !status.switching;
  return (
    <>
      <view class="flex-col gap-2">
        <view class="flex-col items-center gap-4 pt-2 pb-4">
          <ComputerPicture size={2.3}>
            <view class="flex-col items-center gap-3 px-5 w-full">
              {() => !work() && <Icon name={statusIcon(data)} size={44} color="#ffffff" />}
              <view class="w-full justify-center text-title font-semibold text-center text-[#ffffff]">
                {() => work() ?? summary(data)}
              </view>
              <view style={{ width: 180 }}>
                <UpdateMeter />
              </view>
            </view>
          </ComputerPicture>
          <view class="text-body text-muted text-center">
            {() => [installed, detail(data)].filter(Boolean).join(" · ")}
          </view>
          <UpdateAction data={data} open={open} />
        </view>
        {!!release.notes?.length && (
          <NavTile icon="sparkles" label={t("settings-updates-see-new")} onClick={() => showNotes(release)} />
        )}
      </view>
      {policy && allowedPath("system/update-settings") && <Preferences policy={policy} managed={managed} />}
      {channel && <ChannelSetting choice={channel} managed={managed.channel} />}
      {settled && (
        <view class="flex-col gap-2">
          <GraphicsSetting />
          {status.previous && !preview && <GoBack version={status.previous.version} />}
        </view>
      )}
    </>
  );
}

function FirmwareUpdates({ items }: { items: Firmware[] }) {
  const [installing, install] = createSignal("");
  return (
    <Section title={t("settings-updates-firmware")}>
      <Group>
        {items.map(({ id, name, version, current, size, restart }) => (
          <Row
            label={name}
            detail={[
              current ? current + " → " + version : version,
              size && bytes(size),
              restart && t("settings-updates-firmware-restart"),
            ]
              .filter(Boolean)
              .join(" · ")}
          >
            <Button
              label={t("settings-updates-firmware-update")}
              busy={() => busy() === "firmware" && installing() === id}
              disabled={() => !!busy()}
              onClick={() =>
                ask({
                  title: t("settings-firmware-confirm", { name }),
                  detail: t("settings-firmware-power"),
                  action: t("settings-updates-firmware-update"),
                  run: () => {
                    install(id);
                    run("firmware", { id, version });
                  },
                })
              }
            />
          </Row>
        ))}
      </Group>
    </Section>
  );
}

export function Updates({ open }: Navigation) {
  return (
    <Sections>
      {() => {
        const data = image();
        if (data === undefined) return <Loading label={t("settings-page-updates")} />;
        return data ? <Overview data={data} open={open} /> : <Empty icon="download" title={t("settings-updates-unavailable")} />;
      }}
      {() => !!devices()?.length && <FirmwareUpdates items={devices()!} />}
    </Sections>
  );
}
