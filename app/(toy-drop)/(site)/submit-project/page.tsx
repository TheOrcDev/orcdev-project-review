import { Page } from "@/components/toy-drop/page";
import { pageMetadata } from "@/config/site-metadata";
import { StreamInvite } from "./stream-invite";
import { SubmitProject } from "./submit-project";

export const metadata = pageMetadata({
  description:
    "Submit your open source project for a live review by OrcDev. It takes a minute, and you do not need to sign in.",
  picture: {
    alt: "A box of toy orcs with an empty spot marked: yours goes here",
    name: "submit",
  },
  title: "Submit your project",
});

export default function SubmitProjectPage() {
  return (
    <Page>
      <SubmitProject invite={<StreamInvite />} />
    </Page>
  );
}
