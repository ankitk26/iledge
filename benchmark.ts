/**
 * App benchmark — measures the DB-side cost of the query consolidation
 * and (optionally) HTTP SSR timings.
 *
 * Usage:  npx tsx benchmark.ts   (or: pnpm bench)
 * Env:    BENCH_COOKIE (optional) — session cookie for authenticated SSR runs
 *         BENCH_EMAIL (optional)  — benchmark user email (default: admin user)
 *         BENCH_RUNS  (optional)  — runs per part (default 15)
 *
 * Parts:
 *  A. Dashboard: the OLD pattern (5 queries in parallel) vs NEW (1 statement)
 *  B. Payee detail: OLD (6 queries in parallel) vs NEW (1 statement)
 *  C. HTTP: full HTML round trip for unauthenticated routes (+ authenticated
 *     pages when BENCH_COOKIE is set)
 *
 * Reports medians + speedups. Safe to rerun any time.
 *
 * NOTE: the timezone is inlined as a literal ('Asia/Kolkata') in every query.
 * GROUP BY expression matching requires SELECT and GROUP BY to render
 * identical SQL — a bound parameter would give them different placeholder
 * indices and Postgres would reject the match.
 */
import "dotenv/config";
import { sql } from "drizzle-orm";
import { db } from "./src/db";
import { nowTz, transactionDateTz } from "./src/lib/get-time-zone-dates";

const RUNS = Number(process.env.BENCH_RUNS ?? 15);
const WARMUP = 3;
const BASE = process.env.BENCH_URL ?? "http://localhost:3000";
const COOKIE = process.env.BENCH_COOKIE;
const PAYEE_IDS = [206];

// Shared fragment objects — mirroring the original server FNs (drizzle
// dedupes params for the same fragment instance, which is what makes
// GROUP BY <fragment> valid alongside SELECT <fragment>).
const transactionDateDay = sql`DATE_TRUNC('day', ${transactionDateTz})`;
const monthStartFrag = sql`DATE_TRUNC('month', ${nowTz})`;
const monthEndFrag = sql`DATE_TRUNC('month', ${nowTz}) + INTERVAL '1 month'`;

// Rebound at runtime to the resolved benchmark user (see main()).
let uid = "";

// ---------- helpers ----------

