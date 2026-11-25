/// <reference types="vite/client" />

declare module "virtual:codemaths-leango-snapshot" {
  export const INITIAL_FILES: Record<string, string>;
}

declare module "@oyren-ai/oyren-ui" {
  import type { ComponentType } from "react";

  export interface OyrenCodeEditorProps {
    codes: Record<string, string>;
    onCodeChange?: (codes: Record<string, string>) => void;
    selectedFile?: string;
    onSelectFile?: (file: string) => void;
    onRun?: () => void;
    height?: string | number;
    readOnly?: boolean;
    theme?: "light" | "dark";
    fontSize?: number;
    className?: string;
  }

  export const OyrenCodeEditor: ComponentType<OyrenCodeEditorProps>;
}
