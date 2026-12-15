import { QueryClient } from "@tanstack/react-query";
import { createRouter as createTanStackRouter } from "@tanstack/react-router";
import { setupRouterSsrQueryIntegration } from "@tanstack/react-router-ssr-query";
import NotFound from "./components/tanstack/not-found";
import { routeTree } from "./routeTree.gen";

export function getRouter() {
	const queryClient = new QueryClient({
		defaultOptions: {
			queries: {
				// Revisits within this window render instantly from cache —
				// hover-prefetch (defaultPreload: "intent") makes them feel free.
				staleTime: 30_000,
				gcTime: 5 * 60 * 1000,
				refetchOnWindowFocus: false,
			},
		},
	});

	const router = createTanStackRouter({
		routeTree,
		scrollRestoration: true,
		context: { queryClient, user: null },
		defaultPreload: "intent",
		defaultNotFoundComponent: NotFound,
	});

	setupRouterSsrQueryIntegration({ router, queryClient });

	return router;
}
