import type { PlainMessageId } from "@lantharos/kontur";

/** How the ids of messages that begin the same go on. */
export type Ending<Prefix extends string> = PlainMessageId extends infer Id
  ? Id extends `${Prefix}${infer Rest}`
    ? Rest
    : never
  : never;
