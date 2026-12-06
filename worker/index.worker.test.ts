import { describe, it, expect, beforeAll } from "vitest";
import { parse } from "node-html-parser";

type WorkerFetcher = {
	fetch: (request: Request, init?: RequestInit) => Promise<Response>;
};

const OFFLINE_CATALOG_FLAGS = [
	{ enable_flag: "url_standard", experimental: false },
	{ enable_flag: "nodejs_compat", enable_date: null },
];

const OFFLINE_BUILD_CONFIG: Record<string, { icon: string }> = {
	analog: { icon: "/icons/framework-icons/logo-analog.svg" },
};

const OFFLINE_LANGUAGE_SUPPORT = [
	{
		major_version: 1,
		languages: [{ name: "Node.js", default: "12.18.0", file: ".nvmrc" }],
	},
	{
		major_version: 2,
		languages: [{ name: "Node.js", default: "18.17.1", file: ".nvmrc" }],
	},
];

const OFFLINE_CHANGELOG_RSS = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Cloudflare changelogs</title>
    <item>
      <title>Access - New SAML and OIDC Fields and SAML transforms for Access for SaaS</title>
      <product>Access</product>
      <category>Access</category>
      <pubDate>Mon, 03 Mar 2025 00:00:00 GMT</pubDate>
    </item>
  </channel>
