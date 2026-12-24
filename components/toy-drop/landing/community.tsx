import { Section } from "../page";
import { TextLink } from "../text-link";

const ways = [
  {
    href: "https://join.thehorde.dev/",
    link: "Join the Horde",
    text: "One pick every stream comes from the Horde's Discord.",
    title: "Discord",
  },
  {
    href: "/vote",
    link: "Vote for a pick",
    text: "Star your favourite pick and vote for it after the stream.",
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
      <h2
        className="text-[clamp(2.125rem,4.3vw,4rem)] leading-none"
        id="community"
      >
        More ways out of the box
      </h2>
      <ul className="mt-9 grid gap-8 md:grid-cols-3 md:gap-12">
        {ways.map((way) => (
          <li className="flex flex-col items-start gap-3" key={way.title}>
            <h3 className="text-[2rem] leading-tight">{way.title}</h3>
            <p className="max-w-[30ch] font-semibold">{way.text}</p>
            <TextLink href={way.href}>{way.link}</TextLink>
          </li>
        ))}
      </ul>
    </Section>
  );
}
