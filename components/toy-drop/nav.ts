export interface NavLink {
  href: string;
  label: string;
}

export const headerLinks: NavLink[] = [
  { href: "/submit-project", label: "Submit" },
  { href: "/reviewed-projects", label: "Episodes" },
  { href: "/orc-machine", label: "Orc Machine" },
  { href: "/vote", label: "Vote" },
];

/** Every page the old menu had, so nothing becomes unreachable. */
export const footerLinks: NavLink[] = [
  { href: "/submit-project", label: "Submit a project" },
  { href: "/reviewed-projects", label: "Reviewed projects" },
  { href: "/livestreams", label: "Livestreams" },
  { href: "/orc-machine", label: "The Orc Machine" },
  { href: "/vote", label: "Vote" },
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
