import { PencilSimpleIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import type { PayeeRow } from "@/server-fns/get-payees";
import { useAdminStore } from "@/store/use-admin-store";
import { useDialogStore } from "@/store/use-dialog-store";
import { Avatar, AvatarFallback } from "../ui/avatar";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Card, CardContent } from "../ui/card";

interface Props {
	payee: PayeeRow;
}

export default function PayeeItem({ payee }: Props) {
	const openDialog = useDialogStore((store) => store.openDialog);
	const setSelectedPayeeId = useAdminStore((store) => store.setSelectedPayeeId);
	const setSelectedCategoryId = useAdminStore(
		(store) => store.setSelectedCategoryId,
	);
	const setDefaultCategoryId = useAdminStore(
		(store) => store.setDefaultCategoryId,
	);

	const avatarFallbackValue = payee.payeeName
		.split(" ")
		.map((word, index) => (index < 2 ? word.charAt(0).toUpperCase() : ""))
		.join("");

	return (
		<Card>
			<CardContent className="flex items-center justify-between gap-4 px-4">
				<div className="flex min-w-0 flex-1 items-center gap-4">
					<Avatar className="hidden size-12 lg:inline">
						<AvatarFallback>{avatarFallbackValue}</AvatarFallback>
					</Avatar>

					<div className="flex min-w-0 flex-col items-start gap-1">
						<p className="max-w-full min-w-0 truncate text-sm">
							{payee.payeeName}
						</p>
						<Link
							to="/payees/$payeeId"
							params={{ payeeId: payee.payeeId.toString() }}
							className="max-w-full min-w-0 truncate text-sm text-muted-foreground"
						>
							{payee.payeeUpiId}
						</Link>
						<Badge
							variant="outline"
							className="inline-flex max-w-full lg:hidden lg:py-1.5"
						>
							<span className="truncate">{payee.categoryDescription}</span>
						</Badge>
					</div>
				</div>

				<div className="flex items-center gap-4">
					<Badge variant="outline" className="hidden lg:inline-flex lg:py-1.5">
						{payee.categoryDescription}
					</Badge>
					<Button
						size="icon"
						aria-label={`Edit category for ${payee.payeeName}`}
						onClick={() => {
							setSelectedPayeeId(payee.payeeId);
							setSelectedCategoryId(payee.categoryId);
							setDefaultCategoryId(payee.categoryId);
							openDialog();
						}}
					>
						<PencilSimpleIcon />
					</Button>
				</div>
			</CardContent>
		</Card>
	);
}
