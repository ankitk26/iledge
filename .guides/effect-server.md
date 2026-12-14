# Effect server module — patterns in this repo

How `src/server-fns/*` is structured on Effect v4 (4.2.1). Services/Layers over
module-level globals (ALS-style singletons) — business logic depends on
**services**, `main.ts`-equivalent (the handler boundary) assembles **layers**.

## Where things live

| Path | Role |
|---|---|
| `src/lib/effect.ts` | Shared tagged errors (`DbError`, `AuthError`, `InvalidUserError`, `UnauthorizedError`, `ImapError`, `MailParseError`) + `fromPromise`/`trySync` combinators |
| `src/server/effect/db.ts` | `Db` service — wraps the drizzle client; `query(run)` maps rejections into `DbError` |
| `src/server/effect/auth.ts` | `Auth` service — session user or `InvalidUserError` |
| `src/server/effect/mail.ts` | `MailClient` service — `useSession` acquires an IMAP session with `Effect.acquireRelease` (logout guaranteed) |
| `src/server/effect/layers.ts` | `AppLive` — merged layer every handler provides |
| `src/server-fns/current-user.ts` | `requireUser` — delegate to the `Auth` service |

## Patterns

### Service definition (Effect v4!)

```ts
// v4 — Context.Service<Self, Shape>()(id). Type args FIRST, id last.
export class Db extends Context.Service<Db, DbService>()("app/Db") {}

// v3 — DO NOT use (Context.Tag / Effect.Service / GenericTag):
// export class Db extends Context.Tag("app/Db")<Db, DbService>() {}
```

Services are classes: the class value *is* the tag. `yield* Db` inside
`Effect.gen` reads the implementation; `R` tracks the requirement.

### Layers

```ts
export const DbLive = Layer.succeed(Db, { query: (run) => ... });
export const AppLive = Layer.mergeAll(DbLive, AuthLive, MailClientLive);
```

Business logic never imports `db` directly — it requires the `Db` tag. The
concrete drizzle instance exists only inside `DbLive`. Swapping implementations
(a test double, the future `@effect/sql-pg` driver) touches one file.

### Handler boundary

```ts
export const getX = createServerFn({ method: "GET" }).handler(() =>
	Effect.runPromise(
		Effect.gen(function* () {
			const user = yield* requireUser;   // R: Auth
			const db = yield* Db;              // R: Db
			return yield* db.query((client) => client.select()...);
		}).pipe(Effect.provide(AppLive)),      // ← provide here, once
	),
);
```

Server errors now **reject** the request (HTTP 500 → client `onError`) instead
of being swallowed. Log at the boundary with `Effect.tapError(Effect.logError)`.

### Resources

Anything needing cleanup goes through `Effect.acquireRelease` + `Effect.scoped`
(see `MailClientLive.useSession`). Never hand-roll try/finally for I/O handles.

### Error taxonomy

Tagged errors via `Data.TaggedError` in `src/lib/effect.ts`. Handlers may
`Effect.fail(new UnauthorizedError())` for domain guards. Boundary maps
unknowns into `DbError`/`ImapError` — never let raw exceptions cross.

## Gotchas learned here

- **`for await` needs an async block.** Effect.gen generators are not async
  functions — any IMAP/iterator loop goes inside
  `Effect.tryPromise({ try: async () => {...} })` (see load-expenses).
- **`Effect.all` takes Effects, not Promises** — either lift each job or use
  plain `Promise.all` inside a `tryPromise` block.
- **Resource effects require `Scope`** — `acquireRelease` results must be
  wrapped with `Effect.scoped(...)` before running at a boundary.
- **Drizzle CTEs** (`db.$with(...)`) must be built from the same client
  instance as the final query — build both inside one `db.query((client) => ...)`.
- **upi/imap env vars** are read from `process.env` directly; IDS now includes
  masked self-VPAs (`XX0157`, `XXit51`, `XX51-1`) for self-payment detection.

## Incremental mail sync (UID cursor)

`mail_sync_state` (per user): `uidvalidity` + `last_uid` — an IMAP sync cursor.

- **Cursor valid** → `search({ uid: "last_uid+1:*", from })` returns only
  genuinely new mails. Empty result = "Data up-to date" with **no** body
  fetches, no parse, no writes.
- **No cursor / UIDVALIDITY changed** → date-based fallback (since the latest
  stored transaction), then the cursor is recorded.
- Cursor = max UID of the *filtered* (CHECK_MAIL) candidates — never the
  max mailbox UID, or a personal mail with a higher UID would cause skips.
- Cursor advances even when the parsed window yields nothing (FAILED mails
  are accounted for), so we never re-download them.
- Ref-check (`upi_ref_no` set membership) stays as the idempotency net for
  fallback windows.

Connection reuse lives in `MailClientLive`: the IMAP connection is cached
module-level, health-checked (`usable && authenticated && mailbox`),
serialized with a `Semaphore.makeUnsafe(1)`, and evicted + retried once with
a fresh connection on `ImapError`. Measured: repeated "up-to-date" syncs
5.7s (first, cold) → ~1.6s (warm cursor + reused connection).

## Pending upgrade path

`drizzle-orm/effect-postgres` (Services/Layers native driver) exists only in
drizzle **v1 RC** (`drizzle-orm@rc` + `@effect/sql-pg`). When drizzle v1 goes
stable: install `@effect/sql-pg`, replace `DbLive`'s implementation with
`PgDrizzle.makeWithDefaults()`, keep the `Db` tag and every call site.
Source: https://orm.drizzle.team/docs/connect-effect-postgres

## Learning sources referenced by the team

- effect.website — Context/Layer docs
- github.com/Effect-TS/effect `migration/services.md` (v3→v4 service syntax)
- typeonce.dev — Effect beginners backend guide
- learn-effect-ts.tonytang.dev — Dependency injection (v4, type-checked)
- github.com/dmmulroy — real backend DI/migration talks (shaledb, rex-sdk)
- github.com/UsefulSoftware — Effect Atom, create-epoch-app starter
