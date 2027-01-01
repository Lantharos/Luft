import { createMemo } from "@lantharos/adler";
import { Button, colors, Icon, t, ToolbarButton } from "@luft/kontur";
import { drive } from "../state/drives.ts";
import type { Support } from "../state/types.ts";
import { EditorBar } from "./bar.tsx";
import { FreeInspector, PartInspector } from "./inspector.tsx";
import { limitsOf } from "./limits.ts";
import { gaps, type Step } from "./model.ts";
import { described, layout, selected, steps, undo } from "./plan.ts";

const support = (filesystem: string): Support => ({ filesystem: filesystem as Support["filesystem"], available: true, missing: "", resize: 31 });

const icons: Record<Step["kind"], string> = {
  create: "plus",
  delete: "trash-2",
  place: "move-horizontal",
  format: "eraser",
  change: "pencil",
};

export function EditorActions() {
  return () =>
    steps().length > 0 && (
      <view class="items-center gap-2 mr-2">
        <ToolbarButton icon="undo-2" label={t("disks-editor-undo")} onClick={undo} />
        <Button primary label={t("disks-editor-apply")} onClick={() => {}} />
      </view>
    );
}

function Plan() {
  return () =>
    steps().length > 0 && (
      <view class="flex-col gap-2.5 pt-2">
        <view class="text-label font-semibold pl-4">{t("disks-editor-planned")}</view>
        <view class="flex-col gap-2">
          {described().map(({ sentence, loss }, index) => (
            <view class="items-center gap-3 rounded-group bg-raised pl-3.5 pr-4 py-2.5">
              <view class="size-[30px] shrink-0 rounded-full bg-control items-center justify-center">
                <Icon name={icons[steps()[index]!.kind]} size={15} color={loss ? colors.danger : colors.text} />
              </view>
              <view class="grow min-w-0 text-body">{sentence}</view>
            </view>
          ))}
        </view>
      </view>
    );
}

export function EditorPage() {
  const part = createMemo(() => layout()!.parts.find(({ key }) => key === selected()) ?? null);
  const limits = createMemo(() => part() && limitsOf(layout()!, part()!, support));
  const gap = createMemo(() => gaps(layout()!).find(({ offset }) => `free:${offset}` === selected()));
  return (
    <view class="flex-col gap-5 pt-1">
      <EditorBar layout={() => layout()!} limits={limits} />
      {() => {
        const shown = part();
        if (shown) return <PartInspector part={shown} limits={limits()!} />;
        return gap() && <FreeInspector gap={gap()!} removable={drive()!.removable} />;
      }}
      <Plan />
    </view>
  );
}
