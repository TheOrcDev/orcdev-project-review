import type { Metadata } from "next";

/** Shared by both root layouts, so titles and sharing pictures stay the same. */
export const siteMetadata: Metadata = {
  authors: [{ name: "OrcDev" }],
  description:
    "Submit your project for live code reviews by OrcDev. Get actionable feedback on code quality, architecture, and UX.",
  openGraph: {
    description:
      "Submit your project for live code reviews by OrcDev. Get actionable feedback on code quality, architecture, and UX.",
    images: [
      {
        alt: "OrcDev",
        height: 512,
        url: "/orcdev.png",
        width: 512,
      },
    ],
    siteName: "OrcDev",
    title: "OrcDev Project Review",
    type: "website",
  },
  title: "OrcDev Project Review",
  twitter: {
    card: "summary_large_image",
    description:
      "Submit your project for live code reviews by OrcDev. Get actionable feedback on code quality, architecture, and UX.",
    images: ["/orcdev.png"],
    title: "OrcDev Project Review",
  },
};
