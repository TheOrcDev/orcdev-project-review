import type { Metadata } from "next";
import { Suspense } from "react";
import { Page } from "@/components/toy-drop/page";
import { Skeleton } from "@/components/toy-drop/skeleton";
import { pageMetadata } from "@/config/site-metadata";
import { AdminContent } from "./admin-content";

export const metadata: Metadata = {
  ...pageMetadata({
    description: "Stream controls for OrcDev Project Review. Only for admins.",
    picture: { alt: "A red claw above an empty box", name: "admin" },
    title: "Admin",
  }),
  robots: { follow: false, index: false },
};

export default function AdminPage() {
  return (
    <Suspense
      fallback={
        <Page>
          <Skeleton className="h-20 max-w-xl" />
        </Page>
      }
    >
      <AdminContent />
    </Suspense>
  );
}
