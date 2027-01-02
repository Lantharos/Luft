import { createMemo, motion } from "@lantharos/adler";
import { colors, t, Tiles } from "@lantharos/kontur";
import type { LockPlace } from "../../commands";
import { change } from "../../shared/settings";
import { parts, type Part } from "./options";
import { placeKey, placement } from "./preview";

const label = (id: Part | LockPlace) => t(`settings-lock-${id}`);
const rows: (LockPlace | null)[][] = [
  ["top-start", "top-center", "top-end"],
  ["middle-start", "middle-center", null],
  ["bottom-start", "bottom-center", null],
];

function Spot({
  part,
  place,
  current,
  move,
}: {
  part: Part;
  place: LockPlace;
  current: () => LockPlace;
  move: () => void;
}) {
  const active = () => current() === place;
  return (
    <view
      class="grow w-0 h-[26px] rounded-small justify-center items-center"
      style={() => ({
        background: active() ? colors.accent : colors.control,
        hover: active() ? undefined : { background: colors.controlHover },
        settle: "snappy",
      })}
      accessibility={() => ({ role: "radio", label: label(place), checked: active() })}
      onClick={move}
    >
      {() =>
        active() && (
          <view
            class="size-1.5 rounded-full"
            style={{
              background: colors.accentText,
              layoutId: motion() === "full" ? "lock-position-" + part : undefined,
            }}
          />
        )
      }
    </view>
  );
}

/** Where each part goes. A part that’s already there trades places. */
export function Layout({ showSignIn }: { showSignIn: (show: boolean) => void }) {
  const move = (part: Part, place: LockPlace) => {
    showSignIn(part === "sign-in");
    const displaced = parts.find((other) => placement(other) === place);
    if (displaced === part) return;
    change({ [placeKey(part)]: place, ...(displaced ? { [placeKey(displaced)]: placement(part) } : {}) });
  };
  return (
    <Tiles columns={3} narrowest={150}>
      {parts.map((part) => {
        const current = createMemo(() => placement(part));
        return (
          <view
            class="grow flex-col gap-3 rounded-group bg-raised px-4 pt-4 pb-3 items-center"
            focusGroup
            accessibility={{ role: "group", label: label(part) }}
          >
            <view class="flex-col gap-1 w-full" style={{ maxWidth: 150 }}>
              {rows.map((places) => (
                <view class="gap-1">
                  {places.map((place) =>
                    place ? (
                      <Spot part={part} place={place} current={current} move={() => move(part, place)} />
                    ) : (
                      <view class="grow w-0" />
                    ),
                  )}
                </view>
              ))}
            </view>
            <view class="text-body font-medium">{label(part)}</view>
          </view>
        );
      })}
    </Tiles>
  );
}
