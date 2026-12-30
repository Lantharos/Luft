import { createSignal } from "@lantharos/adler";
import {
  Button,
  ColorDialog,
  ContextMenu,
  Dialog,
  DialogLayer,
  Group,
  LinkRow,
  MenuButton,
  Row,
  Section,
  Sections,
  SwitchRow,
  TextField,
  type MenuItem,
} from "../index.ts";
import { announce, close, show } from "./state.ts";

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

function Rename() {
  const [name, setName] = createSignal("Holiday photos");
  return (
    <Dialog
      title="Rename folder"
      onClose={close}
      actions={
        <>
          <Button label="Cancel" onClick={close} />
          <Button label="Rename" primary disabled={() => !name().trim()} onClick={close} />
        </>
      }
    >
      <TextField autoFocus selectAll label="Name" value={name} onChange={setName} onSubmit={close} />
    </Dialog>
  );
}

function Delete() {
  return (
    <Dialog
      title="Delete 3 items?"
      onClose={close}
      actions={
        <>
          <Button label="Cancel" onClick={close} />
          <Button label="Delete" primary destructive onClick={close} />
        </>
      }
    >
      <view class="text-body text-muted">They’ll be gone for good.</view>
    </Dialog>
  );
}

function Network() {
  const [auto, setAuto] = createSignal(true);
  const [forgetting, forget] = createSignal(false);
  return (
    <>
      <Dialog
        title="Home network"
        size="medium"
        onClose={close}
        actions={<Button label="Done" primary onClick={close} />}
      >
        <Group>
          <SwitchRow label="Connect automatically" checked={auto} onChange={setAuto} />
          <Row label="Saved password">
            <Button label="Forget" destructive onClick={() => forget(true)} />
          </Row>
        </Group>
      </Dialog>
      <DialogLayer
        current={() =>
          forgetting()
            ? () => (
                <Dialog
                  title="Forget this network?"
                  onClose={() => forget(false)}
                  actions={
                    <>
                      <Button label="Cancel" onClick={() => forget(false)} />
                      <Button label="Forget" primary destructive onClick={close} />
                    </>
                  }
                />
              )
            : null
        }
      />
    </>
  );
}

export function Overlays() {
  const [color, setColor] = createSignal("#3584e4");
  const [at, open] = createSignal<[number, number] | null>(null);
  return (
    <Sections>
      <Section title="Dialogs">
        <Group>
          <LinkRow label="Ask for text" onClick={() => show(Rename)} />
          <LinkRow label="Confirm something destructive" onClick={() => show(Delete)} />
          <LinkRow
            label="Pick a color"
            value={color}
            onClick={() => show(() => <ColorDialog title="Color" color={color()} onChoose={setColor} onClose={close} />)}
          />
          <LinkRow label="Open one dialog over another" onClick={() => show(Network)} />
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
