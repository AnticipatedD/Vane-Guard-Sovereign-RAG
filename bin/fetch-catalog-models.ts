/**
 * Imports model data from the Unified Catalog and saves as JSON files.
 *
 * Usage:
 *   Option 1: Import from a local JSON file (exported from dashboard)
 *     npx tsx bin/fetch-catalog-models.ts --file catalog-export.json
 *
 *   Option 2: Fetch from API
 *     CLOUDFLARE_API_TOKEN=xxx CLOUDFLARE_ACCOUNT_ID=yyy npx tsx bin/fetch-catalog-models.ts
 *
 *   Option 3: Offline / cached fallback mode
 *     npx tsx bin/fetch-catalog-models.ts --offline
 */

import fs from "node:fs";
import path from "node:path";

export interface CatalogModel {
	model_id: string;
	provider_id: string | null;
	name: string;
	description: string;
	task: string;
	tags: string[];
	context_length: number | null;
	max_output_tokens: number | null;
	supports_async: boolean;
	examples: Array<{
		name: string;
		description?: string;
		input: Record<string, unknown>;
		output: Record<string, unknown>;
	}>;
	default_example?: {
		input?: Record<string, unknown>;
		output?: Record<string, unknown>;
	};
	code_snippets?: Array<{
		label: string;
		code: string;
	}>;
	schema?: {
		input?: Record<string, unknown>;
		output?: Record<string, unknown>;
	};
	metadata: Record<string, unknown>;
	external_info: string | null;
	terms: string | null;
	cover_image_url: string | null;
	schema_version: string | null;
	private?: boolean;
	created_at?: string;
	updated_at?: string;
	pricing?: Record<string, unknown>;
}

export interface CatalogListResponse {
	success: boolean;
	result: CatalogModel[];
	result_info?: {
		count: number;
		page: number;
		per_page: number;
		total_count: number;
	};
	errors?: Array<{ message: string }>;
}

export interface CatalogDetailResponse {
	success: boolean;
	result: CatalogModel;
	errors?: Array<{ message: string }>;
}

export interface FetchCatalogOptions {
	argv?: string[];
	env?: Record<string, string | undefined>;
	outputDir?: string;
	apiBaseUrl?: string;
	fetchImpl?: typeof fetch;
}

const DEFAULT_API_BASE_URL = "https://api.cloudflare.com";
const PER_PAGE = 100;
const CONCURRENCY = 5;

const CREDENTIAL_QUERY_PARAMS = [
	"X-Tos-Credential",
	"X-Tos-Signature",
	"X-Amz-Credential",
	"X-Amz-Signature",
	"X-Amz-Security-Token",
	"X-Goog-Credential",
	"X-Goog-Signature",
	"Signature",
	"_jwt",
];

const CREDENTIAL_QUERY_PATTERN = new RegExp(
	`[?&](${CREDENTIAL_QUERY_PARAMS.join("|")})=`,
	"i",
);

function resolveOutputDir(
	env: Record<string, string | undefined>,
	overrideDir?: string,
): string {
	if (overrideDir && overrideDir.trim()) {
		return overrideDir.trim();
	}
	if (env.CATALOG_OUTPUT_DIR && env.CATALOG_OUTPUT_DIR.trim()) {
		return env.CATALOG_OUTPUT_DIR.trim();
	}
	return path.join(process.cwd(), "src/content/catalog-models");
}

function resolveApiBaseUrl(
	env: Record<string, string | undefined>,
	overrideBaseUrl?: string,
): string {
	const raw = overrideBaseUrl || env.CF_API_BASE_URL || DEFAULT_API_BASE_URL;
	return raw.replace(/\/+$/, "");
}

function getPlannedDeprecationDate(model: CatalogModel): string | undefined {
	const metadata = model.metadata as Record<string, unknown> | undefined;
	const value = metadata?.planned_deprecation_date;
	return typeof value === "string" ? value : undefined;
}

function isDeprecated(model: CatalogModel): boolean {
	const plannedDeprecationDate = getPlannedDeprecationDate(model);
	if (!plannedDeprecationDate) {
		return false;
	}
	const timestamp = new Date(plannedDeprecationDate).getTime();
	return !Number.isNaN(timestamp) && Date.now() > timestamp;
}

function parseArgs(argv: string[]): { file?: string; offline: boolean } {
	const fileIndex = argv.indexOf("--file");
	const file =
		fileIndex !== -1 && argv[fileIndex + 1] ? argv[fileIndex + 1] : undefined;
	const offline = argv.includes("--soft") || argv.includes("--offline");
	return { file, offline };
}

