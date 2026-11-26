/// <reference types="vite/client" />

declare module "virtual:codemaths-leango-snapshot" {
  export const INITIAL_FILES: Record<string, string>;
}

declare module "@oyren-ai/oyren-ui" {
  import type { ComponentType } from "react";

  export interface EditorLanguage {
    id: string;
    label: string;
  }

  export interface EditorCore {
    id: string;
    label: string;
    defaultExtension: string;
    newFilePlaceholder?: string;
    languageFor: (path: string) => EditorLanguage;
    setupMonaco?: (monaco: unknown) => void;
    onEditorMount?: (editor: unknown, monaco: unknown) => void;
  }

  export type EditorCoreName = "react" | "lean";
  export type EditorCoreInput = EditorCoreName | EditorCore;

  export interface OyrenCodeEditorProps {
    codes: Record<string, string>;
    onCodeChange?: (codes: Record<string, string>) => void;
    core?: EditorCoreInput;
    selectedFile?: string;
    onSelectFile?: (file: string) => void;
    onRun?: () => void;
    height?: string | number;
    readOnly?: boolean;
    theme?: "light" | "dark";
    fontSize?: number;
    className?: string;
  }

  export type OyrenReactCodeEditorProps = Omit<OyrenCodeEditorProps, "core">;
  export type OyrenLeanCodeEditorProps = Omit<OyrenCodeEditorProps, "core">;

  export const OyrenCodeEditor: ComponentType<OyrenCodeEditorProps>;
  export const OyrenReactCodeEditor: ComponentType<OyrenReactCodeEditorProps>;
  export const OyrenLeanCodeEditor: ComponentType<OyrenLeanCodeEditorProps>;
  export const reactEditorCore: EditorCore;
  export const leanEditorCore: EditorCore;
  export const resolveEditorCore: (core?: EditorCoreInput) => EditorCore;
}
