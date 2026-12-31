import { after, createSignal, type Child } from "@lantharos/adler";
import {
  Button,
  Group,
  Icon,
  IconButton,
  Meter,
  Ring,
  Row,
  Section,
  Sections,
  Segmented,
  Select,
  Slider,
  Spinner,
  Stepper,
  Switch,
} from "../index.ts";

const strip = (children: Child) => <view class="flex-wrap items-center gap-2 px-4">{children}</view>;

export function Controls() {
  const [on, turn] = createSignal(true);
  const [volume, setVolume] = createSignal(0.62);
  const [size, setSize] = createSignal(12);
  const [sort, setSort] = createSignal("name");
  const [view, setView] = createSignal("list");
  const [pinned, pin] = createSignal(true);
  const [busy, work] = createSignal(false);
  const [progress, advance] = createSignal<number | null>(null);
  function download() {
    const next = (progress() ?? 0) + 0.1;
    advance(next > 1 ? null : next);
    if (next <= 1) after(250, download);
  }
  return (
    <Sections>
      <Section title="Buttons">
        {strip(
          <>
            <Button label="Save" primary onClick={() => {}} />
            <Button label="Cancel" onClick={() => {}} />
            <Button label="Add folder" icon="folder-new" onClick={() => {}} />
            <Button label="Remove" destructive onClick={() => {}} />
            <Button label="Delete" primary destructive onClick={() => {}} />
            <Button label="Unavailable" disabled onClick={() => {}} />
          </>,
        )}
        {strip(
          <>
            <Button
              label="Connect"
              primary
              busy={busy}
              onClick={() => {
                work(true);
                after(2500, () => work(false));
              }}
            />
            <Button label="Download" icon="download" progress={progress} onClick={download} />
            <IconButton icon="starred" label="Pin" selected={pinned} onClick={() => pin(!pinned())} />
            <IconButton icon="edit-copy" label="Copy" onClick={() => {}} />
            <IconButton icon="user-trash" label="Move to Trash" disabled onClick={() => {}} />
          </>,
        )}
      </Section>
      <Section title="Choices">
        <Group>
          <Row label="Switch">
            <Switch label="Switch" checked={on} onChange={turn} />
          </Row>
          <Row label="Dropdown">
            <Select
              label="Sort by"
              current={sort}
              options={[
                ["name", "Name"],
                ["date", "Date modified"],
                ["size", "Size"],
              ]}
              choose={setSort}
            />
          </Row>
          <Row label="Segments">
            <Segmented
              label="View"
              current={view}
              options={[
                ["list", "List"],
                ["grid", "Grid"],
              ]}
              choose={setView}
            />
          </Row>
          <Row label="Stepper">
            <Stepper label="Text size" current={size} min={8} max={24} apply={setSize} />
          </Row>
          <Row label="Slider">
            <view class="w-60">
              <Slider label="Volume" current={volume} apply={setVolume} />
            </view>
          </Row>
        </Group>
      </Section>
      <Section title="Progress">
        <Group>
          <Row label="Meter">
            <view class="w-60">
              <Meter label="Storage" fraction={() => 0.46} />
            </view>
          </Row>
          <Row label="Almost full">
            <view class="w-60">
              <Meter label="Storage" fraction={() => 0.94} low={() => true} />
            </view>
          </Row>
          <Row label="Ring">
            <Ring label="Updating" size={44} fraction={() => progress() ?? 0.35}>
              <Icon name="package" size={18} />
            </Ring>
          </Row>
          <Row label="Spinner">
            <Spinner />
          </Row>
        </Group>
      </Section>
    </Sections>
  );
}
