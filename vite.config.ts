// vp migrate: merged .oxlintrc.json (774f2c7225a2776878ff461531fdcd80).
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";
import { lazyPlugins } from "vite-plus";

export default defineConfig({
	fmt: {
		ignorePatterns: [
			"dev/*",
			"src/routeTree.gen.ts",
			// drizzle-kit generated output — never reformat or lint it
			"src/db/migrations",
			"bun.lock",
		],
		printWidth: 80,
		useTabs: true,
		tabWidth: 2,
		sortImports: {
			newlinesBetween: false,
		},
		sortTailwindcss: {
			stylesheet: "./src/styles.css",
			functions: ["clsx", "cn"],
		},
	},
	lint: {
		categories: {},
		rules: {
			"vite-plus/prefer-vite-plus-imports": "error",
			"vite-plus/vitest-matcher-types": "error",
		},
		ignorePatterns: ["src/routeTree.gen.ts", "src/db/migrations"],
		options: {
			typeAware: true,
			typeCheck: true,
		},
		jsPlugins: [
			{
				name: "vite-plus",
				specifier: "vite-plus/oxlint-plugin",
			},
		],
	},
	resolve: {
		tsconfigPaths: true,
	},
	plugins: lazyPlugins(() => [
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
						"Strict-Transport-Security": "max-age=31536000; includeSubDomains",
					},
				},
			},
		}),
		tanstackStart(),
		viteReact(),
	]),
});
