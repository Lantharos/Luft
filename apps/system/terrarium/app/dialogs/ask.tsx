import { ConfirmDialog, openDialog, PromptDialog, t } from "@lantharos/kontur";
import {
  changeMachine,
  deleteMachine,
  deleteSnapshot,
  forkMachine,
  forkSnapshot,
  restoreSnapshot,
  stopMachine,
  type Machine,
  type Snapshot,
} from "../commands.ts";

export function askRename({ id, name }: Machine) {
  openDialog((close) => (
    <PromptDialog
      title={t("terrarium-rename-title")}
      value={name}
      confirm={t("terrarium-rename-action")}
      onConfirm={(next) => changeMachine(id, { name: next })}
      onClose={close}
    />
  ));
}

/** Makes another machine from this one, as it is or as it was in a snapshot. */
export function askFork({ id, name }: Machine, snapshot?: Snapshot) {
  openDialog((close) => (
    <PromptDialog
      title={t("terrarium-fork-title")}
      value={t("terrarium-fork-name", { name })}
      confirm={t("terrarium-fork-action")}
      onConfirm={(next) => (snapshot ? forkSnapshot(id, snapshot.id, next) : forkMachine(id, next))}
      onClose={close}
    />
  ));
}

export function askDelete({ id, name }: Machine) {
  openDialog((close) => (
    <ConfirmDialog
      title={t("terrarium-delete-title", { name })}
      detail={t("terrarium-delete-detail")}
      confirm={t("terrarium-delete-action")}
      onConfirm={() => deleteMachine(id)}
      onClose={close}
    />
  ));
}

export function askTurnOff({ id, name }: Machine) {
  openDialog((close) => (
    <ConfirmDialog
      title={t("terrarium-turn-off-title", { name })}
      detail={t("terrarium-turn-off-detail")}
      confirm={t("terrarium-turn-off")}
      onConfirm={() => stopMachine(id, true)}
      onClose={close}
    />
  ));
}

export function askRestore({ id, name }: Machine, snapshot: Snapshot, done: () => void) {
  openDialog((close) => (
    <ConfirmDialog
      title={t("terrarium-restore-title", { name: snapshot.name })}
      detail={t("terrarium-restore-detail", { name })}
      confirm={t("terrarium-restore-action")}
      destructive={false}
      onConfirm={() => restoreSnapshot(id, snapshot.id).then(done)}
      onClose={close}
    />
  ));
}

export function askDeleteSnapshot({ id }: Machine, snapshot: Snapshot, done: () => void) {
  openDialog((close) => (
    <ConfirmDialog
      title={t("terrarium-delete-snapshot-title", { name: snapshot.name })}
      detail={t("terrarium-delete-snapshot-detail")}
      confirm={t("terrarium-delete-snapshot-action")}
      onConfirm={() => deleteSnapshot(id, snapshot.id).then(done)}
      onClose={close}
    />
  ));
}
