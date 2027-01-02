import { feed } from "@lantharos/adler/shell";
import {
  ago,
  Button,
  Empty,
  Group,
  Loading,
  notify,
  Row,
  Section,
  Sections,
  SelectTile,
  t,
  Tiles,
  ToggleTile,
} from "@lantharos/kontur";
import { run } from "../../shared/bridge";
import { Action, confirm } from "../../shared/dialogs";
import { Managed } from "../../shared/managed";
import { computer } from "../../shared/system";
import type { Printer, PrintersState, PrintJob } from "./types";
import { policy } from "../../shell/visibility";
import { addPrinter } from "./add";
import { COLOR_MODES, needsAttention, papers, SIDES, statusLabel } from "./details";
import { PrintedPage } from "./picture";
import { Supplies } from "./supplies";

const HELD = 4;
const PRINTING = 5;

const known = (values: string[], labels: Record<string, string>) =>
  values.filter((value) => value in labels).map((value) => [value, t(labels[value]!)] as const);

/** The name CUPS gives the queue of a printer an organization set up. */
const queue = (name: string) => name.replace(/[^A-Za-z0-9]/g, "_");

const remove = ({ name, description }: Printer) =>
  confirm({
    title: t("settings-printers-remove-confirm", { name: description || name }),
    detail: t("settings-printers-remove-confirm-description"),
    confirm: t("settings-printers-remove"),
    op: "remove",
    data: name,
  });

function Options({ printer }: { printer: Printer }) {
  const { name, media, mediaDefault, sides, sidesDefault, colorModes, colorModeDefault } = printer;
  const configure = (key: string) => (value: string) => run("configure", { name, options: { [key]: value } });
  return (
    <Tiles fill>
      {media.length > 0 && (
        <SelectTile
          icon="file"
          label={t("settings-printers-paper")}
          value={() => mediaDefault}
          options={papers(printer).map(({ value, label }) => [value, label] as const)}
          onChange={configure("media")}
        />
      )}
      {sides.length > 0 && (
        <SelectTile
          icon="book-open"
          label={t("settings-printers-sides")}
          value={() => sidesDefault}
          options={known(sides, SIDES)}
          onChange={configure("sides")}
        />
      )}
      {colorModes.length > 0 && (
        <SelectTile
          icon="palette"
          label={t("settings-printers-color")}
          value={() => colorModeDefault}
          options={known(colorModes, COLOR_MODES)}
          onChange={configure("print-color-mode")}
        />
      )}
      {!printer.default && (
        <ToggleTile
          icon="star"
          label={t("settings-printers-default")}
          checked={() => false}
          onChange={() => run("default", name)}
        />
      )}
    </Tiles>
  );
}

function PrinterCard({ printer }: { printer: Printer }) {
  const { name, description, location, markers, temporary } = printer;
  const { preview } = computer();
  const managed = () => policy()!.printers.some((listed) => queue(listed.name) === name);
  const detail = [t(statusLabel(printer)), location, printer.default && t("settings-printers-default")];
  return (
    <view class="flex-col gap-2">
      <view class="flex-col items-center gap-4 pt-1 pb-3">
        <PrintedPage problem={needsAttention(printer)}>
          <view class="flex-col items-center gap-0.5">
            <view class="text-title font-semibold text-center text-[#1d1c1b]">{description || name}</view>
            <view class="text-body text-center text-[#1d1c1bb0]">{detail.filter(Boolean).join(" · ")}</view>
          </view>
          {markers.length > 0 && <Supplies markers={markers} />}
        </PrintedPage>
        {!preview && (
          <view class="items-center gap-2">
            <Action
              label={t("settings-printers-test-page")}
              op="test"
              data={() => name}
              done={() => notify({ title: t("settings-printers-test-page-sent"), icon: "check" })}
            />
            {() =>
              managed() ? (
                <Managed />
              ) : (
                !temporary && <Button label={t("settings-printers-remove")} onClick={() => remove(printer)} />
              )
            }
          </view>
        )}
      </view>
      {!preview && <Options printer={printer} />}
    </view>
  );
}

function Job({ job, several }: { job: PrintJob; several: boolean }) {
  const { id, name, printer, owner, created, mine } = job;
  const state = job.state === PRINTING ? "printing" : job.state === HELD ? "held" : "waiting";
  const detail = [t("settings-printers-job-" + state), several && printer, owner, ago(created)];
  return (
    <Row label={name || t("settings-printers-job-untitled")} detail={detail.filter(Boolean).join(" · ")}>
      {mine && !computer().preview && (
        <Action op="cancel" label={t("settings-printers-job-cancel")} data={() => ({ printer, job: id })} />
      )}
    </Row>
  );
}

export function Printers() {
  const status = feed<PrintersState | null>("settings.printers");
  return () => {
    const data = status();
    if (data === undefined) return <Loading label={t("settings-page-printers")} />;
    if (!data) return <Empty icon="printer" title={t("settings-printers-unavailable")} />;
    const { printers, jobs, available } = data;
    const add = !computer().preview && (
      <Button icon="plus" label={t("settings-printers-add-open")} onClick={() => addPrinter(available)} />
    );
    if (!printers.length) return <Empty icon="printer" title={t("settings-printers-empty")} action={add} />;
    return (
      <Sections>
        {printers.map((printer) => (
          <PrinterCard printer={printer} />
        ))}
        {jobs.length > 0 && (
          <Section title={t("settings-printers-queue")}>
            <Group>
              {jobs.map((job) => (
                <Job job={job} several={printers.length > 1} />
              ))}
            </Group>
          </Section>
        )}
        {add && <view class="justify-center">{add}</view>}
      </Sections>
    );
  };
}
