# OrcDev Project Review

A site where open source projects get reviewed live on stream by [OrcDev](https://orcdev.com). Viewers drop projects into the queue, watch **The Orc Machine** pull them out live, browse past episodes, and vote on their favorite reviewed project.

- Live site: [review.orcdev.com](https://review.orcdev.com)
- Livestreams: [OrcDev on YouTube](https://youtube.com/@orcdev)
- Community: [Join the Horde on Discord](https://join.thehorde.dev/) to talk about projects between streams

## Stream Guests

## Submitting a project

Head to [Submit a project](https://review.orcdev.com/submit-project) (`/submit-project`). No sign-in is needed.

Fill in:

- **Project name** — 3 to 50 characters.
- **GitHub repository URL** — a public repository on `github.com` (for example `github.com/owner/repo`).
- **Project description** — optional, up to 1,000 characters, to give context during the review.
- **X handle** — optional, up to 15 characters, so we can tag you if your project is picked.

Each project (by repository URL or name) can enter the queue once per stream. After the stream the queue is emptied. Not picked? Submit it again for the next one.

## What happens on stream and how picking works

During a livestream, OrcDev opens **The Orc Machine** (`/orc-machine`) and draws projects live from the queue. Every project in the queue has the same random chance of being drawn. Starring repos, following, subscribing, or joining Discord does not change your odds.

If a pick is pulled by mistake, it can be put back in the queue or discarded before archiving. On the public site, newly picked projects appear after a short delay so viewers watching the stream are not spoiled early.

After the stream, reviewed projects are archived as an episode on [Episodes](https://review.orcdev.com/episodes) (`/episodes`), alongside past livestream recordings. The older `/reviewed-projects` and `/livestreams` links redirect there.

## Voting

After an episode, a voting round opens on [Vote](https://review.orcdev.com/vote) (`/vote`) so viewers can pick their favorite reviewed project from that stream.

To vote:

1. Sign in with GitHub on `/login`.
2. Your GitHub account must be at least **90 days old** and have at least **3 public repositories**.
3. Cast **one vote per round** while voting is open.

No GitHub star is required to vote. Vote counts stay hidden until the winner is announced.

## Running locally

The app is built with Next.js, React, TypeScript, Tailwind CSS, Drizzle ORM on Neon Postgres, Better Auth (GitHub), Three.js, and Biome.

### Prerequisites

- Node.js and `pnpm`
- A free Neon project or a Neon development branch that holds no live data
- A GitHub OAuth app if you want to test sign-in or voting

### Environment variables

Create a local `.env` file with the following setting names (provide your own local development values):

- `DATABASE_URL` — Neon Postgres connection string (required by the app and Drizzle)
- `BETTER_AUTH_SECRET` — secret used by Better Auth to sign sessions
- `BETTER_AUTH_URL` — base URL of your local server for Better Auth
- `NEXT_PUBLIC_APP_URL` — public base URL used by the browser auth client
- `GITHUB_CLIENT_ID` — GitHub OAuth app client ID
- `GITHUB_CLIENT_SECRET` — GitHub OAuth app client secret
- `ADMIN_EMAIL` — email address granted access to `/admin` and `/orc-machine` (optional; nobody is admin when unset)

### Setup and commands

Install dependencies with the lockfile:

```sh
pnpm install --frozen-lockfile
```

Only for an empty development database. Never run `drizzle-kit push` or `migrate` against the live database: the older migration files do not match the schema. Live changes are run by hand, from the reviewed SQL file.

```sh
pnpm exec drizzle-kit push
pnpm dev
```

Useful scripts from `package.json`:

- `pnpm dev` — start the local development server
- `pnpm exec tsc --noEmit` — run TypeScript typechecking
- `pnpm check` — run Biome lint and format checks
- `pnpm fix` — format files with Biome
- `pnpm build` — create a production build
- `pnpm start` — serve the production build locally
