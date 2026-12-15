import { Data, Effect } from "effect";

/** A database (drizzle) or other server-side I/O failure. */
export class DbError extends Data.TaggedError("DbError")<{
	readonly cause: unknown;
}> {}

/** A failure while resolving the authenticated user. */
export class AuthError extends Data.TaggedError("AuthError")<{
	readonly cause: unknown;
}> {}

/** The request has no authenticated user. */
export class InvalidUserError extends Data.TaggedError(
	"InvalidUserError",
)<{}> {}

/** The request tried to touch a resource it doesn't own. */
export class UnauthorizedError extends Data.TaggedError(
	"UnauthorizedError",
)<{}> {}

/** IMAP connection/session failure. */
export class ImapError extends Data.TaggedError("ImapError")<{
	readonly cause: unknown;
}> {}

/** A mail body couldn't be parsed. */
export class MailParseError extends Data.TaggedError("MailParseError")<{
	readonly cause: unknown;
}> {}

/** Lift any promise (drizzle query, IMAP call, ...) into an Effect. */
export const fromPromise = <A>(
	promise: Promise<A>,
): Effect.Effect<A, DbError> =>
	Effect.tryPromise({
		try: () => promise,
		catch: (cause) => new DbError({ cause }),
	});

/** Run a synchronous block, mapping a throw into a DbError. */
export const trySync = <A>(block: () => A): Effect.Effect<A, DbError> =>
	Effect.try({
		try: block,
		catch: (cause) => new DbError({ cause }),
	});

/**
 * Run a server-fn program so failures never carry internals to the
 * browser. TanStack Start serializes a rejected Error — including its own
 * enumerable properties, such as DbError's raw drizzle/pg cause with SQL
 * text and schema details — so the client must receive a bare Error with
 * a fixed public message; the tagged error is logged server-side first.
 */
export const runServerFn = <A>(
	name: string,
	program: Effect.Effect<A, unknown>,
): Promise<A> =>
	Effect.runPromise(
		program.pipe(
			Effect.tapError((error) => Effect.logError(`${name} failed`, error)),
			Effect.catch(() =>
				Effect.fail(new Error("Something went wrong. Try again later")),
			),
		),
	);
