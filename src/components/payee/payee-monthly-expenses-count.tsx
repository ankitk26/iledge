import { useSuspenseQuery } from "@tanstack/react-query";
import {
	Bar,
	BarChart,
	CartesianGrid,
	LabelList,
	XAxis,
	YAxis,
} from "recharts";
import { useIsMobile } from "@/hooks/use-mobile";
import { getDateParts } from "@/lib/month-year-formatter";
import { queries } from "@/queries";
import { usePaginationControls } from "@/store/use-pagination";
import ChartPagination from "../shared/chart-pagination";
import XAxisTick from "../shared/x-axis-tick";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import {
	ChartConfig,
	ChartContainer,
	ChartTooltip,
	ChartTooltipContent,
} from "../ui/chart";

const chartConfig = {
	count: {
		label: "Count",
	},
} satisfies ChartConfig;

export default function PayeeMonthlyExpensesCount({
	payees,
}: {
	payees: string;
}) {
	const { data } = useSuspenseQuery(queries.payees.expenseCountByMonth(payees));
	const isDesktopSize = !useIsMobile();

	const paginationInstanceId = "payee-monthly-counts";
	const paginationConfig = {
		windowSize: isDesktopSize ? 10 : 6,
		navigationStep: isDesktopSize ? 10 : 6,
	};
	const { getWindowedData, showPagination } = usePaginationControls(
		paginationInstanceId,
		paginationConfig,
	);
	const windowedData = getWindowedData(data ?? []);

	return (
		<Card>
			<CardHeader className="text-center">
				<CardTitle>Monthly Expenses Count</CardTitle>
			</CardHeader>
			<CardContent className="mt-4">
				<ChartContainer
					config={chartConfig}
					className="mx-auto aspect-auto h-62.5"
				>
					<BarChart data={windowedData}>
						<CartesianGrid vertical={false} />
						<YAxis scale="sqrt" hide />
						<XAxis
							dataKey="monthDate"
							tickLine={false}
							tickMargin={15}
							axisLine={false}
							interval={0}
							tick={<XAxisTick />}
							tickFormatter={(value) => {
								const { monthYear } = getDateParts(value);
								return monthYear;
							}}
						/>
						<ChartTooltip
							cursor={false}
							content={<ChartTooltipContent hideLabel hideIndicator />}
						/>
						<Bar dataKey="count" fill="var(--bar-fill)">
							<LabelList
								position="insideTop"
								offset={10}
								className="fill-background"
								fontSize={12}
							/>
						</Bar>
					</BarChart>
				</ChartContainer>
				{showPagination && (
					<ChartPagination
						paginationInstanceId={paginationInstanceId}
						config={paginationConfig}
					/>
				)}
			</CardContent>
		</Card>
	);
}
