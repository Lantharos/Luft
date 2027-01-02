import { onKey, shortcutKey } from "@lantharos/adler";
import {
  Button,
  ConfirmDialog,
  dialogOpen,
  MenuButton,
  type MenuGroups,
  type MenuItem,
  notify,
  openDialog,
  t,
  textFocused,
  ToolbarButton,
} from "@lantharos/kontur";
import { geometries } from "./board/geometry.ts";
import { deleteMade, exportLayout, exportMethod, type Geometry, type LayoutFormat } from "./commands.ts";
import { openLayoutDetails, openMethodDetails } from "./dialogs/details.tsx";
import { openNewLayout } from "./dialogs/newLayout.tsx";
import { openResults } from "./dialogs/results.tsx";
import type { LayoutEditor } from "./layout/editor.ts";
import { pairProblems, type Issue } from "./layout/issues.ts";
import { inSources, use } from "./state/library.ts";
import { leaveDeleted, openPage, type Open } from "./state/page.ts";

type Editable = Exclude<Open, { kind: "view" }>;

const shapes = (current: Geometry, choose: (shape: Geometry) => void): MenuItem[] =>
  geometries.map(([value, shape]) => ({
    label: t("keyboards-shape", { shape }),
    checked: value === current,
    onClick: () => choose(value),
  }));

function openDelete({ editor, kind, id }: Editable) {
  openDialog((close) => (
    <ConfirmDialog
      title={t("keyboards-delete-title", { kind })}
      detail={inSources({ kind, id }) ? t("keyboards-delete-description") : undefined}
      confirm={t("keyboards-delete-confirm")}
      onClose={close}
      onConfirm={() => {
        close();
        editor.discard();
        void deleteMade({ kind, id }).then(leaveDeleted);
      }}
    />
  ));
}

/** Saves a file with what’s open, once its last changes are in. */
async function save({ editor }: Editable, exported: () => Promise<boolean>) {
  await editor.save();
  if (await exported()) notify({ title: t("keyboards-saved") });
}

function exports(open: Editable): MenuItem {
  if (open.kind === "method")
    return { label: t("keyboards-method-export"), icon: "download", onClick: () => void save(open, () => exportMethod(open.id)) };
  const formats: LayoutFormat[] = ["symbols", "keymap", ...(open.editor.layout().dead.length ? ["compose" as const] : []), "klc"];
  return {
    label: t("keyboards-export"),
    icon: "download",
    submenu: () => [
      formats.map((format) => ({
        label: t(`keyboards-layout-export-${format}`),
        onClick: () => void save(open, () => exportLayout(open.id, format)),
      })),
    ],
  };
}

function more(open: Editable): MenuGroups {
  const { kind } = open;
  const details = () => (open.kind === "layout" ? openLayoutDetails(open.editor) : openMethodDetails(open.editor));
  return [
    [
      { label: t("keyboards-details"), icon: "pencil", onClick: details },
      exports(open),
      inSources(open) && {
        label: t("keyboards-remove-from-sources"),
        icon: "minus",
        onClick: () => use(open, false),
      },
    ],
    open.kind === "layout" ? shapes(open.editor.shape(), open.editor.setShape) : [],
    [{ label: t("keyboards-delete", { kind }), icon: "trash-2", destructive: true, onClick: () => openDelete(open) }],
  ];
}

function show(editor: LayoutEditor, { key, level, dead }: Issue) {
  editor.showDead(dead ?? null);
  if (key) editor.select(key, level);
  else if (pairProblems(editor.openDead()!).size) openResults(editor);
}

function Issues({ editor }: { editor: LayoutEditor }) {
  return () =>
    editor.issues().length > 0 && (
      <MenuButton
        toolbar
        icon="circle-alert"
        label={t("keyboards-issues")}
        groups={() => [editor.issues().map((issue) => ({ label: issue.text, onClick: () => show(editor, issue) }))]}
      />
    );
}

function EditActions({ open }: { open: Editable }) {
  const { editor } = open;
  onKey((key) => {
    if (!(key.ctrl || key.logo) || key.alt || textFocused() || dialogOpen()) return;
    const letter = shortcutKey(key);
    if (letter !== "z" && letter !== "y") return;
    if (letter === "y" || key.shift) editor.redo();
    else editor.undo();
    return true;
  });
  return (
    <>
      {open.kind === "layout" && <Issues editor={open.editor} />}
      <ToolbarButton icon="undo-2" label={t("keyboards-undo")} disabled={() => !editor.canUndo()} onClick={editor.undo} />
      <ToolbarButton icon="redo-2" label={t("keyboards-redo")} disabled={() => !editor.canRedo()} onClick={editor.redo} />
      {() =>
        !inSources(open) && (
          <view class="mx-1">
            <Button label={t("keyboards-add-to-sources")} onClick={() => use(open, true)} />
          </view>
        )
      }
      <MenuButton toolbar icon="ellipsis" label={t("keyboards-more")} groups={() => more(open)} />
    </>
  );
}

/** What can be done about the page that’s open. */
export function Actions({ open }: { open: Open }) {
  if (open.kind !== "view") return <EditActions open={open} />;
  const { id, viewer } = open;
  return (
    <>
      <view class="mx-1">
        {viewer.custom ? (
          <Button label={t("keyboards-view-edit")} onClick={() => void openPage({ kind: "layout", id })} />
        ) : (
          <Button label={t("keyboards-view-copy")} onClick={() => openNewLayout(id)} />
        )}
      </view>
      <MenuButton
        toolbar
        icon="ellipsis"
        label={t("keyboards-more")}
        groups={() => [shapes(viewer.shape(), viewer.setShape)]}
      />
    </>
  );
}
