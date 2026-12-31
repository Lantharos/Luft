import { motion, type Accessor } from "@lantharos/adler";
import { colors, Icon, IconButton, Ring, Spinner } from "@luft/kontur";

export interface Tab {
  title: string;
  state: "idle" | "running" | "failed" | "ringing";
  progress?: number;
}

export function TabMark({ tab, size = 15 }: { tab: Tab; size?: number }) {
  if (tab.progress !== undefined) return <Ring label={tab.title} size={size} fraction={() => tab.progress!} />;
  if (tab.state === "running") return <Spinner size={size - 1} />;
  if (tab.state === "idle") return <Icon name="folder" size={size} color={colors.muted} />;
  return (
    <view class="items-center justify-center" style={{ width: size, height: size }}>
      <view
        class="size-[7px] rounded-full"
        style={{ background: tab.state === "failed" ? colors.danger : colors.accent }}
      />
    </view>
  );
}

interface TabsProps {
  tabs: Tab[];
  current: Accessor<number>;
  activate: (index: number) => void;
}

export function Tabs({ tabs, current, activate }: TabsProps) {
  return (
    <view class="grow min-w-0 items-center gap-1">
      {tabs.map((tab, index) => {
        const selected = () => index === current();
        return (
          <view
            class="group h-[32px] min-w-0 gap-2 pl-3 pr-1.5 rounded-row items-center"
            style={() => ({
              ...(tabs.length > 1 ? { width: 0, grow: 1, maxWidth: 210 } : {}),
              hover: selected() ? undefined : { background: colors.hover },
            })}
            onClick={() => activate(index)}
            accessibility={() => ({ role: "button", label: tab.title, checked: selected() })}
          >
            {() =>
              tabs.length > 1 &&
              selected() && (
                <view
                  class="absolute inset-0 rounded-row bg-surface"
                  style={{ layoutId: motion() === "full" ? "terminal-tab" : undefined }}
                />
              )
            }
            <TabMark tab={tab} />
            <view
              class="grow min-w-0 text-body truncate"
              style={() => ({ color: selected() ? colors.text : colors.muted, fontWeight: selected() ? 600 : 500 })}
            >
              {tab.title}
            </view>
            {tabs.length > 1 && (
              <view
                class="size-5 shrink-0 rounded-full items-center justify-center hover:bg-selected"
                style={() => ({ opacity: selected() ? 1 : 0, groupHover: { opacity: 1 } })}
              >
                <Icon name="x" size={13} color={colors.muted} />
              </view>
            )}
          </view>
        );
      })}
      <IconButton icon="plus" size={16} label="New tab" onClick={() => {}} />
    </view>
  );
}
