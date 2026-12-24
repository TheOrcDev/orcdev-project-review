import { Suspense } from "react";
import { Page } from "@/components/toy-drop/page";
import { Skeleton } from "@/components/toy-drop/skeleton";
import { AdminContent } from "./admin-content";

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
