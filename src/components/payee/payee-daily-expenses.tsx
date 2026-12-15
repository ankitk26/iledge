import { useSuspenseQuery } from "@tanstack/react-query";
import {
	Bar,
	BarChart,
	CartesianGrid,
	Rectangle,
	XAxis,
	YAxis,
} from "recharts";
import { queries } from "@/queries";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import {
	ChartConfig,
	ChartContainer,
	ChartTooltip,
	ChartTooltipContent,
} from "../ui/chart";

const chartConfig = {
	amount: {
		label: "Amount",
	},
} satisfies ChartConfig;

export default function PayeeDailyExpenses({ payees }: { payees: string }) {
	const { data } = useSuspenseQuery(queries.payees.overview(payees));

	return (
		<Card>
			<CardHeader className="text-center">
				<CardTitle>Daily Expense Breakdown this month</CardTitle>
			</CardHeader>
			<CardContent>
				{data.daily.length === 0 ? (
					<p className="text-center text-sm text-muted-foreground">
						No expenses this month
					</p>
				) : (
					<ChartContainer
						config={chartConfig}
						className="mx-auto aspect-auto h-62.5"
					>
						<BarChart data={data.daily}>
							<CartesianGrid vertical={false} />
							<YAxis scale="sqrt" hide />
							<XAxis
								dataKey="day"
								tickLine={false}
								tickMargin={15}
								interval={1}
								axisLine={false}
								tickFormatter={(value: string) => value.replace("Day ", "")}
							/>
							<ChartTooltip
								cursor={false}
								content={<ChartTooltipContent hideIndicator />}
							/>
							<Bar
								dataKey="amount"
								fill="var(--bar-fill)"
								activeBar={({ ...props }) => {
									return (
										<Rectangle
											{...props}
											fillOpacity={0.8}
											stroke={props.payload.fill}
											strokeDasharray={4}
											strokeDashoffset={4}
										/>
									);
								}}
							/>
						</BarChart>
					</ChartContainer>
				)}
			</CardContent>
		</Card>
	);
}
