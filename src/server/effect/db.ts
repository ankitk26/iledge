import { Context, Effect, Layer } from "effect";
import { db } from "@/db";
import { DbError } from "@/lib/effect";

/**
 * The database service. Wraps the drizzle client so every query flows
 * through Effect's error channel and can be swapped/tested via Layers.
 *
 * NOTE: built on stable drizzle-orm 0.45 (no `effect-postgres` entry).
 * When drizzle v1 goes stable, replace DbLive's implementation with the
 * `@effect/sql-pg` + `PgDrizzle.makeWithDefaults()` driver from
 * https://orm.drizzle.team/docs/connect-effect-postgres — the Tag stays.
 */
export interface DbService {
	/** Run a drizzle query, mapping rejections into DbError. */
	query<A>(run: (client: typeof db) => Promise<A>): Effect.Effect<A, DbError>;
}

export class Db extends Context.Service<Db, DbService>()("app/Db") {}

export const DbLive = Layer.succeed(Db, {
	query: (run) =>
		Effect.tryPromise({
			try: () => run(db),
			catch: (cause) => new DbError({ cause }),
		}),
});
