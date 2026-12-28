import { createMemo, createSignal, For, type Accessor, type Child } from "@lantharos/adler";
import { Button, Dialog, Icon, IconButton, Scroll, Spinner, TextField, colors, t } from "@luft/porcelain";
import { repository, type Repository, type Project } from "./state.ts";

function Rows<T>({ list, line, render }: { list: Accessor<T[]>; line: number; render: (entry: T) => Child }) {
  const [height, resize] = createSignal(0);
  const [scroll, move] = createSignal(0);
  const limit = createMemo(() => Math.max(0, list().length * line - height()));
  const top = createMemo(() => Math.min(limit(), scroll()));
  const first = createMemo(() => Math.floor(top() / line));
  const last = createMemo(() => Math.ceil((top() + height()) / line));
  const visible = () =>
    list()
      .slice(first(), last())
      .map((value, i) => ({ value, index: first() + i }));
  return (
    <view
      class="relative grow min-h-0 overflow-hidden"
      onLayout={(_, h) => resize(h)}
      onScroll={(dy) => move(Math.max(0, Math.min(limit(), top() + dy)))}
    >
      <For each={visible} by={(row) => row.index}>
        {(row) => (
          <view class="absolute w-full items-center" style={() => ({ height: line, y: row().index * line - top() })}>
            {() => render(row().value)}
          </view>
        )}
      </For>
    </view>
  );
}

function Choice({ label, checked, click }: { label: string; checked: Accessor<boolean>; click: () => void }) {
  return (
    <view
      class="size-7 shrink-0 items-center justify-center"
      accessibility={() => ({ role: "checkbox", label, checked: checked() })}
      onClick={click}
    >
      <view
        class="size-[18px] rounded-md justify-center items-center"
        style={() => ({
          background: checked() ? colors.accent : colors.field,
          borderWidth: 1,
          borderColor: checked() ? colors.accent : colors.muted,
        })}
      >
        {() => checked() && <Icon name="check" color={colors.surface} size={13} />}
      </view>
    </view>
  );
}

function Changes({ repo }: { repo: Repository }) {
  return (
    <view class="flex-col w-[245px] shrink-0 gap-1">
      <view class="items-center gap-1.5 px-1 h-8">
        <Choice label={t("rover-project-all")} checked={repo.all} click={repo.toggleAll} />
        <view class="text-sm font-semibold text-text grow truncate">
          {() => t("rover-vcs-changed-files", { count: repo.files().length })}
        </view>
      </view>
      <Rows
        list={repo.files}
        line={49}
        render={([path, state]) => (
          <view
            class="items-center w-full h-[47px] gap-1.5 rounded-[10px] px-1"
            style={() => ({
              background: repo.file() === path ? colors.selected : undefined,
              hover: { background: colors.hover },
            })}
            accessibility={{ role: "button", label: path }}
            onClick={() => repo.show(path)}
          >
            <Choice label={path} checked={() => repo.chosen().has(path)} click={() => repo.toggle(path)} />
            <view class="flex-col grow min-w-0 gap-1 pr-1">
              <view class="text-sm truncate">{path.split("/").at(-1)}</view>
              <view class="text-[12px] text-muted truncate">
                {t("rover-vcs-status-" + state)}
                {path.includes("/") ? " · " + path.slice(0, path.lastIndexOf("/")) : ""}
              </view>
            </view>
          </view>
        )}
      />
    </view>
  );
}

function Diff({ repo }: { repo: Repository }) {
  const lines = createMemo(() => repo.diff()?.text.split("\n") ?? []);
  return (
    <view class="flex-col grow min-w-0 gap-1">
      <view class="h-8 items-center">
        <view class="text-sm text-muted grow min-w-0 truncate">{() => repo.file() ?? t("rover-vcs-diff")}</view>
      </view>
      <view class="flex-col grow min-h-0 bg-recess rounded-[12px] p-2.5">
        {() => {
          if (repo.pending() === "diff")
            return (
              <view class="grow justify-center items-center">
                <Spinner />
              </view>
            );
          if (!repo.diff()?.text)
            return (
              <view class="grow items-center justify-center text-muted text-sm">
                {repo.file() ? t("rover-project-no-diff") : t("rover-vcs-diff-empty")}
              </view>
            );
          return (
            <Rows
              list={lines}
              line={21}
              render={(text) => {
                const added = text.startsWith("+") && !text.startsWith("+++");
                const deleted = text.startsWith("-") && !text.startsWith("---");
                return (
                  <view
                    class="grow min-w-0 px-1 h-[21px] items-center"
                    style={{ background: added ? "#45b07324" : deleted ? "#d14c4724" : undefined }}
                  >
                    <view
                      class="text-[12px] truncate grow min-w-0"
                      style={{ fontFamily: "monospace", color: text.startsWith("@@") ? colors.accent : colors.text }}
                    >
                      {text}
                    </view>
                  </view>
                );
              }}
            />
          );
        }}
        {() => repo.diff()?.truncated && <view class="text-[12px] text-muted">{t("rover-project-limited")}</view>}
      </view>
    </view>
  );
}

