import { ConfirmDialog, openDialog, PromptDialog, t } from "@luft/kontur";
import { change, goHome, machines, open, remove, setMachines } from "../state.ts";
import type { Machine, Snapshot } from "../types.ts";

export function askName(machine: Machine, what: "rename" | "fork") {
  const { id, name } = machine;
  openDialog((close) => (
    <PromptDialog
      title={t(`terrarium-${what}-title`)}
      value={what === "fork" ? t("terrarium-fork-name", { name }) : name}
      action={t(`terrarium-${what}-action`)}
      onSubmit={(next) =>
        what === "rename"
          ? change(id, { name: next })
          : setMachines([...machines(), { ...machine, id: String(Date.now()), name: next, snapshots: [] }])
      }
      onClose={close}
    />
  ));
}

export function askDelete({ id, name }: Machine) {
  openDialog((close) => (
    <ConfirmDialog
      title={t("terrarium-delete-title", { name })}
      detail={t("terrarium-delete-detail")}
      action={t("terrarium-delete-action")}
      onConfirm={() => {
        if (open()?.id === id) goHome();
        remove(id);
        close();
      }}
      onClose={close}
    />
  ));
}

export function askRestore({ id, name }: Machine, snapshot: Snapshot, done: () => void) {
  openDialog((close) => (
    <ConfirmDialog
      title={t("terrarium-restore-title", { name: snapshot.name })}
      detail={t("terrarium-restore-detail", { name })}
      action={t("terrarium-restore-action")}
      destructive={false}
      onConfirm={() => {
        change(id, { picture: snapshot.picture });
        done();
        close();
      }}
      onClose={close}
    />
  ));
}
