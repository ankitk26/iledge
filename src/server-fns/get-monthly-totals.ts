import { createServerFn } from "@tanstack/react-start";
import { runServerFn } from "@/lib/effect";
import { eq, sql } from "drizzle-orm";
import { Effect } from "effect";
import { expense } from "@/db/schema";
import { transactionDateTz } from "@/lib/get-time-zone-dates";
import { Db } from "@/server/effect/db";
import { AppLive } from "@/server/effect/layers";
import { requireUser } from "./current-user";

export const getMonthlyTotals = createServerFn({ method: "GET" }).handler(() =>
	runServerFn(
		"getMonthlyTotals",
		Effect.gen(function* () {
			const user = yield* requireUser;
			const db = yield* Db;

			return yield* db.query((client) =>
				client
					.select({
						month_date: sql<string>`DATE_TRUNC('month', ${transactionDateTz})`,
						amount: sql<number>`round(SUM(amount))::float`,
					})
					.from(expense)
					.where(eq(expense.user_id, user.id))
					.groupBy(sql`DATE_TRUNC('month', ${transactionDateTz})`)
					.orderBy(sql`DATE_TRUNC('month', ${transactionDateTz})`),
			);
		}).pipe(Effect.provide(AppLive)),
	),
);
