export interface CloudflareRequest {
  env: {
    HYPERDRIVE?: { connectionString: string };
    AI?: { run(model: string, input: object, options?: { signal?: AbortSignal }): Promise<unknown> };
  };
  ctx: object;
}

/** The current Cloudflare request, or undefined when running on Node.js. OpenNext keeps it under this symbol. */
export function cloudflareRequest(): CloudflareRequest | undefined {
  return (globalThis as Record<symbol, unknown>)[Symbol.for("__cloudflare-context__")] as CloudflareRequest | undefined;
}
