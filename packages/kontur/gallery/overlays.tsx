import { createSignal } from "@lantharos/adler";
import {
  Button,
  ColorDialog,
  ConfirmDialog,
  ContextMenu,
  Dialog,
  Group,
  LinkRow,
  MenuButton,
  openDialog,
  PromptDialog,
  Row,
  Section,
  showMessage,
  Sections,
  SwitchRow,
  type MenuItem,
} from "../index.ts";
import { announce } from "./state.ts";

const menu = (): MenuItem[][] => [
  [
    { label: "Open", icon: "folder-open", hint: "Enter" },
    {
      label: "Open with",
      icon: "app-window",
      submenu: () => [[{ label: "Magpie", checked: true }, { label: "Wren" }, { label: "Rover" }]],
    },
  ],
  [
    { label: "Copy", icon: "edit-copy", hint: "Ctrl+C" },
    { label: "Paste", icon: "edit-paste", hint: "Ctrl+V", disabled: true },
  ],
  [{ label: "Move to Trash", icon: "user-trash", hint: "Delete", destructive: true }],
];

function Network({ close }: { close: () => void }) {
  const [auto, setAuto] = createSignal(true);
  return (
    <Dialog
      title="Home network"
      size="medium"
      onClose={close}
      actions={<Button label="Done" primary onClick={close} />}
    >
      <Group>
        <SwitchRow label="Connect automatically" checked={auto} onChange={setAuto} />
        <Row label="Saved password">
          <Button
            label="Forget"
            destructive
            onClick={() =>
              openDialog((close) => (
                <ConfirmDialog title="Forget this network?" action="Forget" onConfirm={close} onClose={close} />
              ))
            }
          />
        </Row>
      </Group>
    </Dialog>
  );
}

export function Overlays() {
  const [folder, rename] = createSignal("Holiday photos");
  const [color, setColor] = createSignal("#3584e4");
  const [at, open] = createSignal<[number, number] | null>(null);
  return (
    <Sections>
      <Section title="Dialogs">
        <Group>
          <LinkRow
            label="Ask for text"
            value={folder}
            onClick={() =>
              openDialog((close) => (
                <PromptDialog
                  title="Rename folder"
                  value={folder()}
                  action="Rename"
                  onSubmit={rename}
                  onClose={close}
                />
              ))
            }
          />
          <LinkRow
            label="Confirm something destructive"
            onClick={() =>
              openDialog((close) => (
                <ConfirmDialog
                  title="Delete 3 items?"
                  detail="You can’t get them back"
                  action="Delete"
                  onConfirm={close}
                  onClose={close}
                />
              ))
            }
          />
          <LinkRow
            label="Pick a color"
            value={color}
            onClick={() =>
              openDialog((close) => <ColorDialog title="Color" color={color()} onChoose={setColor} onClose={close} />)
            }
          />
          <LinkRow
            label="Say what went wrong"
            onClick={() => showMessage("Couldn’t connect", "The printer didn’t answer. Check that it’s on.")}
          />
          <LinkRow
            label="Open one dialog over another"
            onClick={() => openDialog((close) => <Network close={close} />)}
          />
        </Group>
      </Section>
      <Section title="Menus">
        <Group>
          <Row label="More actions">
            <MenuButton icon="view-more" label="More" groups={menu} />
          </Row>
        </Group>
        <view
          class="h-24 items-center justify-center rounded-group bg-raised text-body text-muted"
          onMenu={(x, y) => open([x, y])}
        >
          Right-click here
          {() => {
            const point = at();
            return point && <ContextMenu x={point[0]} y={point[1]} groups={menu()} onClose={() => open(null)} />;
          }}
        </view>
      </Section>
      <Section title="Messages">
        <Group>
          <LinkRow
            label="Offer to undo"
            onClick={() =>
              announce({ title: "Moved to Trash", icon: "user-trash", actions: [{ label: "Undo", run: () => {} }] })
            }
          />
        </Group>
      </Section>
    </Sections>
  );
}
