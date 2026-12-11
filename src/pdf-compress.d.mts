/** Types for `pdf-compress.mjs`; the documentation is in that file. */

export const MIN_GHOSTSCRIPT: string;
export function ghostscriptArgs(input: string, output: string): string[];
export function ghostscriptSupported(version: string): boolean;
