import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Suspense } from "react";
import { z } from "zod";
import ExpensesListSkeleton from "@/components/expenses/expenses-list-skeleton";
import CurrentMonthCard from "@/components/payee/current-month-card";
import OverallSpentCard from "@/components/payee/overall-spent-card";
import PayeeDailyExpenses from "@/components/payee/payee-daily-expenses";
import PayeeExpenses from "@/components/payee/payee-expenses";
import PayeeMonthlyExpenses from "@/components/payee/payee-monthly-expenses";
import PayeeMonthlyExpensesCount from "@/components/payee/payee-monthly-expenses-count";
import SearchInput from "@/components/search/search-input";
import {
	ChartCardSkeleton,
	SummaryCardSkeleton,
} from "@/components/shared/skeletons";
import { Skeleton } from "@/components/ui/skeleton";
import { queries } from "@/queries";

const searchParams = z.object({
	query: z.string().optional(),
});

export const Route = createFileRoute("/_protected/search")({
	validateSearch: searchParams,
	component: RouteComponent,
});

function RouteComponent() {
	const { query } = Route.useSearch();
	const { data: payees, isPending } = useQuery(
		queries.payees.bySearchQuery(query),
	);

	return (
		<div className="space-y-8">
			<div className="flex flex-col gap-4">
				<SearchInput query={query} />

				{query && query.length >= 2 && isPending && <SearchResultsSkeleton />}

				{query && payees && !isPending && (
					<>
						<h2 className="text-xl font-semibold">"{query}" Expense Summary</h2>

						<div className="grid gap-8 lg:grid-cols-2">
							<Suspense fallback={<SummaryCardSkeleton />}>
								<CurrentMonthCard payees={payees} />
							</Suspense>
							<Suspense fallback={<SummaryCardSkeleton />}>
								<OverallSpentCard payees={payees} />
							</Suspense>
						</div>

						<Suspense fallback={<ChartCardSkeleton />}>
							<PayeeDailyExpenses payees={payees} />
						</Suspense>

						<div className="grid gap-8 lg:grid-cols-2">
							<Suspense fallback={<ChartCardSkeleton />}>
								<PayeeMonthlyExpenses payees={payees} />
							</Suspense>
							<Suspense fallback={<ChartCardSkeleton />}>
								<PayeeMonthlyExpensesCount payees={payees} />
							</Suspense>
						</div>

						<div>
							<h3>All transactions</h3>
							<div className="mt-4 space-y-5">
								<Suspense fallback={<ExpensesListSkeleton />}>
									<PayeeExpenses payees={payees} />
								</Suspense>
							</div>
						</div>
					</>
				)}
			</div>

			{query && query.length < 2 && (
				<p className="text-sm text-muted-foreground">
					Please enter at least 2 characters
				</p>
			)}

			{query && query.length >= 2 && !isPending && !payees && (
				<p className="text-sm text-muted-foreground">
					No expenses for "{query}" payee were found
				</p>
			)}
		</div>
	);
}

function SearchResultsSkeleton() {
	return (
		<div className="space-y-8">
			<Skeleton className="h-6 w-64" />

			<div className="grid gap-8 lg:grid-cols-2">
				<SummaryCardSkeleton />
				<SummaryCardSkeleton />
			</div>

			<ChartCardSkeleton />

			<div className="grid gap-8 lg:grid-cols-2">
				<ChartCardSkeleton />
				<ChartCardSkeleton />
			</div>

			<div>
				<h3>All transactions</h3>
				<div className="mt-4 space-y-4">
					<ExpensesListSkeleton />
				</div>
			</div>
		</div>
	);
}
