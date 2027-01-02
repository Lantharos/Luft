import { batch, createEffect, createMemo, createSignal, onCleanup, untrack, type Accessor } from "@lantharos/adler";
import { notify, notifyError, t } from "@lantharos/kontur";
import {
  fontStatus,
  hideFace,
  installFont,
  removeFont,
  showFace,
  useFont,
  type FontFace,
  type FontFile,
  type FontStatus,
  type Item,
  type Role,
} from "../commands.ts";

type Axes = Record<string, number>;

/** A way a font looks: one of its faces, or a named style of one that varies. */
export interface Look {
  face: FontFace;
  name: string;
  axes: Axes;
}

/** The weight text usually has. */
const REGULAR = 400;

let shown = 0;

/** Brings a look in as a font family of its own, which is there once the family's name is. */
export function createFamily(path: string, look: Accessor<Look>): Accessor<string | undefined> {
  const name = `magpie-font-${++shown}`;
  const [ready, show] = createSignal(false);
  let busy = false;
  let ended = false;
  let asked: Look | null = null;
  async function bring() {
    if (busy) return;
    busy = true;
    while (asked && !ended) {
      const { face, axes } = asked;
      asked = null;
      await showFace(name, path, face.index, Object.entries(axes)).then(() => show(true), notifyError);
    }
    busy = false;
    if (ended) void hideFace(name);
  }
  createEffect(() => {
    asked = look();
    void bring();
  });
  onCleanup(() => {
    ended = true;
    if (!busy) void hideFace(name);
  });
  return () => (ready() ? name : undefined);
}

const axesOf = (face: FontFace): Axes => Object.fromEntries(face.axes.map((axis) => [axis.tag, axis.default]));

/** The looks a font file offers. */
const looksOf = ({ faces }: FontFile): Look[] =>
  faces.flatMap((face) =>
    face.instances.length
      ? face.instances.map(({ name, coordinates }) => ({
          face,
          name,
          axes: { ...axesOf(face), ...Object.fromEntries(coordinates) },
        }))
      : [{ face, name: face.style, axes: axesOf(face) }],
  );

const same = (a: Look, b: Look) =>
  a.face === b.face && Object.entries(a.axes).every(([tag, value]) => b.axes[tag] === value);

/** A font file that is open, and the look of it that's shown. */
export function createFont({ path }: Item, file: FontFile) {
  const looks = looksOf(file);
  const boldness = ({ face, axes }: Look) => Math.abs((axes.wght ?? face.weight) - REGULAR) + (face.italic ? 1 : 0);
  const plain = looks.reduce((best, each) => (boldness(each) < boldness(best) ? each : best));
  const [look, choose] = createSignal<Look>(plain);
  const [status, setStatus] = createSignal<FontStatus | null>(null);
  const [busy, work] = createSignal(false);
  void fontStatus(path).then(setStatus, notifyError);

  async function change(action: Promise<FontStatus>, done: (family: string) => string) {
    work(true);
    try {
      const status = await action;
      batch(() => {
        setStatus(status);
        notify(done(untrack(look).face.family));
      });
    } catch (reason) {
      notifyError(reason);
    } finally {
      work(false);
    }
  }
  return {
    path,
    file,
    looks,
    look,
    choose,
    face: () => look().face,
    family: createFamily(path, look),
    /** Which of the looks is shown, or -1 once its axes were moved away from them. */
    chosen: createMemo(() => looks.findIndex((each) => same(each, look()))),
    vary: (tag: string, value: number) => choose({ ...look(), axes: { ...look().axes, [tag]: value } }),
    status,
    busy,
    install: () => change(installFont(path), (family) => t("magpie-font-done-installed", { family })),
    remove: () => change(removeFont(path), (family) => t("magpie-font-done-removed", { family })),
    use: (role: Role) =>
      change(useFont(path, role), (family) =>
        t(role === "interface" ? "magpie-font-done-system" : "magpie-font-done-monospace", { family }),
      ),
  };
}

export type OpenFont = ReturnType<typeof createFont>;
