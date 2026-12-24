import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { OrcMachineAdminTools } from "@/components/orc-machine-admin-tools";
import { Button } from "@/components/ui/8bit/button";
import { isAdmin } from "@/lib/admin";

export const metadata: Metadata = {
  robots: { index: false },
  title: "The old picker",
};

async function AdminTools() {
  if (!(await isAdmin())) {
    redirect("/orc-machine");
  }

  return <OrcMachineAdminTools />;
}

function AdminToolsFallback() {
  return (
    <div className="flex items-center justify-between gap-4">
      <Button disabled type="button" variant="outline">
        Loading admin tools…
      </Button>
    </div>
  );
}

/** The picker from before the claw, kept until a full stream has gone well. */
export default function OldPickerPage() {
  return (
    <main className="retro mx-auto flex max-w-2xl flex-col gap-10 py-12">
      <Suspense fallback={<AdminToolsFallback />}>
        <AdminTools />
      </Suspense>
    </main>
  );
}
