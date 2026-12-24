import { Bagel_Fat_One, Onest } from "next/font/google";

const bagel = Bagel_Fat_One({
  subsets: ["latin"],
  variable: "--font-bagel",
  weight: "400",
});

const onest = Onest({
  subsets: ["latin"],
  variable: "--font-onest",
});

export const toyDropFonts = `${bagel.variable} ${onest.variable}`;
