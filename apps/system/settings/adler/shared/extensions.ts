import { feed } from "@lantharos/adler";
import type { Extension } from "./types";

export const extensions = feed<Extension[] | null>("settings.extensions");