const median = (arr: number[]) => {
	const sorted = [...arr].sort((a, b) => a - b);
	const mid = Math.floor(sorted.length / 2);
	return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

async function medianOf(fn: () => Promise<unknown>, runs: number) {
	const times: number[] = [];
	for (let i = 0; i < WARMUP; i++) await fn();
	for (let i = 0; i < runs; i++) {
		const t0 = performance.now();
		await fn();
		times.push(performance.now() - t0);
	}
	return median(times);
}

const ms = (n: number) => `${n.toFixed(1)}ms`;

// ---------- OLD dashboard pattern (5 queries, parallel) ----------

const oldToday = () =>
	db.execute(sql`
		SELECT ROUND(COALESCE(SUM(expense.amount), 0))::float AS amount
		FROM expense
		WHERE expense.user_id = ${uid}
			AND (expense.transaction_date AT TIME ZONE 'Asia/Kolkata') >= DATE_TRUNC('day', NOW() AT TIME ZONE 'Asia/Kolkata')
			AND (expense.transaction_date AT TIME ZONE 'Asia/Kolkata') < DATE_TRUNC('day', NOW() AT TIME ZONE 'Asia/Kolkata') + INTERVAL '1 day'
	`);

const oldWeek = () =>
	db.execute(sql`
		SELECT ROUND(COALESCE(SUM(expense.amount), 0))::float AS amount
		FROM expense
		WHERE expense.user_id = ${uid}
			AND (expense.transaction_date AT TIME ZONE 'Asia/Kolkata') >= DATE_TRUNC('week', NOW() AT TIME ZONE 'Asia/Kolkata')
			AND (expense.transaction_date AT TIME ZONE 'Asia/Kolkata') < DATE_TRUNC('week', NOW() AT TIME ZONE 'Asia/Kolkata') + INTERVAL '1 week'
	`);

const oldMonthComparison = () =>
	db.execute(sql`
		SELECT
			ROUND(COALESCE(SUM(CASE WHEN DATE_TRUNC('month', (expense.transaction_date AT TIME ZONE 'Asia/Kolkata')) = DATE_TRUNC('month', NOW() AT TIME ZONE 'Asia/Kolkata') THEN expense.amount END), 0))::float AS current_month_spent,
			ROUND(COALESCE(SUM(CASE WHEN DATE_TRUNC('month', (expense.transaction_date AT TIME ZONE 'Asia/Kolkata')) = DATE_TRUNC('month', NOW() AT TIME ZONE 'Asia/Kolkata') - INTERVAL '1 month' THEN expense.amount END), 0))::float AS previous_month_spent
		FROM expense
		WHERE expense.user_id = ${uid}
			AND (expense.transaction_date AT TIME ZONE 'Asia/Kolkata') >= DATE_TRUNC('month', NOW() AT TIME ZONE 'Asia/Kolkata') - INTERVAL '1 month'
	`);

const oldWeekly = () =>
	db.execute(sql`
		WITH weekly_aggregations AS (
			SELECT
				DATE_TRUNC('week', ${transactionDateTz}) AS week_start,
				ROUND(SUM(expense.amount))::float AS amount
			FROM expense
			WHERE expense.user_id = ${uid}
				AND (expense.transaction_date AT TIME ZONE 'Asia/Kolkata') >= ${monthStartFrag}
				AND (expense.transaction_date AT TIME ZONE 'Asia/Kolkata') < ${monthEndFrag}
			GROUP BY DATE_TRUNC('week', ${transactionDateTz})
		)
		SELECT CONCAT('Week ', ROW_NUMBER() OVER (ORDER BY week_start)) AS week, amount
		FROM weekly_aggregations
		ORDER BY week_start
	`);

const oldDaily = () =>
	db.execute(sql`
		SELECT TO_CHAR(${transactionDateDay}, 'DD') AS day,
			ROUND(SUM(expense.amount))::float AS amount
		FROM expense
		WHERE expense.user_id = ${uid}
			AND (expense.transaction_date AT TIME ZONE 'Asia/Kolkata') >= ${monthStartFrag}
			AND (expense.transaction_date AT TIME ZONE 'Asia/Kolkata') < ${monthEndFrag}
		GROUP BY ${transactionDateDay}
		ORDER BY ${transactionDateDay}
	`);

const oldDashboardParallel = () =>
	Promise.all([
		oldToday(),
		oldWeek(),
		oldMonthComparison(),
		oldWeekly(),
		oldDaily(),
	]);

// ---------- NEW dashboard pattern (1 statement) ----------
// Mirrors get-home-summary.ts exactly (parametrized by the same uid).

const newDashboard = () =>
	db.execute(sql`
		SELECT json_build_object(
			'today', COALESCE((
				SELECT ROUND(COALESCE(SUM(e.amount), 0))::float
				FROM expense e
				WHERE e.user_id = ${uid}
					AND (e.transaction_date AT TIME ZONE 'Asia/Kolkata') >= DATE_TRUNC('day', NOW() AT TIME ZONE 'Asia/Kolkata')
					AND (e.transaction_date AT TIME ZONE 'Asia/Kolkata') < DATE_TRUNC('day', NOW() AT TIME ZONE 'Asia/Kolkata') + INTERVAL '1 day'
			), 0),
			'week', COALESCE((
				SELECT ROUND(COALESCE(SUM(e.amount), 0))::float
				FROM expense e
				WHERE e.user_id = ${uid}
					AND (e.transaction_date AT TIME ZONE 'Asia/Kolkata') >= DATE_TRUNC('week', NOW() AT TIME ZONE 'Asia/Kolkata')
					AND (e.transaction_date AT TIME ZONE 'Asia/Kolkata') < DATE_TRUNC('week', NOW() AT TIME ZONE 'Asia/Kolkata') + INTERVAL '1 week'
			), 0),
			'currentMonth', COALESCE((
				SELECT ROUND(COALESCE(SUM(CASE
					WHEN DATE_TRUNC('month', (e.transaction_date AT TIME ZONE 'Asia/Kolkata')) = DATE_TRUNC('month', NOW() AT TIME ZONE 'Asia/Kolkata')
					THEN e.amount END), 0))::float
				FROM expense e
				WHERE e.user_id = ${uid}
					AND (e.transaction_date AT TIME ZONE 'Asia/Kolkata') >= DATE_TRUNC('month', NOW() AT TIME ZONE 'Asia/Kolkata') - INTERVAL '1 month'
			), 0),
			'previousMonth', COALESCE((
				SELECT ROUND(COALESCE(SUM(CASE
					WHEN DATE_TRUNC('month', (e.transaction_date AT TIME ZONE 'Asia/Kolkata')) = DATE_TRUNC('month', NOW() AT TIME ZONE 'Asia/Kolkata') - INTERVAL '1 month'
					THEN e.amount END), 0))::float
				FROM expense e
				WHERE e.user_id = ${uid}
					AND (e.transaction_date AT TIME ZONE 'Asia/Kolkata') >= DATE_TRUNC('month', NOW() AT TIME ZONE 'Asia/Kolkata') - INTERVAL '1 month'
			), 0),
			'weekly', COALESCE((
				SELECT json_agg(json_build_object('week', w.week, 'amount', w.amount))
				FROM (
					SELECT CONCAT('Week ', ROW_NUMBER() OVER (ORDER BY agg.ws)) AS week, agg.amount
					FROM (
						SELECT
							DATE_TRUNC('week', (e.transaction_date AT TIME ZONE 'Asia/Kolkata')) AS ws,
							ROUND(SUM(e.amount))::float AS amount
						FROM expense e
						WHERE e.user_id = ${uid}
							AND (e.transaction_date AT TIME ZONE 'Asia/Kolkata') >= DATE_TRUNC('month', NOW() AT TIME ZONE 'Asia/Kolkata')
							AND (e.transaction_date AT TIME ZONE 'Asia/Kolkata') < DATE_TRUNC('month', NOW() AT TIME ZONE 'Asia/Kolkata') + INTERVAL '1 month'
						GROUP BY ws
					) agg
					ORDER BY agg.ws
				) w
			), '[]'::json),
			'daily', COALESCE((
				SELECT json_agg(json_build_object('day', TO_CHAR(d.dy, 'DD'), 'amount', d.amount))
				FROM (
					SELECT
						DATE_TRUNC('day', (e.transaction_date AT TIME ZONE 'Asia/Kolkata')) AS dy,
						ROUND(SUM(e.amount))::float AS amount
					FROM expense e
					WHERE e.user_id = ${uid}
						AND (e.transaction_date AT TIME ZONE 'Asia/Kolkata') >= DATE_TRUNC('month', NOW() AT TIME ZONE 'Asia/Kolkata')
						AND (e.transaction_date AT TIME ZONE 'Asia/Kolkata') < DATE_TRUNC('month', NOW() AT TIME ZONE 'Asia/Kolkata') + INTERVAL '1 month'
					GROUP BY dy
					ORDER BY dy
				) d
			), '[]'::json)
		) AS summary
	`);

// ---------- OLD payee pattern (6 queries, parallel) ----------
// Mirrors the pre-consolidation server FNs (no table alias).

const oldPayeeInfo = () =>
	db.execute(sql`
		SELECT p.id, p.name, p.payee_upi_id, c.id AS category_id, c.description AS category_name
		FROM payee p
		JOIN category c ON p.category_id = c.id
		WHERE p.user_id = ${uid} AND p.id IN (${sql.raw(PAYEE_IDS.join(","))})
		LIMIT 1
	`);

const oldPayeeMonthStats = () =>
	db.execute(sql`
		SELECT
			ROUND(COALESCE(SUM(CASE WHEN DATE_TRUNC('month', (expense.transaction_date AT TIME ZONE 'Asia/Kolkata')) = DATE_TRUNC('month', NOW() AT TIME ZONE 'Asia/Kolkata') THEN expense.amount END), 0))::float AS current_month_spent,
			ROUND(COALESCE(SUM(CASE WHEN DATE_TRUNC('month', (expense.transaction_date AT TIME ZONE 'Asia/Kolkata')) = DATE_TRUNC('month', NOW() AT TIME ZONE 'Asia/Kolkata') - INTERVAL '1 month' THEN expense.amount END), 0))::float AS previous_month_spent
		FROM expense
		JOIN payee p ON expense.payee_id = p.id
		WHERE p.user_id = ${uid} AND expense.user_id = ${uid}
			AND p.id IN (${sql.raw(PAYEE_IDS.join(","))})
			AND (expense.transaction_date AT TIME ZONE 'Asia/Kolkata') >= DATE_TRUNC('month', NOW() AT TIME ZONE 'Asia/Kolkata') - INTERVAL '1 month'
	`);

const oldPayeeTotalAndAverage = () =>
	db.execute(sql`
		SELECT ROUND(SUM(expense.amount))::float AS total_amount, ROUND(AVG(expense.amount))::float AS average_amount
		FROM expense
		JOIN payee p ON expense.payee_id = p.id
		WHERE p.user_id = ${uid} AND expense.user_id = ${uid}
			AND p.id IN (${sql.raw(PAYEE_IDS.join(","))})
	`);

const oldPayeeDaily = () =>
	db.execute(sql`
		SELECT TO_CHAR(${transactionDateDay}, 'DD') AS day,
			ROUND(SUM(expense.amount))::float AS amount
		FROM expense
		JOIN payee p ON expense.payee_id = p.id
		WHERE p.user_id = ${uid} AND expense.user_id = ${uid}
			AND p.id IN (${sql.raw(PAYEE_IDS.join(","))})
			AND (expense.transaction_date AT TIME ZONE 'Asia/Kolkata') >= DATE_TRUNC('month', NOW() AT TIME ZONE 'Asia/Kolkata')
		GROUP BY ${transactionDateDay}
	`);

const oldPayeeMonthly = () =>
	db.execute(sql`
		SELECT DATE_TRUNC('month', (expense.transaction_date AT TIME ZONE 'Asia/Kolkata')) AS "monthDate",
			ROUND(SUM(expense.amount))::float AS amount
		FROM expense
		JOIN payee p ON expense.payee_id = p.id
		WHERE p.user_id = ${uid} AND expense.user_id = ${uid}
			AND p.id IN (${sql.raw(PAYEE_IDS.join(","))})
		GROUP BY DATE_TRUNC('month', (expense.transaction_date AT TIME ZONE 'Asia/Kolkata'))
		ORDER BY DATE_TRUNC('month', (expense.transaction_date AT TIME ZONE 'Asia/Kolkata'))
	`);

const oldPayeeCounts = () =>
	db.execute(sql`
		SELECT DATE_TRUNC('month', (expense.transaction_date AT TIME ZONE 'Asia/Kolkata')) AS "monthDate",
			COUNT(*)::int AS count
		FROM expense
		JOIN payee p ON expense.payee_id = p.id
		WHERE p.user_id = ${uid} AND expense.user_id = ${uid}
			AND p.id IN (${sql.raw(PAYEE_IDS.join(","))})
		GROUP BY DATE_TRUNC('month', (expense.transaction_date AT TIME ZONE 'Asia/Kolkata'))
		ORDER BY DATE_TRUNC('month', (expense.transaction_date AT TIME ZONE 'Asia/Kolkata'))
	`);

const oldPayeeParallel = () =>
	Promise.all([
		oldPayeeInfo(),
		oldPayeeMonthStats(),
		oldPayeeTotalAndAverage(),
		oldPayeeDaily(),
		oldPayeeMonthly(),
		oldPayeeCounts(),
	]);

// ---------- NEW payee pattern (1 statement) ----------
// Mirrors get-payee-overview.ts exactly.

const newPayeeOverview = () =>
	db.execute(sql`
		SELECT json_build_object(
			'info', COALESCE((
				SELECT json_agg(json_build_object(
					'id', p.id, 'name', p.name, 'payee_upi_id', p.payee_upi_id,
					'category_id', c.id, 'category_name', c.description
				))
				FROM payee p
				JOIN category c ON p.category_id = c.id
				WHERE p.user_id = ${uid} AND p.id IN (${sql.raw(PAYEE_IDS.join(","))})
			), '[]'::json),
			'monthStats', (
				SELECT json_build_object(
					'currentMonthSpent', ROUND(COALESCE(SUM(CASE
						WHEN DATE_TRUNC('month', (expense.transaction_date AT TIME ZONE 'Asia/Kolkata')) = DATE_TRUNC('month', NOW() AT TIME ZONE 'Asia/Kolkata')
						THEN expense.amount END), 0))::float,
					'previousMonthSpent', ROUND(COALESCE(SUM(CASE
						WHEN DATE_TRUNC('month', (expense.transaction_date AT TIME ZONE 'Asia/Kolkata')) = DATE_TRUNC('month', NOW() AT TIME ZONE 'Asia/Kolkata') - INTERVAL '1 month'
						THEN expense.amount END), 0))::float
				)
				FROM expense
				JOIN payee p ON expense.payee_id = p.id
				WHERE p.user_id = ${uid} AND expense.user_id = ${uid}
					AND p.id IN (${sql.raw(PAYEE_IDS.join(","))})
					AND (expense.transaction_date AT TIME ZONE 'Asia/Kolkata') >= DATE_TRUNC('month', NOW() AT TIME ZONE 'Asia/Kolkata') - INTERVAL '1 month'
			),
			'totalAndAverage', (
				SELECT json_build_object(
					'total_amount', ROUND(SUM(expense.amount))::float,
					'average_amount', ROUND(AVG(expense.amount))::float
				)
				FROM expense
				JOIN payee p ON expense.payee_id = p.id
				WHERE p.user_id = ${uid} AND expense.user_id = ${uid}
					AND p.id IN (${sql.raw(PAYEE_IDS.join(","))})
			),
			'daily', COALESCE((
				SELECT json_agg(json_build_object('day', TO_CHAR(d.dy, 'DD'), 'amount', d.amount))
				FROM (
					SELECT
						DATE_TRUNC('day', (expense.transaction_date AT TIME ZONE 'Asia/Kolkata')) AS dy,
						ROUND(SUM(expense.amount))::float AS amount
					FROM expense
					JOIN payee p ON expense.payee_id = p.id
					WHERE p.user_id = ${uid} AND expense.user_id = ${uid}
						AND p.id IN (${sql.raw(PAYEE_IDS.join(","))})
						AND (expense.transaction_date AT TIME ZONE 'Asia/Kolkata') >= DATE_TRUNC('month', NOW() AT TIME ZONE 'Asia/Kolkata')
					GROUP BY dy
					ORDER BY dy
				) d
			), '[]'::json),
			'monthly', COALESCE((
				SELECT json_agg(json_build_object('monthDate', m.md, 'amount', m.amount))
				FROM (
					SELECT
						DATE_TRUNC('month', (expense.transaction_date AT TIME ZONE 'Asia/Kolkata')) AS md,
						ROUND(SUM(expense.amount))::float AS amount
					FROM expense
					JOIN payee p ON expense.payee_id = p.id
					WHERE p.user_id = ${uid} AND expense.user_id = ${uid}
						AND p.id IN (${sql.raw(PAYEE_IDS.join(","))})
					GROUP BY md
					ORDER BY md
				) m
			), '[]'::json),
			'counts', COALESCE((
				SELECT json_agg(json_build_object('monthDate', m.md, 'count', m.cnt))
				FROM (
					SELECT
						DATE_TRUNC('month', (expense.transaction_date AT TIME ZONE 'Asia/Kolkata')) AS md,
						COUNT(*)::int AS cnt
					FROM expense
					JOIN payee p ON expense.payee_id = p.id
					WHERE p.user_id = ${uid} AND expense.user_id = ${uid}
						AND p.id IN (${sql.raw(PAYEE_IDS.join(","))})
					GROUP BY md
					ORDER BY md
				) m
			), '[]'::json)
		) AS overview
	`);

// ---------- HTTP ----------

async function benchHttp() {
	const targets = ["/login", "/"];
	if (COOKIE) targets.push("/expenses", "/insights", "/payees/206");
	const results: Record<
		string,
		{ total: number; bytes: number; status: number }
	> = {};
	for (const target of targets) {
		const totals: number[] = [];
		let bytes = 0;
		let status = 0;
		for (let i = 0; i < WARMUP; i++) {
			await fetch(`${BASE}${target}`, {
				headers: COOKIE ? { cookie: COOKIE } : {},
				redirect: COOKIE ? "follow" : "manual",
			});
		}
		for (let i = 0; i < RUNS; i++) {
			const t0 = performance.now();
			const res = await fetch(`${BASE}${target}`, {
				headers: COOKIE ? { cookie: COOKIE } : {},
				redirect: COOKIE ? "follow" : "manual",
			});
			const buf = await res.arrayBuffer();
			const t1 = performance.now();
			totals.push(t1 - t0);
			bytes = buf.byteLength;
			status = res.status;
		}
		results[target] = { total: median(totals), bytes, status };
	}
	return results;
}

// ---------- main ----------

async function main() {
	console.log(
		`Benchmark — ${RUNS} runs each, ${WARMUP} warmup, DB = Neon (remote)\n`,
	);

	// Resolve the benchmark user dynamically (admin by default, or BENCH_EMAIL)
	const userEmail = process.env.BENCH_EMAIL;
	const userCheck = userEmail
		? await db.execute(sql`SELECT id FROM "user" WHERE email = ${userEmail}`)
		: await db.execute(sql`SELECT id FROM "user" WHERE role = 'admin' LIMIT 1`);
	const resolvedUid = (userCheck.rows?.[0] as { id: string } | undefined)?.id;
	if (!resolvedUid) {
		console.error("no benchmark user found — set BENCH_EMAIL in .env");
		process.exit(1);
	}
	uid = resolvedUid;
	console.log(`user: ${uid.slice(0, 10)}…\n`);

	const dashOld = await medianOf(oldDashboardParallel, RUNS);
	const dashNew = await medianOf(newDashboard, RUNS);
	console.log(`A. Dashboard  (server→DB)`);
	console.log(`   OLD  5 queries in parallel : ${ms(dashOld)}`);
	console.log(
		`   NEW  1 combined statement  : ${ms(dashNew)}  (${(dashOld / dashNew).toFixed(2)}x)\n`,
	);

	const payeeOld = await medianOf(oldPayeeParallel, RUNS);
	const payeeNew = await medianOf(newPayeeOverview, RUNS);
	console.log(`B. Payee page (server→DB)`);
	console.log(`   OLD  6 queries in parallel : ${ms(payeeOld)}`);
	console.log(
		`   NEW  1 combined statement  : ${ms(payeeNew)}  (${(payeeOld / payeeNew).toFixed(2)}x)\n`,
	);

	console.log(`C. HTTP SSR (full HTML round trip from this machine)`);
	const http = await benchHttp();
	for (const [route, r] of Object.entries(http)) {
		console.log(
			`   ${route.padEnd(18)} : ${ms(r.total)}  (${r.status}, ${(r.bytes / 1024).toFixed(0)}KB)`,
		);
	}

	console.log(
		`\nNote: the biggest client-side wins (repeat navigation = 0 requests via\n30s staleTime + hover prefetch; 5-6 HTTP requests per view → 1) are\nbrowser-level and measured separately in the app.\n`,
	);
	process.exit(0);
}

main().catch((e) => {
	console.error(e);
	process.exit(1);
});
