import { createServerFn } from "@tanstack/react-start";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { Effect } from "effect";
import { z } from "zod";
import { category, expense, payee } from "@/db/schema";
import { transactionDateTz } from "@/lib/get-time-zone-dates";
import { Db } from "@/server/effect/db";
import { AppLive } from "@/server/effect/layers";
import { requireUser } from "./current-user";

const fnParams = z.object({
	payees: z.string().optional(),
	month: z.number().min(1).max(12).optional(),
	year: z.number().optional(),
});

export type ExpensesQueryParams = z.infer<typeof fnParams>;

export const getExpenses = createServerFn({ method: "GET" })
	.validator(fnParams)
	.handler(({ data }) =>
		Effect.runPromise(
			Effect.gen(function* () {
				const user = yield* requireUser;
				const db = yield* Db;

				// Strict integer parse — no NaN or negative ids reach the query
				const payeesList = data.payees
					?.split(",")
					.map((p) => Number.parseInt(p, 10))
					.filter((n) => Number.isSafeInteger(n) && n > 0);

				return yield* db.query((client) =>
					client
						.select({
							id: expense.id,
							payee_id: expense.payee_id,
							payee_name: payee.name,
							payee_upi_id: payee.payee_upi_id,
							transaction_date: sql<string>`${transactionDateTz}`,
							amount: sql<number>`expense.amount::float`,
							category_id: category.id,
							category_description: category.description,
							category_icon: category.icon_name,
						})
						.from(expense)
						.innerJoin(payee, eq(expense.payee_id, payee.id))
						.innerJoin(
							category,
							sql`case when expense.category_id = 0 then payee.category_id else expense.category_id end = category.id`,
						)
						.where(
							and(
								payeesList?.length ? inArray(payee.id, payeesList) : sql`true`,
								data.month !== undefined
									? sql`extract(month from ${transactionDateTz}) = ${data.month}`
									: sql`true`,
								data.year !== undefined
									? sql`extract(year from ${transactionDateTz}) = ${data.year}`
									: sql`true`,
								eq(payee.user_id, user.id),
								eq(expense.user_id, user.id),
							),
						)
						.orderBy(desc(expense.transaction_date)),
				);
			}).pipe(Effect.provide(AppLive)),
		),
	);

/** One row of the expenses list, as returned to the client. */
export type ExpenseRow = Awaited<ReturnType<typeof getExpenses>>[number];
