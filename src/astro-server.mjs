// The Astro server `astromotion-check` (dev) and `astromotion-pdf` (preview)
// run for themselves, in-process through Astro's programmatic API.
//
// A site's own `astro dev` usually holds 4321, and Vite answers a taken port
// by moving to the next free one, so a bin that assumed its port could end up
// driving the site's server instead of its own. Each bin therefore asks the OS
// for a free port unless given one, and starts its server with Vite's
// `strictPort`, which the Astro CLI has no flag for: a taken port is then an
// error rather than a move. The programmatic API reads and writes no lock file,
// so the site's servers and `astro dev stop` never see this one.
//
// Plain JavaScript, like the bins that import it: Node won't strip types from
// files under node_modules.

import { createServer } from "node:net";

/** @returns {Promise<number>} a port the OS reports free */
export async function freePort() {
  const probe = createServer();
  await new Promise((ok, fail) => probe.once("error", fail).listen(0, ok));
  const { port } = probe.address();
  await new Promise((ok) => probe.close(ok));
  return port;
}

/**
 * Start a silent `astro dev` or `astro preview` for the site at `root`.
 *
 * @param {"dev" | "preview"} command
 * @param {{ root: string, port?: number }} options with no port, a free one
 * @returns {Promise<{ port: number, stop: () => Promise<void> }>}
 */
export async function startAstroServer(command, { root, port }) {
  const astro = await import("astro");
  const listenPort = port ?? (await freePort());
  const server = await astro[command]({
    root,
    logLevel: "silent",
    devToolbar: { enabled: false },
    server: { port: listenPort },
    vite: { [command === "dev" ? "server" : "preview"]: { strictPort: true } },
  });
  return { port: listenPort, stop: () => server.stop() };
}
