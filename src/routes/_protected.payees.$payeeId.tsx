import { createFileRoute, notFound } from "@tanstack/react-router";
import { Suspense } from "react";
import ExpensesListSkeleton from "@/components/expenses/expenses-list-skeleton";
import CurrentMonthCard from "@/components/payee/current-month-card";
import OverallSpentCard from "@/components/payee/overall-spent-card";
import PayeeDailyExpenses from "@/components/payee/payee-daily-expenses";
import PayeeExpenses from "@/components/payee/payee-expenses";
import PayeeMonthlyExpenses from "@/components/payee/payee-monthly-expenses";
import PayeeMonthlyExpensesCount from "@/components/payee/payee-monthly-expenses-count";
import PayeeTitle from "@/components/payee/payee-title";
import {
	ChartCardSkeleton,
	SummaryCardSkeleton,
} from "@/components/shared/skeletons";
import { Skeleton } from "@/components/ui/skeleton";
import { queries } from "@/queries";
import { getPayeeById } from "@/server-fns/get-payee-by-id";

export const Route = createFileRoute("/_protected/payees/$payeeId")({
	beforeLoad: async ({ params }) => {
		const payeeId = params.payeeId;
		const payee = await getPayeeById({ data: { payeeId } });

		if (payee.length === 0) {
			throw notFound();
		}
	},
	loader: ({ context, params }) => {
		const payeeId = params.payeeId;

		context.queryClient.ensureQueryData(queries.payees.info(payeeId));
		context.queryClient.ensureQueryData(
			queries.payees.currentAndPreviousMonthTotals(payeeId),
		);
		context.queryClient.ensureQueryData(
			queries.payees.totalAndAverage(payeeId),
		);
		context.queryClient.ensureQueryData(queries.payees.totalsByDay(payeeId));
		context.queryClient.ensureQueryData(
			queries.payees.expenseCountByMonth(payeeId),
		);
	},
	component: RouteComponent,
});

function RouteComponent() {
	const { payeeId } = Route.useParams();

	return (
		<div className="space-y-8">
			<div className="flex items-center justify-between">
				<Suspense
					fallback={
						<div className="flex w-full items-center justify-between">
							<div className="flex flex-col gap-2">
								<Skeleton className="h-6 w-40" />
								<Skeleton className="h-4 w-56" />
								<Skeleton className="h-5 w-20" />
							</div>
							<Skeleton className="size-9" />
						</div>
					}
				>
					<PayeeTitle />
				</Suspense>
			</div>

			<div className="grid gap-8 lg:grid-cols-2">
				<Suspense fallback={<SummaryCardSkeleton />}>
					<CurrentMonthCard payees={payeeId} />
				</Suspense>
				<Suspense fallback={<SummaryCardSkeleton />}>
					<OverallSpentCard payees={payeeId} />
				</Suspense>
			</div>

			<Suspense fallback={<ChartCardSkeleton />}>
				<PayeeDailyExpenses payees={payeeId} />
			</Suspense>

			<div className="grid gap-8 lg:grid-cols-2">
				<Suspense fallback={<ChartCardSkeleton />}>
					<PayeeMonthlyExpenses payees={payeeId} />
				</Suspense>
				<Suspense fallback={<ChartCardSkeleton />}>
					<PayeeMonthlyExpensesCount payees={payeeId} />
				</Suspense>
			</div>

			<div>
				<h3>All transactions</h3>
				<Suspense fallback={<ExpensesListSkeleton />}>
					<PayeeExpenses payees={payeeId} />
				</Suspense>
			</div>
		</div>
	);
}