export async function loadFromFile(filePath: string): Promise<CatalogModel[]> {
	console.log(`Loading models from file: ${filePath}`);

	if (!fs.existsSync(filePath)) {
		throw new Error(`File not found: ${filePath}`);
	}

	const content = fs.readFileSync(filePath, "utf-8");
	const data = JSON.parse(content) as CatalogListResponse | CatalogModel[];

	let models: CatalogModel[];
	if (Array.isArray(data)) {
		models = data;
	} else if (data && Array.isArray(data.result)) {
		models = data.result;
	} else {
		throw new Error(
			"Unrecognized file format. Expected array or API response with 'result' field.",
		);
	}

	const publicModels = models.filter((m) => !m.private);
	const activeModels = publicModels.filter((m) => !isDeprecated(m));
	const skippedPrivate = models.length - publicModels.length;
	const skippedDeprecated = publicModels.length - activeModels.length;
	const skippedNotes = [
		skippedPrivate > 0 ? `${skippedPrivate} private skipped` : null,
		skippedDeprecated > 0 ? `${skippedDeprecated} deprecated skipped` : null,
	]
		.filter(Boolean)
		.join(", ");

	console.log(
		`  Loaded ${models.length} models${skippedNotes ? ` (${skippedNotes})` : ""}`,
	);
	return activeModels;
}

function getApiHeaders(token: string): Record<string, string> {
	return {
		Authorization: `Bearer ${token}`,
		"Content-Type": "application/json",
	};
}

export async function fetchModelList(
	accountId: string,
	token: string,
	apiBaseUrl: string = DEFAULT_API_BASE_URL,
	fetchImpl: typeof fetch = fetch,
): Promise<string[]> {
	const modelIds: string[] = [];
	let page = 1;
	let hasMore = true;

	console.log("Fetching model list from Unified Catalog API...");
	console.log(`  Base URL: ${apiBaseUrl}`);

	while (hasMore) {
		const url = `${apiBaseUrl}/client/v4/accounts/${accountId}/ai/catalog/models?page=${page}&per_page=${PER_PAGE}`;
		const response = await fetchImpl(url, {
			headers: getApiHeaders(token),
		});

		if (!response.ok) {
			const text = await response.text().catch(() => "");
			throw new Error(
				`API request failed: ${response.status} ${response.statusText}${text ? ` - ${text}` : ""}`,
			);
		}

		const data = (await response.json()) as CatalogListResponse;
		if (!data.success) {
			throw new Error(
				`API returned error: ${JSON.stringify(data.errors ?? [])}`,
			);
		}

		let skippedPrivate = 0;
		for (const model of data.result ?? []) {
			if (model.private) {
				skippedPrivate++;
				continue;
			}
			modelIds.push(model.model_id);
		}

		const count = data.result_info?.count ?? modelIds.length;
		const totalCount = data.result_info?.total_count ?? modelIds.length;
		const privateNote =
			skippedPrivate > 0 ? ` (${skippedPrivate} private skipped)` : "";
		console.log(
			`  Page ${page}: ${count} models (${modelIds.length}/${totalCount})${privateNote}`,
		);

		hasMore = modelIds.length < totalCount;
		page++;
	}

	return modelIds;
}

export async function fetchModelDetail(
	accountId: string,
	token: string,
	modelId: string,
	apiBaseUrl: string = DEFAULT_API_BASE_URL,
	fetchImpl: typeof fetch = fetch,
): Promise<CatalogModel | null> {
	try {
		const encoded = encodeURIComponent(modelId);
		const url = `${apiBaseUrl}/client/v4/accounts/${accountId}/ai/catalog/models/${encoded}`;
		const response = await fetchImpl(url, {
			headers: getApiHeaders(token),
		});

		if (!response.ok) {
			console.error(`  Failed to fetch ${modelId}: ${response.status}`);
			return null;
		}

		const data = (await response.json()) as CatalogDetailResponse;
		if (!data.success || !data.result) {
			console.error(`  Error fetching ${modelId}:`, data.errors);
			return null;
		}

		return data.result;
	} catch (err) {
		console.error(`  Network error fetching ${modelId}:`, err);
		return null;
	}
}

export async function fetchFromApi(
	options: FetchCatalogOptions = {},
): Promise<CatalogModel[]> {
	const env = options.env ?? process.env;
	const apiToken = env.CLOUDFLARE_API_TOKEN;
	const accountId = env.CLOUDFLARE_ACCOUNT_ID;
	const apiBaseUrl = resolveApiBaseUrl(env, options.apiBaseUrl);
	const fetchImpl = options.fetchImpl ?? fetch;

	if (!apiToken || !accountId) {
		throw new Error(
			"CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID environment variables are required",
		);
	}

	const modelIds = await fetchModelList(
		accountId,
		apiToken,
		apiBaseUrl,
		fetchImpl,
	);
	console.log(
		`\nFetching ${modelIds.length} model details (concurrency: ${CONCURRENCY})...`,
	);

	const models: CatalogModel[] = [];
	const failed: string[] = [];

	for (let i = 0; i < modelIds.length; i += CONCURRENCY) {
		const batch = modelIds.slice(i, i + CONCURRENCY);
		const results = await Promise.all(
			batch.map((id) =>
				fetchModelDetail(accountId, apiToken, id, apiBaseUrl, fetchImpl),
			),
		);

		for (let j = 0; j < results.length; j++) {
			const result = results[j];
			if (result) {
				models.push(result);
			} else {
				failed.push(batch[j]);
			}
		}

		const fetched = Math.min(i + CONCURRENCY, modelIds.length);
		process.stdout.write(`\r  ${fetched}/${modelIds.length} models fetched`);
	}

	console.log();

	if (failed.length > 0) {
		console.log(`  Failed: ${failed.length} models`);
		for (const id of failed) {
			console.log(`    - ${id}`);
		}
	}

	return models;
}

