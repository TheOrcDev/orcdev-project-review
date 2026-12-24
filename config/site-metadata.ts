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

/**
 * Title, description and sharing picture of one page. The pictures are
 * 1200 x 630 and live in public/toy-drop/share.
 */
export function pageMetadata({
  description,
  picture,
  title,
}: {
  description: string;
  /** What the picture shows, and its file name without .jpg. */
  picture: { alt: string; name: string };
  title: string;
}): Metadata {
  const images = [
    {
      alt: picture.alt,
      height: 630,
      url: `/toy-drop/share/${picture.name}.jpg`,
      width: 1200,
    },
  ];

  return {
    description,
    openGraph: { ...siteMetadata.openGraph, description, images, title },
    title: `${title} | OrcDev Project Review`,
    twitter: { ...siteMetadata.twitter, description, images, title },
  };
}
