import { createServerFn } from "@tanstack/react-start";
import { and, eq, gte, inArray, sql } from "drizzle-orm";
import { Effect } from "effect";
import { z } from "zod";
import { expense, payee } from "@/db/schema";
import { nowTz, transactionDateTz } from "@/lib/get-time-zone-dates";
import { Db } from "@/server/effect/db";
import { AppLive } from "@/server/effect/layers";
import { requireUser } from "./current-user";

export const getPayeeMonthStats = createServerFn({ method: "GET" })
	.validator(
		z.object({
			payees: z.string(),
		}),
	)
	.handler(({ data }) =>
		Effect.runPromise(
			Effect.gen(function* () {
				const user = yield* requireUser;
				const db = yield* Db;

				const currentMonth = sql`DATE_TRUNC('month', ${nowTz})`;
				const previousMonth = sql`DATE_TRUNC('month', ${nowTz}) - INTERVAL '1 month'`;
				const payeeIds = data.payees.split(",").map((p) => parseInt(p));

				const result = yield* db.query((client) =>
					client
						.select({
							currentMonthSpent: sql<number>`
          ROUND(COALESCE(SUM(CASE WHEN DATE_TRUNC('month', ${transactionDateTz}) = ${currentMonth} THEN expense.amount END), 0))::float
        `,
							previousMonthSpent: sql<number>`
          ROUND(COALESCE(SUM(CASE WHEN DATE_TRUNC('month', ${transactionDateTz}) = ${previousMonth} THEN expense.amount END), 0))::float
        `,
						})
						.from(expense)
						.innerJoin(payee, eq(expense.payee_id, payee.id))
						.where(
							and(
								inArray(expense.payee_id, payeeIds),
								gte(transactionDateTz, previousMonth),
								eq(expense.user_id, user.id),
								eq(payee.user_id, user.id),
							),
						),
				);

				return result[0];
			}).pipe(Effect.provide(AppLive)),
		),
	);
