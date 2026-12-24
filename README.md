# OrcDev Project Review

A site where open source projects get reviewed live on stream by [OrcDev](https://orcdev.com). Viewers drop projects into the queue, watch **The Orc Machine** pull them out live, browse past episodes, and vote on their favorite reviewed project.

- Live site: [review.orcdev.com](https://review.orcdev.com)
- Livestreams: [OrcDev on YouTube](https://youtube.com/@orcdev)
- Community: [Join the Horde on Discord](https://join.thehorde.dev/) to talk about projects between streams

## Submitting a project

Head to [Submit a project](https://review.orcdev.com/submit-project) (`/submit-project`). No sign-in is needed.

Fill in:

- **Project name** — 3 to 50 characters.
- **GitHub repository URL** — a public repository on `github.com` (for example `github.com/owner/repo`).
- **Project description** — optional, up to 1,000 characters, to give context during the review.
- **X handle** — optional, up to 15 characters, so we can tag you if your project is picked.

Each project (by repository URL or name) can enter the queue once per stream. Once submitted, it stays in the queue until the next livestream.

## What happens on stream and how picking works

During a livestream, OrcDev opens **The Orc Machine** (`/orc-machine`) and draws projects live from the queue:

- **Main picks (equal odds):** every submitted project in the queue has the same random chance of being drawn. Starring repos, following, subscribing, or joining Discord does not change your odds.
- **Horde pick (coming soon):** one extra pick per stream drawn only from projects entered by people who joined in live with a secret word announced on stream (requiring GitHub sign-in with the same account checks as voting). The tables and server logic are in place; the viewer interface is coming in a follow-up update.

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
- A Postgres development database reachable by `@neondatabase/serverless` (use a local or throwaway database, never production)
- A GitHub OAuth app if you want to test sign-in or voting

### Environment variables

Create a local `.env` file with the following setting names (provide your own local development values):

- `DATABASE_URL` — Postgres connection string (required by the app and Drizzle)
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

Push the schema from `db/schema.ts` to a fresh development database (with `DATABASE_URL` set in your shell), then start the dev server:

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
