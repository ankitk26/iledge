import { Card, CardContent, CardHeader } from "../ui/card";
import { Skeleton } from "../ui/skeleton";

export default function MonthlyExpensesChartSkeleton() {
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
