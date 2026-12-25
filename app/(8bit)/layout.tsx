import type { ReactNode } from "react";
import { EightBitDocument } from "@/components/eight-bit-document";

export { siteMetadata as metadata } from "@/config/site-metadata";

export default function EightBitLayout({ children }: { children: ReactNode }) {
  return <EightBitDocument>{children}</EightBitDocument>;
}
