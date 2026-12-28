# iledge

Personal expense tracker that builds a ledger from your bank's UPI transaction emails. It reads your inbox over IMAP, parses each transaction, and tracks expenses per payee with categories, monthly totals, and insights.

## Stack

- [TanStack Start](https://tanstack.com/start) (React 19, SSR, server functions)
- [Drizzle ORM](https://orm.drizzle.team) + PostgreSQL
- [better-auth](https://www.better-auth.com) (GitHub OAuth)
- [Effect](https://effect.website) for the server-side services (IMAP mail sync, DB, auth)
- Tailwind CSS 4, shadcn-style UI, Recharts

## How it works

1. Signs in via GitHub OAuth.
2. Syncs transaction emails from your mailbox over IMAP (`imapflow` + `mailparser`).
3. Parses sender UPI IDs and amounts into `payee` and `expense` rows.
4. You categorize payees; the dashboard shows summaries, monthly totals, and insights.

## Setup

```sh
pnpm install
```

Create a `.env` with:

```sh
DATABASE_URL=            # PostgreSQL connection string
BETTER_AUTH_SECRET=
BETTER_AUTH_URL=         # e.g. http://localhost:3000
GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=
EMAIL_USER=              # inbox that receives transaction emails
EMAIL_USER_PASSWORD=     # app password
SMTP_SERVER=             # IMAP host, e.g. imap.gmail.com
SMTP_PORT=               # default 993
```

Run migrations and start the dev server:

```sh
pnpm drizzle-kit migrate
pnpm dev
```

## Scripts

| Command      | Description          |
| ------------ | -------------------- |
| `pnpm dev`   | Start dev server     |
| `pnpm build` | Production build     |
| `pnpm start` | Run the built server |
| `pnpm lint`  | Lint with oxlint     |
| `pnpm fmt`   | Format with oxfmt    |
