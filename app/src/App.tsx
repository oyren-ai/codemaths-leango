import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, Moon, Play, Save, Sun, XCircle } from "lucide-react";
import { OyrenLeanCodeEditor } from "@oyren-ai/oyren-ui";
import { INITIAL_FILES } from "virtual:codemaths-leango-snapshot";

const OYREN_O_PATH =
  "M33.4337 0H95.0688C103.936 1.32263e-07 112.44 3.52598 118.71 9.80227C124.98 16.0786 128.503 24.591 128.503 33.467C128.503 42.3431 124.98 50.8555 118.71 57.1318C112.44 63.4081 103.936 66.9341 95.0688 66.9341H33.4337C24.5665 66.9341 16.0625 63.4081 9.7925 57.1318C3.52247 50.8555 0 42.3431 0 33.467C0 24.591 3.52247 16.0786 9.7925 9.80227C16.0625 3.52598 24.5665 1.32263e-07 33.4337 0ZM42.0256 21.0312H86.477C89.7719 21.0312 92.9318 22.3414 95.2617 24.6736C97.5915 27.0057 98.9004 30.1689 98.9004 33.467C98.9004 36.7652 97.5915 39.9283 95.2617 42.2605C92.9318 44.5927 89.7719 45.9029 86.477 45.9029H42.0256C38.7307 45.9029 35.5707 44.5927 33.2409 42.2605C30.911 39.9283 29.6021 36.7652 29.6021 33.467C29.6021 30.1689 30.911 27.0057 33.2409 24.6736C35.5707 22.3414 38.7307 21.0312 42.0256 21.0312Z";

const OYREN_YREN_PATHS = [
  "M191.178 65.4711H162.86V42.4282L120.383 1.46307H155.735L177.019 22.5857L198.303 1.46307H233.655L191.178 42.4282V65.4711Z",
  "M266.907 65.4711H238.588V1.46307H329.663C336.179 1.46307 341.173 2.91087 344.644 5.80647C348.116 8.70207 349.851 12.6797 349.851 17.7394C349.851 21.6408 348.664 24.8108 346.289 27.2492C343.914 29.6876 340.199 31.364 335.144 32.2784V34.1072C340.686 34.5948 344.858 36.1646 347.659 38.8163C350.46 41.4681 351.861 44.8971 351.861 49.1033V65.4711H322.264V50.0177C322.264 48.9204 321.929 48.0365 321.259 47.366C320.589 46.6954 319.676 46.3601 318.519 46.3601H266.907V65.4711ZM266.907 20.9398H316.692C317.727 20.9398 318.61 21.2751 319.341 21.9456C320.072 22.6162 320.437 23.622 320.437 24.9632C320.437 26.1824 320.102 27.1577 319.432 27.8892C318.762 28.6208 317.849 28.9865 316.692 28.9865H266.907V20.9398Z",
  "M473.355 65.4711H360.083V1.46307H473.355V19.934H388.401V25.6032H463.489V41.3309H388.401V47.0002H473.355V65.4711Z",
  "M510.533 65.4711H482.215V1.46307H510.168L567.17 36.7589V1.46307H595.488V65.4711H567.535L510.533 30.1752V65.4711Z",
];

function OyrenWordmark() {
  return (
    <span role="img" aria-label="OYREN" className="inline-flex h-2.5 items-center text-foreground">
      <svg viewBox="0 0 596 67" className="h-full w-auto" aria-hidden="true">
        <path d={OYREN_O_PATH} fillRule="evenodd" clipRule="evenodd" className="text-primary" fill="currentColor" />
        <g fill="currentColor">
          {OYREN_YREN_PATHS.map((d) => (
            <path key={d} d={d} fillRule="evenodd" clipRule="evenodd" />
          ))}
        </g>
      </svg>
    </span>
  );
}

