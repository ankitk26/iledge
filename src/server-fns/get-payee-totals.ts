import { createServerFn } from "@tanstack/react-start";
import { and, eq, sql } from "drizzle-orm";
import { Effect } from "effect";
import { z } from "zod";
import { expense, payee } from "@/db/schema";
import { transactionDateTz } from "@/lib/get-time-zone-dates";
import { Db } from "@/server/effect/db";
import { AppLive } from "@/server/effect/layers";
import { requireUser } from "./current-user";

export const getPayeeTotals = createServerFn({ method: "GET" })
	.validator(
		z.object({
			month: z.number().optional(),
			year: z.number().optional(),
		}),
	)
	.handler(({ data }) =>
		Effect.runPromise(
			Effect.gen(function* () {
				const user = yield* requireUser;
				const db = yield* Db;

				const { month, year } = data;

				return yield* db.query((client) =>
					client
						.select({
							id: payee.id,
							name: payee.name,
							upi_id: payee.payee_upi_id,
							amount: sql<number>`round(sum(${expense.amount}))::float`,
						})
						.from(expense)
						.innerJoin(payee, eq(expense.payee_id, payee.id))
						.where(
							and(
								eq(
									sql`extract(month from ${transactionDateTz})`,
									month ?? sql`extract(month from ${transactionDateTz})::int`,
								),
								eq(
									sql`extract(year from ${transactionDateTz})`,
									year ?? sql`extract(year from ${transactionDateTz})::int`,
								),
								eq(expense.user_id, user.id),
								eq(payee.user_id, user.id),
							),
						)
						.groupBy(payee.id, payee.name, payee.payee_upi_id)
						.orderBy(payee.name),
				);
			}).pipe(Effect.provide(AppLive)),
		),
	);

/** One row of the per-payee totals list, as returned to the client. */
export type PayeeTotalsRow = Awaited<ReturnType<typeof getPayeeTotals>>[number];
