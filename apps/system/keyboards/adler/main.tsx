import {
  Button,
  MenuButton,
  PageBody,
  PageTitle,
  PageTransition,
  Scroll,
  Shell,
  SidebarItem,
  t,
  ToolbarButton,
  IconButton,
  type MenuItem,
} from "@luft/kontur";
import { openNewLayout } from "./dialogs/newLayout.tsx";
import { LayoutPage } from "./layout/page.tsx";
import { MethodPage } from "./method/page.tsx";
import { layout, layouts, method, methods, openPage, page, type Page } from "./state.ts";

function Group({ title, add, onAdd }: { title: string; add: string; onAdd: () => void }) {
  return (
    <view class="items-center shrink-0 pl-3" style={{ height: 36 }}>
      <view class="grow text-caption text-muted font-medium">{title}</view>
      <IconButton icon="plus" size={16} label={add} onClick={onAdd} />
    </view>
  );
}

function Item({ kind, id, name, short }: Page & { name: string; short: string }) {
  return (
    <SidebarItem
      icon="keyboard"
      leading={<view class="text-caption font-semibold text-muted">{short}</view>}
      label={name}
      selected={() => page().kind === kind && page().id === id}
      onClick={() => openPage({ kind, id })}
    />
  );
}

function Places() {
  return (
    <Scroll fill aside>
      <view class="flex-col grow shrink-0" focusGroup>
        <Group title={t("keyboards-sidebar-layouts")} add={t("keyboards-new-layout")} onAdd={openNewLayout} />
        {() => layouts().map(({ id, name, short }) => <Item kind="layout" id={id} name={name} short={short} />)}
        <view style={{ height: 12 }} />
        <Group title={t("keyboards-sidebar-methods")} add={t("keyboards-new-method")} onAdd={() => {}} />
        {methods.map(({ id, name, short }) => (
          <Item kind="method" id={id} name={name} short={short} />
        ))}
      </view>
    </Scroll>
  );
}

const more = (): MenuItem[][] => [
  [{ label: t("keyboards-rename"), icon: "pencil", run: () => {} }],
  [{ label: t("keyboards-delete", { kind: page().kind }), icon: "trash-2", destructive: true, run: () => {} }],
];

function Actions() {
  return (
    <view class="items-center gap-1">
      <ToolbarButton icon="undo-2" label={t("keyboards-undo")} disabled onClick={() => {}} />
      <ToolbarButton icon="redo-2" label={t("keyboards-redo")} disabled onClick={() => {}} />
      <view class="mx-1">
        <Button label={t("keyboards-add-to-sources")} onClick={() => {}} />
      </view>
      <MenuButton toolbar icon="ellipsis" label={t("keyboards-more")} groups={more} />
    </view>
  );
}

export function Main() {
  const view = () => page().kind;
  return (
    <Shell
      title={<PageTitle text={() => (view() === "layout" ? layout().name : method().name)} />}
      actions={<Actions />}
      sidebar={<Places />}
    >
      <view class="grow min-h-0">
        <PageTransition location={() => page().kind + page().id} view={view}>
          {() => (
            <Scroll fill>
              <PageBody>{view() === "layout" ? <LayoutPage /> : <MethodPage />}</PageBody>
            </Scroll>
          )}
        </PageTransition>
      </view>
    </Shell>
  );
}
