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

const dark = feed<boolean>("porcelain.dark");
const scale = feed<number>("porcelain.scale");
const contrast = feed<boolean>("porcelain.contrast");
const square = feed<boolean>("porcelain.square");

createEffect(() => setScheme(dark() ? "dark" : "light"));
createEffect(() => setHighContrast(contrast()!));
createEffect(() => setTextScale(scale()!));
createEffect(() => setSquareCorners(square()!));
keyboardFocus(colors.accent);
