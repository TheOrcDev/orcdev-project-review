import { VOTING_ENABLED } from "@/config/voting";

export interface NavLink {
  href: string;
  label: string;
}

const voteLinks: NavLink[] = VOTING_ENABLED
  ? [{ href: "/vote", label: "Vote" }]
  : [];

export const headerLinks: NavLink[] = [
  { href: "/submit-project", label: "Submit" },
  { href: "/episodes", label: "Episodes" },
  { href: "/orc-machine", label: "Orc Machine" },
  ...voteLinks,
];

/** Every page the old menu had, so nothing becomes unreachable. */
export const footerLinks: NavLink[] = [
  { href: "/submit-project", label: "Submit your project" },
  { href: "/episodes", label: "Episodes" },
  { href: "/episodes#livestreams", label: "Livestreams" },
  { href: "/orc-machine", label: "The Orc Machine" },
  ...voteLinks,
  { href: "/stats", label: "Stats" },
  { href: "/login", label: "Sign in" },
  { href: "/admin", label: "Admin" },
];

export const outsideLinks: NavLink[] = [
  { href: "https://join.thehorde.dev/", label: "Discord" },
  { href: "https://youtube.com/@orcdev", label: "YouTube" },
  {
    href: "https://github.com/TheOrcDev/orcdev-project-review",
    label: "GitHub",
  },
];
