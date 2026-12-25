import type { Metadata } from "next";
import { siteMetadata } from "@/config/site-metadata";
import SiteLayout from "./(toy-drop)/(site)/layout";
import NotFound, {
  metadata as notFoundMetadata,
} from "./(toy-drop)/(site)/not-found";
import ToyDropLayout from "./(toy-drop)/layout";

export const metadata: Metadata = { ...siteMetadata, ...notFoundMetadata };

/** Unmatched addresses. With two root layouts, Next.js needs a full page here. */
export default function GlobalNotFound() {
  return (
    <ToyDropLayout>
      <SiteLayout>
        <NotFound />
      </SiteLayout>
    </ToyDropLayout>
  );
}
