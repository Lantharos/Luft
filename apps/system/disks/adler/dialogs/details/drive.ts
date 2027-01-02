import { bytes, t } from "@lantharos/kontur";
import type { Drive } from "../../state/types.ts";
import { openFacts } from "./facts.tsx";

export const openDriveDetails = (drive: Drive) =>
  openFacts(drive.name, [
    [t("disks-details-kind"), t("disks-drive-kind", { kind: drive.kind })],
    [t("disks-details-size"), t("disks-details-size-bytes", { size: bytes(drive.size), count: drive.size })],
    drive.model && [t("disks-details-model"), drive.model],
    drive.serial && [t("disks-details-serial"), drive.serial],
    [t("disks-details-device"), drive.device],
    [t("disks-details-table"), t("disks-details-table-kind", { table: drive.table ?? "none" })],
    drive.readOnly && [t("disks-details-access"), t("disks-details-read-only")],
  ]);