function Failure({ message }: { message: Accessor<string> }) {
  return () =>
    message() && (
      <view class="h-[65px] flex-col">
        <Scroll>
          <view class="text-sm" style={{ color: { light: "#aa3b2c", dark: "#ff9785" } }}>
            {message()}
          </view>
        </Scroll>
      </view>
    );
}

export function VersionControl({ project, close }: { project: Project; close: () => void }) {
  const repo = repository(project);
  return () => {
    if (!repo.status())
      return (
        <Dialog
          title={t("rover-vcs-trust-title", { folder: project.name })}
          width={490}
          onClose={close}
          actions={
            <>
              <Button label={t("rover-cancel")} onClick={close} />
              <Button
                label={t("rover-vcs-trust-confirm")}
                primary
                busy={repo.busy}
                onClick={() => repo.request({ action: "trust" })}
              />
            </>
          }
        >
          <view class="items-center gap-3">
            <Icon name="git-branch" size={22} />
            <view class="grow min-w-0 text-sm text-muted">{project.address}</view>
          </view>
          <view class="text-sm">{t("rover-vcs-trust-description")}</view>
          <Failure message={repo.error} />
        </Dialog>
      );
    if (repo.confirmSync()) {
      const cancel = () => {
        if (!repo.busy()) repo.setConfirmSync(false);
      };
      return (
        <Dialog
          title={t("rover-project-sync-title", { project: project.name })}
          onClose={cancel}
          actions={
            <>
              <Button label={t("rover-cancel")} disabled={repo.busy} onClick={cancel} />
              <Button label={t("rover-vcs-sync")} busy={repo.busy} primary onClick={() => repo.request({ action: "sync" })} />
            </>
          }
        >
          <view class="text-sm">{t("rover-project-sync-description")}</view>
        </Dialog>
      );
    }
    return (
      <Dialog
        width={765}
        title={project.name}
        onClose={() => {
          if (repo.pending() !== "commit") close();
        }}
      >
        <view class="items-center gap-2">
          <Icon name="git-branch" />
          <view class="text-sm font-medium grow min-w-0 truncate">
            {() => repo.status()?.branch ?? t("rover-vcs-repository")}
          </view>
          <view class="text-[13px] text-muted">
            {() => {
              const status = repo.status()!;
              return status.ahead != null
                ? t("rover-vcs-ahead-behind", { ahead: status.ahead, behind: status.behind ?? 0 })
                : "";
            }}
          </view>
          <IconButton
            icon="refresh-cw"
            label={t("rover-vcs-refresh")}
            disabled={repo.busy}
            onClick={() => repo.request({ action: "status" })}
          />
          <Button
            label={t("rover-vcs-sync")}
            disabled={() => repo.busy() || !!repo.files().length}
            onClick={() => repo.setConfirmSync(true)}
          />
        </view>
        {() =>
          repo.files().length ? (
            <view class="min-h-0 h-[302px] gap-4">
              <Changes repo={repo} />
              <Diff repo={repo} />
            </view>
          ) : (
            <view class="h-[148px] flex-col items-center justify-center gap-3">
              <Icon name="circle-check" size={35} color={colors.muted} />
              <view class="text-sm text-muted">{t("rover-vcs-no-changes")}</view>
            </view>
          )
        }
        <Failure message={repo.error} />
        {() =>
          repo.conflicted() ? (
            <view class="text-sm text-muted">{t("rover-project-conflicts")}</view>
          ) : (
            repo.files().length > 0 && (
              <view class="items-center gap-2">
                <view class="w-0 grow">
                  <TextField
                    label={t("rover-vcs-message")}
                    placeholder={t("rover-vcs-message-placeholder")}
                    value={repo.message}
                    onChange={repo.setMessage}
                  />
                </view>
                {() => (
                  <Button
                    label={
                      repo.chosen().size
                        ? t("rover-project-commit-count", { count: repo.chosen().size })
                        : t("rover-vcs-commit")
                    }
                    primary
                    disabled={() => !repo.canCommit()}
                    busy={() => repo.pending() === "commit"}
                    onClick={repo.commit}
                  />
                )}
              </view>
            )
          )
        }
      </Dialog>
    );
  };
}
