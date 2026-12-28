import { MoonIcon, SunIcon } from "@phosphor-icons/react";
import { cn } from "cn";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";

export default function ThemeToggler({ className }: { className?: string }) {
	const { theme, setTheme } = useTheme();

	return (
		<Button
			className={cn(
				"relative w-full group-data-[collapsible=icon]:opacity-0 lg:size-9",
				className,
			)}
			onClick={() => {
				if (theme === "light") {
					setTheme("dark");
				} else {
					setTheme("light");
				}
			}}
			size="icon"
			variant="outline"
		>
			<SunIcon className="absolute h-[1.2rem] w-[1.2rem] scale-100 rotate-0 transition-all dark:scale-0 dark:-rotate-90" />
			<MoonIcon className="absolute h-[1.2rem] w-[1.2rem] scale-0 rotate-90 transition-all dark:scale-100 dark:rotate-0" />
			<span className="sr-only">Toggle theme</span>
		</Button>
	);
}
