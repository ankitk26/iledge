import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";

export default defineConfig({
	resolve: {
		tsconfigPaths: true,
	},
	plugins: [
		tailwindcss(),
		nitro({
			routeRules: {
				"/**": {
					headers: {
						// Basic browser-enforced hardening. CSP allows the inline
						// style/script tags TanStack Start SSR emits and GitHub
						// avatars in <img>.
						"Content-Security-Policy":
							"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
						"X-Content-Type-Options": "nosniff",
						"X-Frame-Options": "DENY",
						"Referrer-Policy": "strict-origin-when-cross-origin",
						"Permissions-Policy": "camera=(), microphone=(), geolocation=()",
						"Strict-Transport-Security":
							"max-age=31536000; includeSubDomains",
					},
				},
			},
		}),
		tanstackStart(),
		viteReact(),
	],
});
