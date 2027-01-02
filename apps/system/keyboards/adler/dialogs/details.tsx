import { createMemo, createSignal, type Accessor } from "@lantharos/adler";
import { Dialog, Labelled, openDialog, Segmented, Select, Switch, t, TextField } from "@lantharos/kontur";
import type { Detail, LayoutEditor } from "../layout/editor.ts";
import { composePlaces } from "../layout/jobs.ts";
import type { MethodEditor } from "../method/editor.ts";
import { complain } from "../state/notice.ts";
import { ask } from "../state/request.ts";
import type { ComposeKey, LayoutEntry } from "../types.ts";

const SHORT_LENGTH = 3;
const PAGE_SIZES = [5, 7, 9].map((size) => [size, String(size)] as const);

interface FieldProps {
  label: string;
  value: Accessor<string>;
  onChange: (text: string) => void;
  close: () => void;
  first?: boolean;
  placeholder?: string;
}

const Field = ({ label, value, onChange, close, first, placeholder = "" }: FieldProps) => (
  <Labelled label={label}>
    <TextField
      autoFocus={first}
      selectAll={first}
      label={label}
      placeholder={placeholder}
      value={value}
      onChange={onChange}
      onSubmit={close}
    />
  </Labelled>
);

interface NamesProps {
  name: Accessor<string>;
  short: Accessor<string>;
  language: Accessor<string>;
  set: (detail: Detail, text: string) => void;
  close: () => void;
}

const Names = ({ name, short, language, set, close }: NamesProps) => (
  <>
    <Field first label={t("keyboards-name")} value={name} onChange={(text) => set("name", text)} close={close} />
    <view class="gap-3">
      <view class="grow w-0 flex-col">
        <Field
          label={t("keyboards-short-name")}
          value={short}
          onChange={(text) => set("short", [...text].slice(0, SHORT_LENGTH).join(""))}
          close={close}
        />
      </view>
      <view class="grow w-0 flex-col">
        <Field
          label={t("keyboards-language")}
          placeholder="sq"
          value={language}
          onChange={(text) => set("language", text.trim())}
          close={close}
        />
      </view>
    </view>
  </>
);

const composeName = (place: ComposeKey) =>
  place === "none"
    ? t("keyboards-settings-none")
    : place === "sclk" || place === "prsc"
      ? t("keyboards-own-" + place)
      : t("keyboards-place-" + place);

export function openLayoutDetails(editor: LayoutEditor) {
  const { layout, setDetail, setOptions } = editor;
  const [base, setBase] = createSignal("");
  const from = layout().base?.replace(/\((.*)\)$/, "+$1");
  if (from)
    ask<LayoutEntry[]>("layouts", "system").then(
      (all) => setBase(all.find(({ id }) => id === from)?.name ?? ""),
      complain,
    );
  openDialog((close) => (
    <Dialog title={t("keyboards-details-title")} onClose={close}>
      <Names
        name={() => layout().name}
        short={() => layout().short}
        language={() => layout().language}
        set={setDetail}
        close={close}
      />
      <view class="items-center gap-3 pl-4">
        <view class="grow text-body font-medium">{t("keyboards-compose-key")}</view>
        <Select<ComposeKey>
          label={t("keyboards-compose-key")}
          current={() => layout().options.compose}
          options={composePlaces.map((place) => [place, composeName(place)] as const)}
          choose={(compose) => setOptions({ ...layout().options, compose })}
        />
      </view>
      {() =>
        base() && (
          <view class="items-center gap-3 px-4">
            <view class="grow text-body text-muted">{t("keyboards-settings-starts-from")}</view>
            <view class="min-w-0 text-body font-medium truncate">{base()}</view>
          </view>
        )
      }
    </Dialog>
  ));
}

export function openMethodDetails(editor: MethodEditor) {
  const { method, setDetail } = editor;
  const hasWords = createMemo(() => method().words.length > 0);
  openDialog((close) => (
    <Dialog title={t("keyboards-details-title")} onClose={close}>
      <Names
        name={() => method().name}
        short={() => method().label}
        language={() => method().language}
        set={(detail, text) => setDetail(detail === "short" ? "label" : detail, text)}
        close={close}
      />
      {() =>
        hasWords() && (
          <>
            <Labelled label={t("keyboards-method-page-size")}>
              <Segmented
                label={t("keyboards-method-page-size")}
                current={() => method().candidates}
                options={PAGE_SIZES}
                choose={(size) => setDetail("candidates", size)}
              />
            </Labelled>
            <view class="items-center gap-3 pl-4">
              <view class="grow text-body font-medium">{t("keyboards-method-learn")}</view>
              <Switch
                label={t("keyboards-method-learn")}
                checked={() => method().learn}
                onChange={(learn) => setDetail("learn", learn)}
              />
            </view>
          </>
        )
      }
    </Dialog>
  ));
}
