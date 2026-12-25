import { VOTING_ENABLED } from "@/config/voting";
import { Section, sectionHeadingClass, subheadingClass } from "../page";
import { TextLink } from "../text-link";

const ways = [
  {
    href: "https://join.thehorde.dev/",
    link: "Join the Horde",
    text: "Talk code with the Horde and show what you are building.",
    title: "Discord",
  },
  VOTING_ENABLED
    ? {
        href: "/vote",
        link: "Vote for a pick",
        text: "Sign in and vote for your favorite pick after the stream.",
        title: "GitHub",
      }
    : {
        href: "https://github.com/TheOrcDev/orcdev-project-review",
        link: "See the code",
        text: "This site is open source too. Look inside and see how it works.",
        title: "GitHub",
      },
  {
    href: "/submit-project",
    link: "Submit with your handle",
    text: "Add your handle and get tagged when the claw grabs your project.",
    title: "X",
  },
];

export function Community() {
  return (
    <Section aria-labelledby="community" tone="blue">
      <h2 className={sectionHeadingClass} id="community">
        More outside the box
      </h2>
      <ul className="mt-9 grid gap-8 md:grid-cols-3 md:gap-12">
        {ways.map((way) => (
          <li className="flex flex-col items-start gap-3" key={way.title}>
            <h3 className={subheadingClass}>{way.title}</h3>
            <p className="max-w-[30ch] font-semibold">{way.text}</p>
            <TextLink href={way.href}>{way.link}</TextLink>
          </li>
        ))}
      </ul>
    </Section>
  );
}
