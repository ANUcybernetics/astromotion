/** Types for `astro-server.mjs`; the documentation is in that file. */

export function freePort(): Promise<number>;
export function startAstroServer(
  command: "dev" | "preview",
  options: { root: string; port?: number },
): Promise<{ port: number; stop: () => Promise<void> }>;
