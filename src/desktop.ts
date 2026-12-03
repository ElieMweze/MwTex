// Access to the desktop (Electron) features; undefined when running in a plain browser.

export interface DesktopFile {
  path: string;
  name: string;
  text: string;
  error?: string;
}

export interface CompileResult {
  ok: boolean;
  missing?: boolean;
  pdf: Uint8Array | null;
  aux: string;
  log: string;
  ms: number;
}

export interface DesktopApi {
  platform: string;
  initialFile(): Promise<DesktopFile | null>;
  openFile(): Promise<DesktopFile | null>;
  saveFile(a: { path: string | null; name: string; text: string; saveAs: boolean }): Promise<{ path: string; name: string } | null>;
  saveBinary(a: { defaultName: string; data: Uint8Array; filters: { name: string; extensions: string[] }[] }): Promise<{ path: string } | null>;
  reveal(p: string): Promise<void>;
  latexCheck(): Promise<{ ok: boolean; version?: string }>;
  compile(a: { tex: string; assets: Record<string, string>; passes?: number }): Promise<CompileResult>;
  onOpenRequest(fn: (f: DesktopFile) => void): void;
}

export const desktop: DesktopApi | undefined = (window as unknown as { mwtexDesktop?: DesktopApi }).mwtexDesktop;
export const isDesktop = !!desktop;
