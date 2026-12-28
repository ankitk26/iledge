import { ListIcon } from "@phosphor-icons/react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Suspense, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { Button } from "../ui/button";
import { Sheet, SheetContent, SheetTrigger } from "../ui/sheet";
import { Skeleton } from "../ui/skeleton";
import LoadExpensesButton from "./load-expenses-button";
import SheetUser from "./sheet-user";
import ThemeToggle from "./theme-toggle";

export default function HeaderSheetMenu() {
	const [isSheetOpen, setIsSheetOpen] = useState(false);

	const navigate = useNavigate();

	return (
		<Sheet open={isSheetOpen} onOpenChange={setIsSheetOpen}>
			<SheetTrigger
				render={
					<Button size="icon" className="lg:hidden">
						<ListIcon />
					</Button>
				}
			/>
			<SheetContent>
				<div className="grid gap-6 p-4">
					<Link
						to="/expenses"
						className="hover:text-foreground/70 hover:underline"
						onClick={() => setIsSheetOpen(false)}
					>
						Expenses
					</Link>
					<Link
						to="/insights"
						className="hover:text-foreground/70 hover:underline"
						onClick={() => setIsSheetOpen(false)}
					>
						Insights
					</Link>
					<Link
						to="/admin"
						className="hover:text-foreground/70 hover:underline"
						onClick={() => setIsSheetOpen(false)}
					>
						Admin
					</Link>
					<Link
						to="/search"
						className="hover:text-foreground/70 hover:underline"
						onClick={() => setIsSheetOpen(false)}
					>
						Search
					</Link>
					<div className="flex gap-2">
						<LoadExpensesButton className="size-9" />
						<ThemeToggle className="size-9" />
					</div>
					<Suspense fallback={<Skeleton className="size-4 rounded-none" />}>
						<SheetUser />
					</Suspense>
					<Button
						onClick={async () => {
							await authClient.signOut();
							await navigate({ to: "/login" });
						}}
					>
						Log out
					</Button>
				</div>
			</SheetContent>
		</Sheet>
	);
}
