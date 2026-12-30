import { feed } from "@lantharos/adler";
import type { SignInWay } from "../../shared/types";

const ways = feed<SignInWay[] | null>("settings.signin.ways");

/** Whether an organization lets people sign in this way. */
export const allowedWay = (way: SignInWay) => ways()?.includes(way) ?? true;
