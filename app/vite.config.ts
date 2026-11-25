import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const APP_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(APP_DIR, "..");

const ALLOWED_ROOT_FILES = new Set(["manifest.json", "README.md"]);
const ALLOWED_TOP_DIRS = new Set(["tracks", "tactics", "schemas"]);
const EDITABLE_EXT = /\.(json|md|lean)$/i;

function isSafeRepoPath(rel: string): boolean {
  if (!rel || rel.startsWith("/") || rel.includes("\\") || rel.includes("..")) return false;
  if (ALLOWED_ROOT_FILES.has(rel)) return true;
  const top = rel.split("/")[0];
  return ALLOWED_TOP_DIRS.has(top) && EDITABLE_EXT.test(rel);
}

function collectContentFiles(): Record<string, string> {
  const files: Record<string, string> = {};
  for (const name of ALLOWED_ROOT_FILES) {
    const full = path.join(REPO_ROOT, name);
    if (fs.existsSync(full)) files[name] = fs.readFileSync(full, "utf8");
  }
  const walk = (dirRel: string) => {
    const fullDir = path.join(REPO_ROOT, dirRel);
    if (!fs.existsSync(fullDir)) return;
    for (const entry of fs.readdirSync(fullDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const nextRel = `${dirRel}/${entry.name}`;
      if (entry.isDirectory()) {
        walk(nextRel);
      } else if (entry.isFile() && EDITABLE_EXT.test(entry.name)) {
        files[nextRel] = fs.readFileSync(path.join(REPO_ROOT, nextRel), "utf8");
      }
    }
  };
  for (const dir of ALLOWED_TOP_DIRS) walk(dir);
  return files;
}

function readJsonBody(req: import("node:http").IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 5 * 1024 * 1024) reject(new Error("Payload too large"));
    });
    req.on("end", () => {
      try {
        resolve(raw ? (JSON.parse(raw) as Record<string, unknown>) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });
}

/**
 * Provides:
 * 1. `virtual:codemaths-leango-snapshot` — static snapshot of all content JSON/MD files (for production builds).
 * 2. Local dev middleware `/api/files`, `/api/file`, `/api/validate` — reads/writes real files in codemaths-leango on disk.
 */
function contentRepoPlugin(): Plugin {
  const VIRTUAL_ID = "virtual:codemaths-leango-snapshot";
  const RESOLVED_ID = "\0" + VIRTUAL_ID;

  return {
    name: "codemaths-leango-content-fs",
    resolveId(id) {
      if (id === VIRTUAL_ID) return RESOLVED_ID;
      return null;
    },
    load(id) {
      if (id === RESOLVED_ID) {
        return `export const INITIAL_FILES = ${JSON.stringify(collectContentFiles())};`;
      }
      return null;
    },
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = req.url?.split("?")[0] || "";
        if (!url.startsWith("/api/")) return next();

        res.setHeader("Content-Type", "application/json; charset=utf-8");

        try {
          if (req.method === "GET" && url === "/api/files") {
            res.end(JSON.stringify({ mode: "disk", files: collectContentFiles() }));
            return;
          }

          if (req.method === "PUT" && url === "/api/file") {
            const body = await readJsonBody(req);
            const rel = typeof body.path === "string" ? body.path.trim() : "";
            const content = typeof body.content === "string" ? body.content : "";
            if (!isSafeRepoPath(rel)) {
              res.statusCode = 400;
              res.end(JSON.stringify({ error: `Path "${rel}" must be manifest.json, README.md, or inside tracks/, tactics/, schemas/ (.json/.md/.lean).` }));
              return;
            }
            const full = path.resolve(REPO_ROOT, rel);
            if (!full.startsWith(REPO_ROOT + path.sep)) {
              res.statusCode = 403;
              res.end(JSON.stringify({ error: "Invalid path" }));
              return;
            }
            fs.mkdirSync(path.dirname(full), { recursive: true });
            fs.writeFileSync(full, content, "utf8");
            res.end(JSON.stringify({ ok: true, path: rel }));
            return;
          }

          if (req.method === "DELETE" && url === "/api/file") {
            const body = await readJsonBody(req);
            const rel = typeof body.path === "string" ? body.path.trim() : "";
            if (!isSafeRepoPath(rel) || ALLOWED_ROOT_FILES.has(rel)) {
              res.statusCode = 400;
              res.end(JSON.stringify({ error: `Cannot delete "${rel}".` }));
              return;
            }
            const full = path.resolve(REPO_ROOT, rel);
            if (fs.existsSync(full)) fs.unlinkSync(full);
            res.end(JSON.stringify({ ok: true, path: rel }));
            return;
          }

          if (req.method === "POST" && url === "/api/validate") {
            try {
              const vOut = execFileSync(process.execPath, ["scripts/validate.mjs"], {
                cwd: REPO_ROOT,
                encoding: "utf8",
              });
              const bOut = execFileSync(process.execPath, ["scripts/build-bundle.mjs"], {
                cwd: REPO_ROOT,
                encoding: "utf8",
              });
              res.end(JSON.stringify({ ok: true, output: `${vOut}${bOut}`.trim() }));
            } catch (err: unknown) {
              const e = err as { stderr?: string; stdout?: string; message?: string };
              res.statusCode = 422;
              res.end(JSON.stringify({ ok: false, output: (e.stderr || e.stdout || e.message || "Validation failed").trim() }));
            }
            return;
          }

          res.statusCode = 404;
          res.end(JSON.stringify({ error: "Not found" }));
        } catch (err) {
          res.statusCode = 500;
          res.end(JSON.stringify({ error: err instanceof Error ? err.message : "Server error" }));
        }
      });
    },
  };
}

/**
 * Resolve `@oyren-ai/oyren-ui` from (1) OYREN_UI_DIR env override, (2) local sibling `../oyren-ui`
 * when built with `OyrenCodeEditor`, or (3) standard `node_modules/@oyren-ai/oyren-ui`.
 */
function resolveOyrenUiAliases(): Array<{ find: string | RegExp; replacement: string }> {
  const candidates = [
    process.env.OYREN_UI_DIR,
    path.resolve(REPO_ROOT, "../oyren-ui"),
  ].filter((p): p is string => Boolean(p));

  for (const dir of candidates) {
    const indexMjs = path.join(dir, "dist/index.mjs");
    const uiCss = path.join(dir, "dist/ui.css");
    if (fs.existsSync(indexMjs) && fs.readFileSync(indexMjs, "utf8").includes("OyrenCodeEditor")) {
      return [
        { find: /^@oyren-ai\/oyren-ui\/ui\.css$/, replacement: uiCss },
        { find: /^@oyren-ai\/oyren-ui$/, replacement: indexMjs },
        // Ensure a single @monaco-editor/react singleton when oyren-ui is linked from outside node_modules
        { find: /^@monaco-editor\/react$/, replacement: path.resolve(APP_DIR, "node_modules/@monaco-editor/react") },
      ];
    }
  }
  return [];
}

export default defineConfig({
  plugins: [react(), tailwindcss(), contentRepoPlugin()],
  resolve: {
    alias: resolveOyrenUiAliases(),
    dedupe: ["react", "react-dom", "@monaco-editor/react", "monaco-editor", "lucide-react"],
  },
  optimizeDeps: {
    exclude: ["@oyren-ai/oyren-ui"],
  },
  server: {
    fs: {
      allow: [
        REPO_ROOT,
        path.resolve(REPO_ROOT, ".."),
        ...(process.env.OYREN_UI_DIR ? [path.resolve(process.env.OYREN_UI_DIR)] : []),
      ],
    },
  },
});
