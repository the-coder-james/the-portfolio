// Starts `astro dev`, renders both pages, and fails on an error page or an
// [ERROR] in the dev server's log. The rest of `npm test` runs against the
// production build, where Vite bundles and converts CommonJS; the dev server
// renders differently (phase 6: a CommonJS shim bundled for SSR threw
// "module is not defined" in dev only, and no build test could see it).
import { spawn } from "node:child_process";

const PORT = 4398;
const BASE = `http://localhost:${PORT}/the-portfolio/`;
const dev = spawn("npx", ["astro", "dev", "--port", String(PORT)], { stdio: ["ignore", "pipe", "pipe"] });
let log = "";
dev.stdout.on("data", (d) => (log += d));
dev.stderr.on("data", (d) => (log += d));

const stop = (code, msg) => {
  dev.kill();
  if (msg) console[code ? "error" : "log"](msg);
  process.exit(code);
};

const deadline = Date.now() + 60_000;
while (!log.includes(`localhost:${PORT}`) && Date.now() < deadline) await new Promise((r) => setTimeout(r, 250));
if (!log.includes(`localhost:${PORT}`)) stop(1, `astro dev did not start:\n${log}`);

const failures = [];
for (const path of ["", "ja/"]) {
  const res = await fetch(BASE + path).catch((e) => ({ ok: false, status: String(e) }));
  const html = res.ok ? await res.text() : "";
  if (!res.ok || !html.includes('id="main"')) failures.push(`${path || "/"}: ${res.status}`);
}
if (/\[ERROR\]/.test(log)) failures.push(`dev server log:\n${log.split("\n").filter((l) => /ERROR/.test(l)).join("\n")}`);
stop(failures.length ? 1 : 0, failures.length ? `check:dev failed\n${failures.join("\n")}` : "check:dev: both pages render in dev");
