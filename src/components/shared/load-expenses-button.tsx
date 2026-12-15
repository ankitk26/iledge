import { ArrowsClockwiseIcon } from "@phosphor-icons/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/components/ui/toast";
import { loadExpenses } from "@/server-fns/load-expenses";
import { Button } from "../ui/button";

export default function LoadExpensesButton() {
	const queryClient = useQueryClient();

	const loadExpensesMutation = useMutation({
		mutationFn: () => loadExpenses(),
		onSuccess: async (result) => {
			if (!result.ok) {
				// Denied (e.g. non-admin): nothing changed, so don't invalidate
				toast.error(result.message, {
					description: "Only the account owner can sync expenses",
				});
				return;
			}
			await queryClient.invalidateQueries();
			toast.success(result.message ?? "Load successful");
		},
		onError: async () => {
			toast.error("Load unsuccessful", {
				description: "Something went wrong. Try again later",
			});
			await queryClient.invalidateQueries();
		},
	});

	return (
		<Button
			size="icon"
			variant="outline"
			onClick={() => loadExpensesMutation.mutate()}
			disabled={loadExpensesMutation.isPending}
			className="w-full lg:size-9"
		>
			{loadExpensesMutation.isPending ? (
				<ArrowsClockwiseIcon className="animate-spin" />
			) : (
				<ArrowsClockwiseIcon />
			)}
		</Button>
	);
}
