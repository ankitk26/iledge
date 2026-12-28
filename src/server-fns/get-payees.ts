import { createServerFn } from "@tanstack/react-start";
import { eq } from "drizzle-orm";
import { Effect } from "effect";
import { category, payee } from "@/db/schema";
import { Db } from "@/server/effect/db";
import { AppLive } from "@/server/effect/layers";
import { requireUser } from "./current-user";

export const getPayees = createServerFn({ method: "GET" }).handler(() =>
	Effect.runPromise(
		Effect.gen(function* () {
			const user = yield* requireUser;
			const db = yield* Db;

			return yield* db.query((client) =>
				client
					.select({
						payeeId: payee.id,
						payeeName: payee.name,
						payeeUpiId: payee.payee_upi_id,
						categoryId: category.id,
						categoryDescription: category.description,
						categoryIcon: category.icon_name,
					})
					.from(payee)
					.innerJoin(category, eq(payee.category_id, category.id))
					.where(eq(payee.user_id, user.id))
					.orderBy(payee.name, payee.payee_upi_id),
			);
		}).pipe(Effect.provide(AppLive)),
	),
);

/** One row of the payee × category list, as returned to the client. */
export type PayeeRow = Awaited<ReturnType<typeof getPayees>>[number];
