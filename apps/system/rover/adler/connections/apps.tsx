import { createMemo, createResource, createSignal, type Accessor } from "@lantharos/adler";
import {
  AppIcon,
  Dialog,
  Icon,
  NavTile,
  openDialog,
  PickerDialog,
  t,
  type MenuGroups,
  type MenuItem,
} from "@lantharos/kontur";
import {
  appsFor,
  convert,
  convertible,
  extensionOpened,
  extensions,
  fileApps,
  print as printFiles,
  runExtension,
  setDefaultApp,
  type App,
  type Entry,
  type FileAction,
} from "../commands.ts";
import { printableType } from "../files/classify.ts";
import { isPlace } from "../folder/entries.ts";
import type { Browser } from "../model.ts";

function matches(action: FileAction, entry: Entry) {
  if (entry.directory) return action.kind !== "files";
  if (action.kind === "folders") return false;
  if (!action.types.length && !action.extensions.length) return true;
  const mime = entry.mimeType ?? "";
  const extension = entry.name.includes(".") ? entry.name.slice(entry.name.lastIndexOf(".") + 1).toLowerCase() : "";
  return (
    action.types.some((type) => type === mime || type === mime.split("/")[0] + "/*") ||
    action.extensions.some((key) => key.toLowerCase() === extension)
  );
}
function localFiles(entries: Entry[]) {
  return entries.length > 0 && entries.every((entry) => !entry.locked && isPlace(entry.uri));
}
export function printAction(entries: Entry[]): MenuItem | undefined {
  if (!localFiles(entries) || !entries.every((entry) => !entry.directory && printableType(entry.mimeType))) return;
  return {
    label: t("rover-menu-print"),
    icon: "printer",
    trailing: `${t("rover-key-ctrl")}+P`,
    onClick: () => printFiles(entries.map((entry) => entry.uri)),
  };
}
export function fileActions(entries: Entry[]) {
  const items: MenuItem[] = [];
  if (!localFiles(entries)) return items;
  const uris = entries.map((e) => e.uri);
  const print = printAction(entries);
  if (print) items.push(print);
  if (convertible() && entries.every((e) => !e.directory))
    items.push({ label: t("rover-menu-convert"), icon: "refresh-cw", onClick: () => convert(uris) });
  for (const action of extensions() ?? []) {
    if ((entries.length > 1 && !action.multiple) || !entries.every((e) => matches(action, e))) continue;
    items.push({
      label: action.label,
      icon: "puzzle",
      onClick: () => {
        if (!action.items) return runExtension(action.id, uris);
        void extensionOpened(action.id);
        openDialog((close) => <ExtensionDialog id={action.id} uris={uris} close={close} />);
      },
    });
  }
  return items;
}
function Item({
  icon,
  label,
  disabled,
  run,
}: {
  icon: string | null;
  label: string;
  disabled?: boolean;
  run: () => void;
}) {
  return (
    <view
      class="items-center h-10 shrink-0 gap-3 px-2 rounded-row hover:bg-hover"
      style={{ opacity: disabled ? 0.5 : 1 }}
      accessibility={{ role: "button", label, disabled }}
      onClick={() => {
        if (!disabled) run();
      }}
    >
      {icon ? <image class="size-6" src={icon} fit="contain" /> : <Icon name="app-window" />}
      <view class="grow min-w-0 text-body truncate">{label}</view>
    </view>
  );
}
/** The apps that suit a file, its usual one first, looked up while it's wanted. */
function createSuggestions(uri: string, wanted: Accessor<boolean> = () => true) {
  const found = createResource(() => wanted() && uri, appsFor);
  const all = () => {
    const suited = found();
    return suited && (suited.default ? [suited.default, ...suited.others] : suited.others);
  };
  return { all, usual: () => found()?.default, reload: found.reload };
}

/** Says which app opens a file like this one, and lets another take over. Missing while nothing can. */
export function defaultAppTile(uri: string) {
  const suggested = createSuggestions(uri);
  async function choose(id: string) {
    await setDefaultApp(uri, id);
    suggested.reload();
  }
  return () => {
    const apps = suggested.all();
    if (!apps?.length) return;
    const current = suggested.usual();
    return (
      <NavTile
        label={t("rover-properties-opens-with")}
        value={current?.name ?? t("rover-properties-choose-app")}
        leading={<AppIcon src={current?.icon} size={30} />}
        onClick={() =>
          openDialog((close) => (
            <PickerDialog
              title={t("rover-properties-choose-app")}
              value={() => current?.id ?? null}
              options={apps.map(({ id, name }) => [id, name] as const)}
              leading={(id) => <AppIcon src={apps.find((app) => app.id === id)!.icon} size={26} />}
              onChange={choose}
              onClose={close}
            />
          ))
        }
      />
    );
  };
}

/** The apps that suit a file best, its usual one first. */
export function OpenWith({ app, entry }: { app: Browser; entry: Entry }) {
  const suggested = createSuggestions(entry.uri);
  return () => {
    const apps = suggested.all()?.slice(0, 3);
    if (!apps?.length) return;
    return (
      <view class="flex-col" style={{ margin: [0, -8, 0, -8] }}>
        <view class="text-caption text-muted px-2 pb-1">{t("rover-open-with")}</view>
        {apps.map(({ id, name, icon }) => (
          <Item icon={icon} label={name} run={() => app.openWith(entry, id)} />
        ))}
      </view>
    );
  };
}

/** The apps that could open a file, those that suit it first and the others in a menu of their own. */
export function openIn(app: Browser, entry: Entry): MenuItem {
  const [opened, open] = createSignal(false);
  const [openedOthers, openOthers] = createSignal(false);
  const suggested = createSuggestions(entry.uri, opened);
  const everything = createResource(openedOthers, fileApps);
  const row = ({ id, name, icon }: App): MenuItem => ({
    label: name,
    leading: () => <AppIcon src={() => icon} size={18} />,
    trailing: id === suggested.usual()?.id ? t("rover-open-in-default") : undefined,
    onClick: () => app.openWith(entry, id),
  });
  function others(): MenuGroups | null {
    openOthers(true);
    const suited = new Set(suggested.all()?.map((app) => app.id));
    const rest = everything()?.filter((app) => !suited.has(app.id));
    if (!rest) return null;
    return [rest.length ? rest.map(row) : [{ label: t("rover-open-in-none"), disabled: true }]];
  }
  return {
    label: t("rover-menu-open-in"),
    icon: "app-window",
    submenu: () => {
      open(true);
      const apps = suggested.all();
      return apps ? [apps.map(row), [{ label: t("rover-open-in-other"), icon: "ellipsis", submenu: others }]] : null;
    },
  };
}

function ExtensionDialog({ id, uris, close }: { id: string; uris: string[]; close: () => void }) {
  const action = createMemo(() => extensions()?.find((action) => action.id === id));
  return () => {
    const { label, items } = action() ?? {};
    if (!items) return;
    return (
      <Dialog title={label!} onClose={close}>
        <view class="flex-col" style={{ margin: [0, -8, 0, -8] }}>
          {items.map((item) =>
            item.kind === "separator" ? (
              <view class="h-px my-1 mx-2 bg-line" />
            ) : (
              <Item
                label={item.label}
                icon={item.icon}
                disabled={item.disabled}
                run={() => {
                  if (!item.keepsMenuOpen) close();
                  void runExtension(id, uris, item.key);
                }}
              />
            ),
          )}
        </view>
      </Dialog>
    );
  };
}
