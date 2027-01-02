import { createMemo, createSignal, For, textScale } from "@lantharos/adler";
import { Failure, Scroll, t, Tiles } from "@lantharos/kontur";
import { failure, follow, machines } from "../commands.ts";
import { openNewMachine } from "../dialogs/newMachine.tsx";
import { kinds, KindTile } from "../dialogs/kind.tsx";
import { agentOf } from "../state/machines.ts";
import { MachineTile } from "./tile.tsx";

const GAP = 16;
const NARROWEST = 250;

/** What a machine can be, large, until there is one. */
const Start = () => (
  <view class="grow flex-col justify-center p-8">
    <view class="flex-col" focusGroup>
      <Tiles columns={3} narrowest={180}>
        {kinds.map((kind) => (
          <KindTile kind={kind} height={200} onClick={() => openNewMachine(kind)} />
        ))}
      </Tiles>
    </view>
  </view>
);

/** Every machine by its screen, and then the ones each agent made. */
function Wall() {
  const [room, resize] = createSignal(0);
  const width = createMemo(() => {
    const columns = Math.max(1, Math.floor((room() + GAP) / (NARROWEST * textScale() + GAP)));
    return Math.floor((room() - GAP * (columns - 1)) / columns);
  });
  const key = createMemo(() => JSON.stringify(machines()?.map((machine) => [machine.id, agentOf(machine)]) ?? []));
  const named = createMemo(() =>
    (JSON.parse(key()) as [string, string | null][]).map(([id, agent]) => ({ id, agent })),
  );
  const agents = createMemo(() => [...new Set(named().flatMap(({ agent }) => agent ?? []))]);
  const wall = (agent: string | null) => (
    <view class="flex-wrap" style={{ gap: GAP }} focusGroup>
      <For each={() => named().filter((each) => each.agent === agent)} by={({ id }) => id}>
        {(each) => <MachineTile id={each().id} width={width} />}
      </For>
    </view>
  );
  return (
    <Scroll fill>
      <view class="flex-col grow gap-6 p-5 pb-6">
        <view class="flex-col gap-6" onLayout={resize}>
          {() => named().some(({ agent }) => !agent) && wall(null)}
          <For each={agents} by={(name) => name}>
            {(name) => (
              <view class="flex-col gap-3">
                <view class="text-title font-semibold pl-1" accessibility={{ role: "heading" }}>
                  {name}
                </view>
                {wall(name())}
              </view>
            )}
          </For>
        </view>
      </view>
    </Scroll>
  );
}

export function Home() {
  const empty = createMemo(() => machines()?.length === 0);
  return () => {
    const failed = failure();
    if (failed) return <Failure title={failed.title} reason={failed.reason ?? undefined} onRetry={follow} />;
    return empty() ? <Start /> : <Wall />;
  };
}
