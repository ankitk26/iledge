import { createServerFn } from "@tanstack/react-start";
import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { z } from "zod";
import { trySync } from "@/lib/effect";
import { Db } from "@/server/effect/db";
import { AppLive } from "@/server/effect/layers";
import { requireUser } from "./current-user";

/**
 * Single source of truth for the payee overview: the schema both types the
 * server fn's return value and validates the raw json_build_object output
 * at the trust boundary (no unchecked `as` cast).
 */
const payeeOverviewSchema = z.object({
	info: z.array(
		z.object({
			id: z.number(),
			name: z.string(),
			payee_upi_id: z.string(),
			category_id: z.number(),
			category_name: z.string(),
		}),
	),
	monthStats: z.object({
		currentMonthSpent: z.number(),
		previousMonthSpent: z.number(),
	}),
	totalAndAverage: z.object({
		total_amount: z.number(),
		average_amount: z.number(),
	}),
	daily: z.array(z.object({ day: z.string(), amount: z.number() })),
	monthly: z.array(z.object({ monthDate: z.string(), amount: z.number() })),
	counts: z.array(z.object({ monthDate: z.string(), count: z.number() })),
});

export type PayeeOverview = z.infer<typeof payeeOverviewSchema>;

const tz = "Asia/Kolkata";

/**
 * The whole payee detail view in ONE round trip: payee/category info, month
 * comparison, total/average, and the daily / monthly / count chart series.
 * Replaces six separate queries (and six client requests). Shared by the
 * payee page (single id) and the search summary (comma-joined ids).
 */
export const getPayeeOverview = createServerFn({ method: "GET" })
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

				// Validate: strict integer parse, no NaN/0/negatives. The ids go
				// into the SQL below as bound parameters (sql.join), never via
				// sql.raw string concatenation.
				const payeeIds = data.payees
					.split(",")
					.map((p) => Number.parseInt(p, 10))
					.filter((n) => Number.isSafeInteger(n) && n > 0);

				if (payeeIds.length === 0) {
					const emptyOverview: PayeeOverview = {
						info: [],
						monthStats: { currentMonthSpent: 0, previousMonthSpent: 0 },
						totalAndAverage: { total_amount: 0, average_amount: 0 },
						daily: [],
						monthly: [],
						counts: [],
					};
					return emptyOverview;
				}

				// Parameterized IN (...) list
				const payeeIdList = sql.join(
					payeeIds.map((id) => sql`${id}`),
					sql`, `,
				);

				const result = yield* db.query((client) =>
					client.execute(sql`
						SELECT json_build_object(
							'info', COALESCE((
								SELECT json_agg(json_build_object(
									'id', p.id, 'name', p.name, 'payee_upi_id', p.payee_upi_id,
									'category_id', c.id, 'category_name', c.description
								))
								FROM payee p
								JOIN category c ON p.category_id = c.id
								WHERE p.user_id = ${user.id} AND p.id IN (${payeeIdList})
							), '[]'::json),
							'monthStats', (
								SELECT json_build_object(
									'currentMonthSpent', ROUND(COALESCE(SUM(CASE
										WHEN DATE_TRUNC('month', (e.transaction_date AT TIME ZONE ${tz})) = DATE_TRUNC('month', NOW() AT TIME ZONE ${tz})
										THEN e.amount END), 0))::float,
									'previousMonthSpent', ROUND(COALESCE(SUM(CASE
										WHEN DATE_TRUNC('month', (e.transaction_date AT TIME ZONE ${tz})) = DATE_TRUNC('month', NOW() AT TIME ZONE ${tz}) - INTERVAL '1 month'
										THEN e.amount END), 0))::float
								)
								FROM expense e
								JOIN payee p ON e.payee_id = p.id
								WHERE p.user_id = ${user.id} AND e.user_id = ${user.id}
									AND p.id IN (${payeeIdList})
									AND (e.transaction_date AT TIME ZONE ${tz}) >= DATE_TRUNC('month', NOW() AT TIME ZONE ${tz}) - INTERVAL '1 month'
							),
							'totalAndAverage', (
								SELECT json_build_object(
									'total_amount', ROUND(COALESCE(SUM(e.amount), 0))::float,
									'average_amount', ROUND(COALESCE(AVG(e.amount), 0))::float
								)
								FROM expense e
								JOIN payee p ON e.payee_id = p.id
								WHERE p.user_id = ${user.id} AND e.user_id = ${user.id}
									AND p.id IN (${payeeIdList})
							),
							'daily', COALESCE((
								SELECT json_agg(json_build_object('day', TO_CHAR(d.dy, 'DD'), 'amount', d.amount))
								FROM (
									SELECT
										DATE_TRUNC('day', (e.transaction_date AT TIME ZONE ${tz})) AS dy,
										ROUND(SUM(e.amount))::float AS amount
									FROM expense e
									JOIN payee p ON e.payee_id = p.id
									WHERE p.user_id = ${user.id} AND e.user_id = ${user.id}
										AND p.id IN (${payeeIdList})
										AND (e.transaction_date AT TIME ZONE ${tz}) >= DATE_TRUNC('month', NOW() AT TIME ZONE ${tz})
									GROUP BY dy
									ORDER BY dy
								) d
							), '[]'::json),
							'monthly', COALESCE((
								SELECT json_agg(json_build_object('monthDate', m.md, 'amount', m.amount))
								FROM (
									SELECT
										DATE_TRUNC('month', (e.transaction_date AT TIME ZONE ${tz})) AS md,
										ROUND(SUM(e.amount))::float AS amount
									FROM expense e
									JOIN payee p ON e.payee_id = p.id
									WHERE p.user_id = ${user.id} AND e.user_id = ${user.id}
										AND p.id IN (${payeeIdList})
									GROUP BY md
									ORDER BY md
								) m
							), '[]'::json),
							'counts', COALESCE((
								SELECT json_agg(json_build_object('monthDate', m.md, 'count', m.cnt))
								FROM (
									SELECT
										DATE_TRUNC('month', (e.transaction_date AT TIME ZONE ${tz})) AS md,
										COUNT(*)::int AS cnt
									FROM expense e
									JOIN payee p ON e.payee_id = p.id
									WHERE p.user_id = ${user.id} AND e.user_id = ${user.id}
										AND p.id IN (${payeeIdList})
									GROUP BY md
									ORDER BY md
								) m
							), '[]'::json)
						) AS overview
					`),
				);

				return yield* trySync(() =>
					payeeOverviewSchema.parse(result.rows[0].overview),
				);
			}).pipe(Effect.provide(AppLive)),
		),
	);
