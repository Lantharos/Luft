import type { MessageValue } from "@lantharos/adler";

export * from "../../../../kontur/src/index.ts";

/** A message by its id, for the apps whose ids aren't generated. */
export declare function t(id: string, values?: Record<string, MessageValue>): string;
