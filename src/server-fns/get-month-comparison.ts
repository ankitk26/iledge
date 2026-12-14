import { createServerFn } from "@tanstack/react-start";
import { and, eq, gte, sql } from "drizzle-orm";
import { Effect } from "effect";
import { expense } from "@/db/schema";
import { nowTz, transactionDateTz } from "@/lib/get-time-zone-dates";
import { Db } from "@/server/effect/db";
import { AppLive } from "@/server/effect/layers";
import { requireUser } from "./current-user";

export const getMonthComparison = createServerFn({ method: "GET" }).handler(
	() =>
		Effect.runPromise(
			Effect.gen(function* () {
				const user = yield* requireUser;
				const db = yield* Db;

				const currentMonth = sql`DATE_TRUNC('month', ${nowTz})`;
				const previousMonth = sql`DATE_TRUNC('month', ${nowTz}) - INTERVAL '1 month'`;

				return yield* db.query((client) =>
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
						.where(
							and(
								gte(transactionDateTz, previousMonth),
								eq(expense.user_id, user.id),
							),
						),
				);
			}).pipe(Effect.provide(AppLive)),
		),
);
