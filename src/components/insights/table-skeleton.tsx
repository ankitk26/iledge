import { Card } from "../ui/card";
import { Separator } from "../ui/separator";
import { Skeleton } from "../ui/skeleton";

export default function TableSkeleton() {
	return (
		<Card className="px-4">
			<div className="flex flex-col items-start gap-6 pt-(--card-spacing) lg:flex-row">
				<Skeleton className="h-9 w-full" />
			</div>

			<div className="mt-6 flex items-center justify-between">
				<Skeleton className="h-3 w-12" />
				<Skeleton className="h-3 w-16" />
			</div>

			{Array.from({ length: 5 }).map((_, index) => (
				<div key={index + "payee-item-skeleton"}>
					<div className="flex flex-col px-4 py-1 lg:flex-row lg:items-center lg:justify-between">
						<div className="flex flex-col">
							<Skeleton className="h-4 w-24" />
							<Skeleton className="mt-1 h-3 w-32" />
						</div>
						<Skeleton className="mt-4 h-4 w-16 lg:mt-0" />
					</div>
					<Separator />
				</div>
			))}

			<div className="mt-4 flex items-center justify-between pb-(--card-spacing)">
				<Skeleton className="h-3 w-10" />
				<Skeleton className="h-3 w-24" />
			</div>
		</Card>
	);
}
