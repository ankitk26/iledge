import { Link } from "@tanstack/react-router";
import React from "react";
import { formatAmount } from "@/lib/format-amount";
import type { PayeeTotalsRow } from "@/server-fns/get-payee-totals";
import { Separator } from "../ui/separator";
import HighlightedText from "./highlighted-text";

interface Props {
	payee: PayeeTotalsRow;
}

export default function TablePayeeRow({ payee }: Props) {
	return (
		<React.Fragment key={payee.id}>
			<div className="flex flex-col px-4 lg:flex-row lg:items-center lg:justify-between">
				<div className="flex flex-col">
					<span>
						<HighlightedText text={payee.name} />
					</span>
					<Link
						to="/payees/$payeeId"
						params={{
							payeeId: payee.id.toString(),
						}}
						className="text-sm text-muted-foreground"
					>
						<HighlightedText text={payee.upi_id} />
					</Link>
				</div>
				<div className="mt-4 lg:mt-0">{formatAmount(payee.amount)}</div>
			</div>
			<Separator />
		</React.Fragment>
	);
}
