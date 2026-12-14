import {
	Card,
	CardContent,
	CardFooter,
	CardHeader,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Skeleton for a summary stat card (title, big amount, footer note).
 * Mirrors CurrentMonthCard / OverallSpentCard / dashboard summary cards.
 */
export function SummaryCardSkeleton() {
	return (
		<Card>
			<CardHeader>
				<Skeleton className="h-3 w-40" />
			</CardHeader>
			<CardContent>
				<Skeleton className="h-8 w-36" />
			</CardContent>
			<CardFooter>
				<Skeleton className="h-3 w-48" />
			</CardFooter>
		</Card>
	);
}

/**
 * Skeleton for a chart card (centered title + bar chart area).
 * Mirrors the CardHeader/CardContent + h-62.5 ChartContainer structure.
 */
export function ChartCardSkeleton() {
	return (
		<Card>
			<CardHeader className="text-center">
				<Skeleton className="mx-auto h-4 w-64" />
			</CardHeader>
			<CardContent className="mt-4">
				<div className="mx-auto flex aspect-auto h-62.5 w-full items-end justify-evenly gap-8">
					<Skeleton className="h-1/2 w-8" />
					<Skeleton className="h-3/4 w-8" />
					<Skeleton className="h-1/4 w-8" />
					<Skeleton className="h-full w-8" />
					<Skeleton className="h-2/3 w-8" />
					<Skeleton className="h-1/3 w-8" />
					<Skeleton className="h-3/4 w-8" />
					<Skeleton className="h-1/2 w-8" />
					<Skeleton className="h-1/4 w-8" />
					<Skeleton className="h-5/6 w-8" />
					<Skeleton className="h-1/3 w-8" />
					<Skeleton className="h-2/3 w-8" />
				</div>
			</CardContent>
		</Card>
	);
}
