/** Types for `parse-helpers.mjs`; the documentation is in that file. */

export interface BgModifiers {
  position?: "left" | "right";
  size?: string;
  splitPercent?: string;
  filters?: string;
}

export function resolveIncludePath(includePath: string, fromFile: string): string;
export function parseMdxFlowExpression(value: string): string | null;
export function parseClassDirectiveMdx(value: string): string | null;
export function parseIfDirectiveMdx(value: string): string | null;
export function parseIdDirectiveMdx(value: string): string | null;
export function parseIncludeDirectiveMdx(value: string): string | null;
export function parseAnimateDirectiveMdx(value: string): { id: string | null } | null;
export function isNotesFence(lang: string | null | undefined): boolean;
export function isCommentFence(lang: string | null | undefined): boolean;
export function isLegacyNotesDirective(value: string): boolean;
export function isSlideDirective(value: string): boolean;
export function isMultilineMdxComment(value: string): boolean;
export function extractFrontmatter(raw: string): { data: string; content: string } | null;
export function parseBgModifiers(modifiers: string): BgModifiers;
