import "server-only";

import { headers } from "next/headers";

import { looksLikePhone } from "./device";

export async function initialDesktop(): Promise<boolean> {
  return !looksLikePhone((await headers()).get("user-agent"));
}
