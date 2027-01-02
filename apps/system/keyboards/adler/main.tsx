import { createMemo, For, onCloseRequest, quit } from "@lantharos/adler";
import {
  Button,
  IconButton,
  PageBody,
  PageTitle,
  PageTransition,
  Scroll,
  Shell,
  SidebarItem,
  t,
  Toast,
} from "@lantharos/kontur";
import { Actions } from "./actions.tsx";
import { openNewLayout } from "./dialogs/newLayout.tsx";
import { openNewMethod } from "./dialogs/newMethod.tsx";
import { LayoutPage } from "./layout/page.tsx";
import { MethodPage } from "./method/page.tsx";
import { followLaunch } from "./state/launch.ts";
import { layouts, methods, type Made } from "./state/library.ts";
import { notice, notify } from "./state/notice.ts";
import { focused, open, openPage, page, ready, saveOpen } from "./state/page.ts";
import { ViewPage } from "./view/page.tsx";

function Group({ title, add, onAdd }: { title: string; add: string; onAdd: () => void }) {
  return (
    <view class="items-center shrink-0 pl-3" style={{ height: 36 }}>
      <view class="grow text-caption text-muted font-medium">{title}</view>
      <IconButton icon="plus" size={16} label={add} onClick={onAdd} />
    </view>
  );
}

function Item({ kind, id, name, short }: Made & { name: string; short: string }) {
  return (
    <SidebarItem
      icon={kind === "layout" ? "keyboard" : "languages"}
      leading={short ? <view class="text-caption font-semibold text-muted">{short}</view> : undefined}
      label={name}
      selected={() => page()?.kind === kind && page()?.id === id}
      onClick={() => void openPage({ kind, id })}
    />
  );
}

function Places() {
  return (
    <Scroll fill aside>
      <view class="flex-col grow shrink-0" focusGroup>
        <Group title={t("keyboards-sidebar-layouts")} add={t("keyboards-new-layout")} onAdd={() => openNewLayout()} />
        <For each={layouts} by={({ id }) => id}>
          {(each) => () => <Item kind="layout" {...each()} />}
        </For>
        <view style={{ height: 12 }} />
        <Group title={t("keyboards-sidebar-methods")} add={t("keyboards-new-method")} onAdd={openNewMethod} />
        <For each={methods} by={({ id }) => id}>
          {(each) => () => <Item kind="method" {...each()} short={each().label} />}
        </For>
      </view>
    </Scroll>
  );
}

function Welcome() {
  return (
    <view class="grow flex-col items-center justify-center gap-6 pb-12">
      <view class="text-page font-semibold">{t("keyboards-welcome")}</view>
      <view class="gap-2">
        <Button primary label={t("keyboards-welcome-layout")} onClick={() => openNewLayout()} />
        <Button label={t("keyboards-welcome-method")} onClick={openNewMethod} />
      </view>
    </view>
  );
}

function Page() {
  const now = open();
  if (!now) return ready() && <Welcome />;
  if (now.kind === "method") return <MethodPage editor={now.editor} />;
  if (now.kind === "view") return <ViewPage viewer={now.viewer} />;
  return (
    <Scroll fill>
      <PageBody>
        <LayoutPage editor={now.editor} />
      </PageBody>
    </Scroll>
  );
}

function title() {
  const now = open();
  if (!now) return "";
  if (now.kind === "view") return now.viewer.layout.name;
  return now.kind === "layout" ? now.editor.layout().name : now.editor.method().name;
}

export function Main() {
  followLaunch();
  onCloseRequest(() => void saveOpen().then(quit));
  const key = createMemo(() => open() && `${open()!.kind}:${open()!.id}`);
  return () => (
    <Shell
      title={<PageTitle text={title} />}
      actions={
        <view class="items-center gap-1">
          {() => {
            const now = open();
            return now && <Actions open={now} />;
          }}
        </view>
      }
      sidebar={focused() ? undefined : <Places />}
      overlay={<Toast current={notice} dismiss={() => notify(null)} />}
    >
      <view class="grow min-h-0">
        <PageTransition location={() => key() ?? undefined} view={() => open()?.kind ?? "welcome"}>
          {Page}
        </PageTransition>
      </view>
    </Shell>
  );
}