export function redactCredentialUrls<T>(value: T): T {
	if (typeof value === "string") {
		if (value.startsWith("http") && CREDENTIAL_QUERY_PATTERN.test(value)) {
			const queryIndex = value.indexOf("?");
			return (queryIndex === -1 ? value : value.slice(0, queryIndex)) as T;
		}
		return value;
	}
	if (Array.isArray(value)) {
		return value.map((item) => redactCredentialUrls(item)) as T;
	}
	if (value !== null && typeof value === "object") {
		const out: Record<string, unknown> = {};
		for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
			out[k] = redactCredentialUrls(v);
		}
		return out as T;
	}
	return value;
}

function stringifyAsciiSafe(value: unknown, indent: string): string {
	return JSON.stringify(value, null, indent).replace(
		/[\u0080-\uffff]/g,
		(c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"),
	);
}

export function getModelFileName(modelId: string): string {
	const parts = modelId.split("/");
	if (parts.length >= 3) {
		return parts[2];
	}
	return modelId.replace(/[@/]/g, "-").replace(/^-+/, "");
}

export function writeModels(
	models: CatalogModel[],
	outputDir: string = resolveOutputDir(process.env),
): number {
	if (!fs.existsSync(outputDir)) {
		fs.mkdirSync(outputDir, { recursive: true });
	}

	const existingFiles = fs.readdirSync(outputDir);
	for (const file of existingFiles) {
		if (file !== ".gitkeep") {
			fs.unlinkSync(path.join(outputDir, file));
		}
	}

	let written = 0;
	const skipped: string[] = [];
	const skippedDeprecated: string[] = [];

	for (const model of models) {
		if (model.private) {
			skipped.push(model.model_id);
			continue;
		}

		if (isDeprecated(model)) {
			skippedDeprecated.push(model.model_id);
			continue;
		}

		const sanitized: CatalogModel = {
			...model,
			name: typeof model.name === "string" ? model.name.trim() : "",
			description:
				typeof model.description === "string" ? model.description.trim() : "",
		};
		delete sanitized.pricing;

		const redacted = redactCredentialUrls(sanitized);
		const fileName = getModelFileName(model.model_id);
		const filePath = path.join(outputDir, `${fileName}.json`);

		fs.writeFileSync(
			filePath,
			stringifyAsciiSafe(redacted, "\t") + "\n",
			"utf-8",
		);
		written++;
	}

	console.log(`\nDone!`);
	console.log(`  Written: ${written} models`);
	if (skipped.length > 0) {
		console.log(`  Skipped (private): ${skipped.length}`);
	}
	if (skippedDeprecated.length > 0) {
		console.log(`  Skipped (deprecated): ${skippedDeprecated.length}`);
	}
	console.log(`  Output: ${outputDir}`);
	return written;
}

export async function runCatalogImport(
	options: FetchCatalogOptions = {},
): Promise<number> {
	const argv = options.argv ?? process.argv.slice(2);
	const env = options.env ?? process.env;
	const outputDir = resolveOutputDir(env, options.outputDir);
	const args = parseArgs(argv);

	let models: CatalogModel[] = [];

	if (args.file) {
		models = await loadFromFile(args.file);
	} else if (!env.CLOUDFLARE_API_TOKEN || !env.CLOUDFLARE_ACCOUNT_ID) {
		const hasCachedModels =
			fs.existsSync(outputDir) &&
			fs.readdirSync(outputDir).some((entry) => entry !== ".gitkeep");
		if (args.offline || hasCachedModels) {
			console.log(
				"Notice: Cloudflare API credentials not found, but offline/soft mode is active or cached models exist. Skipping catalog fetch.",
			);
			return 0;
		}
		throw new Error(
			"CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID environment variables are required. Use --file or --offline for local/offline runs.",
		);
	} else {
		models = await fetchFromApi({ ...options, env });
	}

	if (models.length > 0) {
		return writeModels(models, outputDir);
	}
	return 0;
}

const isDirectExecution =
	typeof process !== "undefined" &&
	Array.isArray(process.argv) &&
	process.argv[1]?.endsWith("fetch-catalog-models.ts");

if (isDirectExecution) {
	runCatalogImport().catch((err) => {
		console.error("Unexpected error:", err instanceof Error ? err.message : err);
		process.exit(1);
	});
}
