import type { Browser } from "../model.ts";
import type { Tabs } from "../navigation/tabs.tsx";
import { Drives } from "./drives.tsx";
import { Recents } from "./recents.tsx";

/** What greets you at home, above your folders. */
export function Home({ app, tabs }: { app: Browser; tabs: Tabs }) {
  return (
    <view class="flex-col gap-5 pt-1 pb-5">
      <Drives app={app} tabs={tabs} />
      <Recents app={app} />
    </view>
  );
}
