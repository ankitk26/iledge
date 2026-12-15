import { createServerFn } from "@tanstack/react-start";
import { runServerFn } from "@/lib/effect";
import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { Db } from "@/server/effect/db";
import { AppLive } from "@/server/effect/layers";
import { requireUser } from "./current-user";

export type HomeSummary = {
	today: number;
	week: number;
	currentMonth: number;
	previousMonth: number;
	weekly: { week: string; amount: number }[];
	daily: { day: string; amount: number }[];
};

const tz = "Asia/Kolkata";

/**
 * The whole dashboard in ONE round trip: today/week/month scalars plus the
 * weekly and daily chart series, computed server-side in a single statement.
 * Replaces five separate queries (and five client requests).
 */
export const getHomeSummary = createServerFn({ method: "GET" }).handler(() =>
	runServerFn(
		"getHomeSummary",
		Effect.gen(function* () {
			const user = yield* requireUser;
			const db = yield* Db;

			const result = yield* db.query((client) =>
				client.execute(sql`
					SELECT json_build_object(
						'today', COALESCE((
							SELECT ROUND(COALESCE(SUM(e.amount), 0))::float
							FROM expense e
							WHERE e.user_id = ${user.id}
								AND (e.transaction_date AT TIME ZONE ${tz}) >= DATE_TRUNC('day', NOW() AT TIME ZONE ${tz})
								AND (e.transaction_date AT TIME ZONE ${tz}) < DATE_TRUNC('day', NOW() AT TIME ZONE ${tz}) + INTERVAL '1 day'
						), 0),
						'week', COALESCE((
							SELECT ROUND(COALESCE(SUM(e.amount), 0))::float
							FROM expense e
							WHERE e.user_id = ${user.id}
								AND (e.transaction_date AT TIME ZONE ${tz}) >= DATE_TRUNC('week', NOW() AT TIME ZONE ${tz})
								AND (e.transaction_date AT TIME ZONE ${tz}) < DATE_TRUNC('week', NOW() AT TIME ZONE ${tz}) + INTERVAL '1 week'
						), 0),
						'currentMonth', COALESCE((
							SELECT ROUND(COALESCE(SUM(CASE
								WHEN DATE_TRUNC('month', (e.transaction_date AT TIME ZONE ${tz})) = DATE_TRUNC('month', NOW() AT TIME ZONE ${tz})
								THEN e.amount END), 0))::float
							FROM expense e
							WHERE e.user_id = ${user.id}
								AND (e.transaction_date AT TIME ZONE ${tz}) >= DATE_TRUNC('month', NOW() AT TIME ZONE ${tz}) - INTERVAL '1 month'
						), 0),
						'previousMonth', COALESCE((
							SELECT ROUND(COALESCE(SUM(CASE
								WHEN DATE_TRUNC('month', (e.transaction_date AT TIME ZONE ${tz})) = DATE_TRUNC('month', NOW() AT TIME ZONE ${tz}) - INTERVAL '1 month'
								THEN e.amount END), 0))::float
							FROM expense e
							WHERE e.user_id = ${user.id}
								AND (e.transaction_date AT TIME ZONE ${tz}) >= DATE_TRUNC('month', NOW() AT TIME ZONE ${tz}) - INTERVAL '1 month'
						), 0),
						'weekly', COALESCE((
							SELECT json_agg(json_build_object('week', w.week, 'amount', w.amount))
							FROM (
								SELECT CONCAT('Week ', ROW_NUMBER() OVER (ORDER BY agg.ws)) AS week, agg.amount
								FROM (
									SELECT
										DATE_TRUNC('week', (e.transaction_date AT TIME ZONE ${tz})) AS ws,
										ROUND(SUM(e.amount))::float AS amount
									FROM expense e
									WHERE e.user_id = ${user.id}
										AND (e.transaction_date AT TIME ZONE ${tz}) >= DATE_TRUNC('month', NOW() AT TIME ZONE ${tz})
										AND (e.transaction_date AT TIME ZONE ${tz}) < DATE_TRUNC('month', NOW() AT TIME ZONE ${tz}) + INTERVAL '1 month'
									GROUP BY ws
								) agg
								ORDER BY agg.ws
							) w
						), '[]'::json),
						'daily', COALESCE((
							SELECT json_agg(json_build_object('day', TO_CHAR(d.dy, 'DD'), 'amount', d.amount))
							FROM (
								SELECT
									DATE_TRUNC('day', (e.transaction_date AT TIME ZONE ${tz})) AS dy,
									ROUND(SUM(e.amount))::float AS amount
								FROM expense e
								WHERE e.user_id = ${user.id}
									AND (e.transaction_date AT TIME ZONE ${tz}) >= DATE_TRUNC('month', NOW() AT TIME ZONE ${tz})
									AND (e.transaction_date AT TIME ZONE ${tz}) < DATE_TRUNC('month', NOW() AT TIME ZONE ${tz}) + INTERVAL '1 month'
								GROUP BY dy
								ORDER BY dy
							) d
						), '[]'::json)
					) AS summary
				`),
			);

			return result.rows[0].summary as HomeSummary;
		}).pipe(Effect.provide(AppLive)),
	),
);
