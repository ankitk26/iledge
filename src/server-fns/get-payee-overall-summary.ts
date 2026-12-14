import { createServerFn } from "@tanstack/react-start";
import { and, eq, inArray, sql } from "drizzle-orm";
import { Effect } from "effect";
import { z } from "zod";
import { expense, payee } from "@/db/schema";
import { Db } from "@/server/effect/db";
import { AppLive } from "@/server/effect/layers";
import { requireUser } from "./current-user";

export const getPayeeOverallSummary = createServerFn({ method: "GET" })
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

				const payeeIds = data.payees.split(",").map((p) => parseInt(p));

				return yield* db.query((client) =>
					client
						.select({
							total_amount: sql<number>`ROUND(SUM(expense.amount))::float`,
							average_amount: sql<number>`ROUND(AVG(expense.amount))::float`,
						})
						.from(expense)
						.innerJoin(payee, eq(expense.payee_id, payee.id))
						.where(
							and(
								inArray(expense.payee_id, payeeIds),
								eq(expense.user_id, user.id),
								eq(payee.user_id, user.id),
							),
						),
				);
			}).pipe(Effect.provide(AppLive)),
		),
	);
