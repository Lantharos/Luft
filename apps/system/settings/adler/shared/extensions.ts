import { feed } from "@lantharos/adler/shell";
import type { Extension } from "../../../schelf/adler/extensions/types";

export const extensions = feed<Extension[] | null>("settings.extensions");