export default function App() {
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [files, setFiles] = useState<Record<string, string>>(INITIAL_FILES);
  const [savedSnapshot, setSavedSnapshot] = useState<Record<string, string>>(INITIAL_FILES);
  const [editorKey, setEditorKey] = useState(0);
  const [selectedFile, setSelectedFile] = useState("manifest.json");
  const [diskMode, setDiskMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [validating, setValidating] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const filesRef = useRef(files);
  filesRef.current = files;

  // Sync html.dark class for oyren-ui CSS tokens
  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  // Hydrate live files from local Vite disk API when running `npm run dev`
  useEffect(() => {
    fetch("/api/files")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { mode?: string; files?: Record<string, string> } | null) => {
        if (data?.mode === "disk" && data.files && Object.keys(data.files).length > 0) {
          setDiskMode(true);
          setFiles(data.files);
          setSavedSnapshot(data.files);
          setEditorKey((k) => k + 1);
        }
      })
      .catch(() => {
        // Static build fallback uses embedded INITIAL_FILES
      });
  }, []);

  const dirtyPaths = useMemo(() => {
    const changed: string[] = [];
    for (const [k, v] of Object.entries(files)) {
      if (savedSnapshot[k] !== v) changed.push(k);
    }
    return changed;
  }, [files, savedSnapshot]);

  const deletedPaths = useMemo(() => {
    return Object.keys(savedSnapshot).filter((k) => !(k in files));
  }, [files, savedSnapshot]);

  const hasUnsaved = dirtyPaths.length > 0 || deletedPaths.length > 0;

  const saveAll = useCallback(async () => {
    if (!diskMode) {
      setSavedSnapshot(filesRef.current);
      setStatus({ ok: true, text: "Saved in browser session (run `npm run dev` to write directly to disk)." });
      return true;
    }
    setSaving(true);
    try {
      const current = filesRef.current;
      for (const p of Object.keys(current)) {
        if (savedSnapshot[p] !== current[p]) {
          const res = await fetch("/api/file", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ path: p, content: current[p] }),
          });
          if (!res.ok) {
            const err = (await res.json().catch(() => ({}))) as { error?: string };
            setStatus({ ok: false, text: err.error || `Failed to save ${p}` });
            return false;
          }
        }
      }
      for (const p of Object.keys(savedSnapshot)) {
        if (!(p in current)) {
          await fetch("/api/file", {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ path: p }),
          });
        }
      }
      setSavedSnapshot({ ...current });
      setStatus({ ok: true, text: `Saved ${dirtyPaths.length || 1} file(s) to disk.` });
      return true;
    } finally {
      setSaving(false);
    }
  }, [dirtyPaths.length, diskMode, savedSnapshot]);

  const validateAndBuild = useCallback(async () => {
    setValidating(true);
    try {
      if (hasUnsaved) {
        const savedOk = await saveAll();
        if (!savedOk) return;
      }
      if (!diskMode) {
        // Lightweight client-side JSON syntax validation in static mode
        for (const [p, raw] of Object.entries(filesRef.current)) {
          if (p.endsWith(".json")) JSON.parse(raw);
        }
        setStatus({ ok: true, text: `All ${Object.keys(filesRef.current).filter((p) => p.endsWith(".json")).length} JSON files parsed cleanly.` });
        return;
      }
      const res = await fetch("/api/validate", { method: "POST" });
      const data = (await res.json()) as { ok: boolean; output: string };
      setStatus({ ok: data.ok, text: data.output.replace(/\n+/g, " · ") });
    } catch (err) {
      setStatus({ ok: false, text: err instanceof Error ? err.message : "Validation error" });
    } finally {
      setValidating(false);
    }
  }, [diskMode, hasUnsaved, saveAll]);

  // Cmd/Ctrl+S saves directly to disk
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void saveAll();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [saveAll]);

  return (
    <div className="flex h-screen w-screen flex-col bg-background text-foreground">
      {/* Compact Oyren-styled Studio Top Bar */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-border bg-card px-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary font-mono text-sm font-extrabold text-primary-foreground">
            λ
          </div>
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate font-mono text-sm font-bold text-foreground">
              codemaths-leango
            </span>
            <span className="hidden rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold text-muted-foreground sm:inline">
              AGPL-3.0
            </span>
            <span className="hidden text-border md:inline">·</span>
            <span className="hidden items-center gap-1.5 text-xs text-muted-foreground md:inline-flex">
              <span>powered by</span>
              <OyrenWordmark />
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span className="hidden font-mono text-xs text-muted-foreground sm:inline">
            {hasUnsaved
              ? `${dirtyPaths.length + deletedPaths.length} unsaved`
              : diskMode
              ? "Synced to disk"
              : "Sandbox"}
          </span>

          <button
            type="button"
            onClick={() => void saveAll()}
            disabled={!hasUnsaved || saving}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1.5 text-xs font-semibold text-foreground transition hover:border-primary disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Save className="size-3.5" />
            <span>{saving ? "Saving…" : "Save"}</span>
          </button>

          <button
            type="button"
            onClick={() => void validateAndBuild()}
            disabled={validating}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground transition hover:opacity-90 disabled:opacity-60"
          >
            <Play className="size-3.5" />
            <span>{validating ? "Validating…" : "Validate & Build"}</span>
          </button>

          <button
            type="button"
            aria-label="Toggle theme"
            onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-border bg-background text-foreground transition hover:border-primary"
          >
            {theme === "dark" ? <Sun className="size-4 text-primary" /> : <Moon className="size-4" />}
          </button>
        </div>
      </header>

      {/* Main Content: @oyren-ai/oyren-ui Lean 4 Code Editor with Collapsible Folders */}
      <main className="min-h-0 flex-1 p-2.5">
        <OyrenLeanCodeEditor
          key={editorKey}
          codes={files}
          onCodeChange={setFiles}
          selectedFile={selectedFile}
          onSelectFile={setSelectedFile}
          onRun={() => void validateAndBuild()}
          height="100%"
          theme={theme}
          fontSize={13.5}
        />
      </main>

      {/* Live Validation & Build Status Strip */}
      {status ? (
        <footer
          data-testid="studio-status"
          className={`flex shrink-0 items-center justify-between gap-3 border-t px-4 py-2 font-mono text-xs ${
            status.ok
              ? "border-border bg-card text-emerald-600 dark:text-emerald-400"
              : "border-destructive/40 bg-destructive/10 text-destructive"
          }`}
        >
          <div className="flex min-w-0 items-center gap-2">
            {status.ok ? (
              <CheckCircle2 className="size-3.5 shrink-0" />
            ) : (
              <XCircle className="size-3.5 shrink-0" />
            )}
            <span className="truncate">{status.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatus(null)}
            className="shrink-0 cursor-pointer text-muted-foreground hover:text-foreground"
          >
            Dismiss
          </button>
        </footer>
      ) : null}
    </div>
  );
}
