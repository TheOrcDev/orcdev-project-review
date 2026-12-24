# Toy Drop pieces

New pages go in `app/(toy-drop)/(site)/` (with header and footer) or straight in `app/(toy-drop)/` (full screen). Tailwind scans only `app/(toy-drop)` and this folder, so classes written anywhere else have no effect.

| Import from `@/components/toy-drop/…` | Use                                                                                                                                    |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `page`                                | `<Page width="wide \| narrow">` is the `<main>`; `<PageHeader title intro>actions</PageHeader>`; `<Section tone>` is a full-width band |
| `button`                              | `<Button size="lg \| md \| sm" variant="primary \| secondary" busy asChild>`; for a link: `<Button asChild><Link …/></Button>`         |
| `text-link`                           | `<TextLink href>`; other sites open in a new tab by themselves                                                                         |
| `card`                                | `<Card tone>` is a plain panel; `<PackCard title label description href orc tone headingLevel>` is a boxed toy                         |
| `field`                               | `<TextField label hint error hideLabel …input props>` and `<TextAreaField …>`; `error` takes a string or a list                        |
| `badge`                               | `<Badge tone>`; `tone="live"` is the red one                                                                                           |
| `notice`                              | `<Notice title tone="info \| success \| error">`                                                                                       |
| `skeleton`, `toaster`                 | `<Skeleton className="h-40" />`; `toast("Saved")` (the frame already has the toaster)                                                  |
| `orc-picture`, `tones`                | `<OrcPicture orc={index} />`; `packTone(index)` for a row of cards                                                                     |
| `nav`                                 | Every menu link, for the header, phone menu and footer                                                                                 |

Tones: `box` (yellow), `blue`, `sky` (light blue), `coral`, `leaf`, `white`, `studio`, `ink`. Each sets background and text together. White text belongs on red or ink only.

Tailwind's own colours are switched off. Use `ink`, `box`, `sky`, `sky-light`, `leaf`, `leaf-light`, `coral`, `red`, `red-dark`, `studio`, `wood` and `white`, with `font-display` for headings.

Links to pages that are still 8-bit are not fetched ahead. When you move a page, remove its address from `old-pages.ts`.
