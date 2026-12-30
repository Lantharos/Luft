import {
  createEffect,
  feed,
  keyboardFocus,
  setHighContrast,
  setScheme,
  setSquareCorners,
  setTextScale,
} from "@lantharos/adler";
import { colors } from "./colors.ts";

const dark = feed<boolean>("kontur.dark");
const scale = feed<number>("kontur.scale");
const contrast = feed<boolean>("kontur.contrast");
const square = feed<boolean>("kontur.square");

createEffect(() => setScheme(dark() ? "dark" : "light"));
createEffect(() => setHighContrast(contrast()!));
createEffect(() => setTextScale(scale()!));
createEffect(() => setSquareCorners(square()!));
keyboardFocus(colors.accent);