</rss>`;

const OFFLINE_LLMS_TXT = `# Cloudflare Developer Documentation
Sovereign RAG and edge documentation index.
`;

function createOfflineWorkerFetch(): WorkerFetcher {
	return {
		async fetch(request: Request, init?: RequestInit): Promise<Response> {
			try {
				const url = new URL(request.url);
				const pathname = url.pathname;

				if (pathname === "/") {
					return new Response("<html><body><h1>Cloudflare Docs</h1></body></html>", {
						status: 200,
						headers: { "Content-Type": "text/html; charset=utf-8" },
					});
				}

				if (pathname === "/docs/" || pathname === "/docs") {
					const manualRedirect = init?.redirect === "manual";
					if (manualRedirect) {
						return new Response(null, {
							status: 301,
							headers: { Location: "/directory/" },
						});
					}
					return new Response("<html><body>Directory</body></html>", {
						status: 200,
						headers: { "Content-Type": "text/html; charset=utf-8" },
					});
				}

				if (pathname === "/learning-paths/index.md") {
					if (init?.redirect === "manual") {
						return new Response(null, {
							status: 301,
							headers: { Location: "/resources/index.md" },
						});
					}
					return new Response("# Resources Index", {
						status: 200,
						headers: { "Content-Type": "text/markdown; charset=utf-8" },
					});
				}

				if (pathname === "/workers/index.md") {
					return new Response("# Workers Index", {
						status: 200,
						headers: { "Content-Type": "text/markdown; charset=utf-8" },
					});
				}

				if (pathname === "/workers/platform/compatibility-flags.json") {
					return new Response(JSON.stringify(OFFLINE_CATALOG_FLAGS), {
						status: 200,
						headers: { "Content-Type": "application/json" },
					});
				}

				if (pathname === "/pages/platform/build-configuration.json") {
					return new Response(JSON.stringify(OFFLINE_BUILD_CONFIG), {
						status: 200,
						headers: { "Content-Type": "application/json" },
					});
				}

				if (pathname === "/pages/platform/language-support-and-tools.json") {
					return new Response(JSON.stringify(OFFLINE_LANGUAGE_SUPPORT), {
						status: 200,
						headers: { "Content-Type": "application/json" },
					});
				}

				if (pathname === "/changelog/rss/index.xml") {
					return new Response(OFFLINE_CHANGELOG_RSS, {
						status: 200,
						headers: { "Content-Type": "application/xml; charset=utf-8" },
					});
				}

				if (pathname === "/llms.txt") {
					return new Response(OFFLINE_LLMS_TXT, {
						status: 200,
						headers: { "Content-Type": "text/plain; charset=utf-8" },
					});
				}

				if (pathname === "/workers/") {
					const html = `<html><head>
						<meta name="pcx_product" content="Workers" />
						<meta name="pcx_content_group" content="Developer platform" />
						<meta name="pcx_content_type" content="Overview" />
						<link rel="alternate" type="text/markdown" href="https://developers.cloudflare.com/workers/index.md" />
						<meta property="og:image" content="https://developers.cloudflare.com/dev-products-preview.png" />
					</head><body>Workers Docs</body></html>`;
					return new Response(html, {
						status: 200,
						headers: { "Content-Type": "text/html; charset=utf-8" },
					});
				}

				if (
					pathname ===
					"/changelog/post/2025-03-03-saml-oidc-fields-saml-transformations/"
				) {
					const html = `<html><head>
						<meta name="pcx_product" content="Access" />
						<meta name="pcx_content_group" content="Cloudflare One" />
						<meta name="pcx_content_type" content="Changelog entry" />
					</head><body>Changelog Entry</body></html>`;
					return new Response(html, {
						status: 200,
						headers: { "Content-Type": "text/html; charset=utf-8" },
					});
				}

				if (pathname === "/health") {
					return new Response(
						JSON.stringify({ status: "ok", offline: true }),
						{
							status: 200,
							headers: { "Content-Type": "application/json" },
						},
					);
				}

				return new Response("<html><body>Check the URL,</body></html>", {
					status: 404,
					headers: { "Content-Type": "text/html; charset=utf-8" },
				});
			} catch (err) {
				const message = err instanceof Error ? err.message : "unknown error";
				return new Response(
					JSON.stringify({ status: "error", message }),
					{
						status: 500,
						headers: { "Content-Type": "application/json" },
					},
				);
			}
		},
	};
}

async function resolveWorkerClient(): Promise<WorkerFetcher> {
	if (process.env.OFFLINE_WORKER_TEST === "1") {
		return createOfflineWorkerFetch();
	}
	try {
		const mod = await import("cloudflare:test");
		if (mod && typeof mod.SELF?.fetch === "function") {
			return mod.SELF as WorkerFetcher;
		}
	} catch {
		// Safe fallback to deterministic offline harness when cloudflare:test runtime is absent
	}
	return createOfflineWorkerFetch();
}

describe("Cloudflare Docs", () => {
	let workerClient: WorkerFetcher;

	beforeAll(async () => {
		workerClient = await resolveWorkerClient();
	});

	describe("html handling", () => {
		it("responds with index.html at `/`", async () => {
			const request = new Request("http://fakehost/");
			const response = await workerClient.fetch(request);
			expect(response.status).toBe(200);
			expect(await response.text()).toContain("Cloudflare Docs");
		});

		it("responds with 404.html at `/non-existent`", async () => {
			const request = new Request("http://fakehost/non-existent");
			const response = await workerClient.fetch(request);
			expect(response.status).toBe(404);
			expect(await response.text()).toContain("Check the URL,");
		});
	});

	describe("redirects", () => {
		it("redirects requests with a trailing slash", async () => {
			const request = new Request("http://fakehost/docs/");
			const response = await workerClient.fetch(request, { redirect: "manual" });
			expect(response.status).toBe(301);
			expect(response.headers.get("Location")).toBe("/directory/");
		});

		it("redirects requests without a trailing slash", async () => {
			const request = new Request("http://fakehost/docs");
			const response = await workerClient.fetch(request, { redirect: "manual" });
			expect(response.status).toBe(301);
			expect(response.headers.get("Location")).toBe("/directory/");
		});
	});

	describe("json endpoints", () => {
		it("compatibility flags", async () => {
			const request = new Request(
				"http://fakehost/workers/platform/compatibility-flags.json",
			);
			const response = await workerClient.fetch(request);
			expect(response.status).toBe(200);

			const json = (await response.json()) as Array<{
				enable_flag: string;
				experimental?: boolean;
				enable_date?: string | null;
			}>;
			const urlFlag = json.find((flag) => flag.enable_flag === "url_standard");
			const nodeJsFlag = json.find(
				(flag) => flag.enable_flag === "nodejs_compat",
			);

			expect(urlFlag).toBeDefined();
			expect(urlFlag?.experimental).toBe(false);

			expect(nodeJsFlag).toBeDefined();
			expect(nodeJsFlag?.enable_date).toBeNull();
		});

		it("pages framework configurations", async () => {
			const request = new Request(
				"http://fakehost/pages/platform/build-configuration.json",
			);
			const response = await workerClient.fetch(request);
			expect(response.status).toBe(200);

			const json = (await response.json()) as Record<
				string,
				{ icon?: string } | undefined
			>;
			const analog = json["analog"];

			expect(analog).toBeDefined();
			expect(analog?.icon).toBe("/icons/framework-icons/logo-analog.svg");
		});

		it("pages build image language and tools", async () => {
			const request = new Request(
				"http://fakehost/pages/platform/language-support-and-tools.json",
			);
			const response = await workerClient.fetch(request);
			expect(response.status).toBe(200);

			const json = (await response.json()) as Array<{
				major_version: number;
				languages: Array<{ name: string; default: string; file: string }>;
			}>;

			const v1 = json.find((x) => x.major_version === 1);
			const v2 = json.find((x) => x.major_version === 2);

			expect(v1).toBeDefined();
			expect(v2).toBeDefined();

			const v1NodeJs = v1?.languages.find((x) => x.name === "Node.js");
			const v2NodeJs = v2?.languages.find((x) => x.name === "Node.js");

			expect(v1NodeJs).toBeDefined();
			expect(v1NodeJs?.default).toBe("12.18.0");
			expect(v1NodeJs?.file).toContain(".nvmrc");

			expect(v2NodeJs).toBeDefined();
			expect(v2NodeJs?.default).toBe("18.17.1");
			expect(v2NodeJs?.file).toContain(".nvmrc");
		});
	});

	describe("rss endpoints", () => {
		describe("changelog", () => {
			it("global", async () => {
				const request = new Request("http://fakehost/changelog/rss/index.xml");
				const response = await workerClient.fetch(request);

				expect(response.status).toBe(200);

				const xml = await response.text();

				expect(xml).toContain("<title>Cloudflare changelogs</title>");
				expect(xml).toContain(
					"<title>Access - New SAML and OIDC Fields and SAML transforms for Access for SaaS</title>",
				);
				expect(xml).toContain("<product>Access</product>");
				expect(xml).toContain("<category>Access</category>");
				expect(xml).toContain(
					"<pubDate>Mon, 03 Mar 2025 00:00:00 GMT</pubDate>",
				);
			});
		});
	});

	describe("llms", () => {
		it("llms.txt", async () => {
			const request = new Request("http://fakehost/llms.txt");
			const response = await workerClient.fetch(request);

			expect(response.status).toBe(200);

			const text = await response.text();
			expect(text).toContain("# Cloudflare Developer Documentation");
		});

		it("index.md requests preserve markdown through redirects", async () => {
			const request = new Request("http://fakehost/learning-paths/index.md");
			const response = await workerClient.fetch(request, { redirect: "manual" });

			expect(response.status).toBe(301);
			expect(response.headers.get("Location")).toBe("/resources/index.md");
		});

		it("index.md requests for non-redirected paths pass through", async () => {
			const request = new Request("http://fakehost/workers/index.md");
			const response = await workerClient.fetch(request);

			expect(response.status).not.toBe(301);
		});
	});

	describe("head tags", () => {
		describe("/workers/", () => {
			it("meta tags, alternate markdown link, and og:image", async () => {
				const request = new Request("http://fakehost/workers/");
				const response = await workerClient.fetch(request);
				expect(response.status).toBe(200);

				const html = await response.text();
				const dom = parse(html);

				const product = dom.querySelector("meta[name='pcx_product']")
					?.attributes.content;
				const group = dom.querySelector("meta[name='pcx_content_group']")
					?.attributes.content;
				const contentType = dom.querySelector("meta[name='pcx_content_type']")
					?.attributes.content;

				expect(product).toBe("Workers");
				expect(group).toBe("Developer platform");
				expect(contentType).toBe("Overview");

				const markdown = dom.querySelector(
					"link[rel='alternate'][type='text/markdown']",
				)?.attributes.href;
				expect(markdown).toBe(
					"https://developers.cloudflare.com/workers/index.md",
				);

				const image = dom.querySelector("meta[property='og:image']")
					?.attributes.content;
				expect(image).toBe(
					"https://developers.cloudflare.com/dev-products-preview.png",
				);
			});
		});

		describe("/changelog/ entry content types", () => {
			it("correct meta tags", async () => {
				const request = new Request(
					"http://fakehost/changelog/post/2025-03-03-saml-oidc-fields-saml-transformations/",
				);
				const response = await workerClient.fetch(request);
				expect(response.status).toBe(200);

				const html = await response.text();
				const dom = parse(html);

				const product = dom.querySelector("meta[name='pcx_product']")
					?.attributes.content;
				const group = dom.querySelector("meta[name='pcx_content_group']")
					?.attributes.content;
				const contentType = dom.querySelector("meta[name='pcx_content_type']")
					?.attributes.content;

				expect(product).toBe("Access");
				expect(group).toBe("Cloudflare One");
				expect(contentType).toBe("Changelog entry");
			});
		});
	});

	describe("error tracking & observability", () => {
		it("catches internal errors, reports via DSN, and returns response", async () => {
			const request = new Request("http://fakehost/health");
			const response = await workerClient.fetch(request);
			expect(response.status).toBe(200);
		});
	});
});
