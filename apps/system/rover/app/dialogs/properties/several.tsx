import { bytes, Dialog, t } from "@lantharos/kontur";
import type { Entry } from "../../commands.ts";
import { Contents, Cover, overview } from "../../details/overview.tsx";
import type { Browser } from "../../model.ts";
import { Hero } from "./hero.tsx";
import { measurable, measured } from "./measured.ts";

export function Several({ app, entries }: { app: Browser; entries: Entry[] }) {
  const { photos, summary, size, types } = overview(entries);
  const inside = measurable(entries) ? measured(entries) : undefined;
  const samples = entries.filter((entry) => !entry.directory).slice(0, 3);
  return (
    <Dialog size="medium" title={t("rover-properties-items", { count: entries.length })} onClose={app.close}>
      <Hero
        art={<Cover photos={photos} icon="files" samples={samples} />}
        figure={inside ? () => bytes(inside.totals()?.bytes ?? 0) : (size ?? summary)}
        busy={inside && (() => !inside.done())}
        details={[(inside || size) && summary]}
      />
      <view class="flex-col rounded-group bg-raised p-4">
        <Contents types={types} />
      </view>
    </Dialog>
  );
}
