import type { Accessor } from "@lantharos/adler";

export type Flag = boolean | Accessor<boolean>;
export const active = (flag?: Flag) => (typeof flag === "function" ? flag() : !!flag);
