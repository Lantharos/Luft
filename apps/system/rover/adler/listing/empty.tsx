import { Button, Empty, t } from "@lantharos/kontur";
import type { Browser } from "../model.ts";
import { about } from "../sidebar/about.ts";

export function FolderFailure({ app }: { app: Browser }) {
  const error = app.error()!;
  if (error.kind === "disconnected")
    return (
      <Empty
        icon="server"
        title={t("rover-empty-disconnected-title")}
        detail={error.message || undefined}
        action={<Button primary label={t("rover-connect")} onClick={app.reload} />}
      />
    );
  if (error.kind === "locked")
    return (
      <Empty
        icon="lock"
        title={t("rover-empty-locked-title")}
        action={<Button primary label={t("rover-unlock")} onClick={() => about(error.message, "unlock")} />}
      />
    );
  if (error.kind === "other")
    return (
      <Empty
        icon="circle-alert"
        title={t("rover-empty-failed-title")}
        detail={error.message}
        action={<Button label={t("rover-more-refresh")} onClick={app.reload} />}
      />
    );
  const home = app.places()?.find((place) => place.icon === "user-home");
  const denied = error.kind === "denied";
  const action = app.previous().length
    ? { label: t("rover-empty-go-back"), onClick: app.back }
    : home && home.uri !== app.location()
      ? { label: t("rover-empty-go-home"), onClick: () => app.visit(home.uri) }
      : { label: t("rover-more-refresh"), onClick: app.reload };
  return (
    <Empty
      icon={denied ? "lock" : "folder-x"}
      title={t(denied ? "rover-empty-denied-title" : "rover-empty-missing-title")}
      detail={t(denied ? "rover-empty-denied-message" : "rover-empty-missing-message")}
      action={<Button {...action} />}
    />
  );
}

export function EmptyFolder({ app }: { app: Browser }) {
  return () => {
    if (app.error()) return <FolderFailure app={app} />;
    if (app.trash()) return <Empty icon="user-trash" title={t("rover-trash-empty")} />;
    if (app.location() === "recent:///")
      return <Empty icon="document-open-recent" title={t("rover-empty-recent-title")} />;
    return (
      <Empty
        icon="folder-open"
        title={t("rover-empty-folder-title")}
        action={!app.virtual() && <Button label={t("rover-new-folder")} onClick={() => app.create("folder")} />}
      />
    );
  };
}
