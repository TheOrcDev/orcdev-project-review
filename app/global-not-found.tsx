import type { Metadata } from "next";
import { EightBitDocument } from "@/components/eight-bit-document";
import { siteMetadata } from "@/config/site-metadata";
import NotFound, { metadata as notFoundMetadata } from "./(8bit)/not-found";

export const metadata: Metadata = { ...siteMetadata, ...notFoundMetadata };

/** Unmatched addresses. With two root layouts, Next.js needs a full page here. */
export default function GlobalNotFound() {
  return (
    <EightBitDocument>
      <NotFound />
    </EightBitDocument>
  );
}
