/** Types for `pdf-modes.mjs`; the documentation is in that file. */

export type Mode = "slides" | "notes" | "handout";

export const MODE_SUFFIXES: Record<Mode, string>;
export const MODES: Mode[];
export function hasModeFlag(flags: string[], name: string): boolean;
export function resolveModes(options: {
  flags: string[];
  positionalOutput: string | undefined;
  slug: string;
  flagValue: (name: string) => string | undefined;
  resolvePath: (path: string) => string;
}):
  | { modes: Mode[]; outputs: Partial<Record<Mode, string>>; error?: undefined }
  | { error: string; modes?: undefined; outputs?: undefined };
