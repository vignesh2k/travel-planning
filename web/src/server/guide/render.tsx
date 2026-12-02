import "server-only";

import { renderToBuffer } from "@react-pdf/renderer";

import type { GuidePlan, GuideStyle } from "@/lib/guide-options";

import { GuideDocument } from "./document";
import { guideFonts } from "./fonts";

/** Lay out the plan as an A4 PDF. Fonts load once per process and fall back to built-ins. */
export async function renderGuidePdf(plan: GuidePlan, style: GuideStyle): Promise<Buffer> {
  const fonts = await guideFonts();
  return renderToBuffer(<GuideDocument plan={plan} style={style} fonts={fonts} />);
}
