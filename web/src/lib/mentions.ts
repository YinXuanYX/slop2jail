import type { ChatMention } from '../types/facet';

/**
 * Splits text around its "@username" tags. Odd entries are the usernames as typed.
 * internal/api/mention_handlers.go decides who gets tagged, with the same rules.
 */
export function splitMentions(text: string, usernames: string[]): string[] {
  if (usernames.length === 0) return [text];
  const names = [...usernames]
    .sort((a, b) => b.length - a.length)
    .map((name) => name.replace(/[.]/g, '\\.'))
    .join('|');
  return text.split(new RegExp(`(?<![A-Za-z0-9_@/])@(${names})(?![A-Za-z0-9_])`, 'gi'));
}

/** The "@..." being typed right before the caret, if there is one. */
export function mentionQuery(text: string, caret: number): { start: number; query: string } | null {
  const match = /(?<![A-Za-z0-9_@/])@([^\s@]{0,32})$/.exec(text.slice(0, caret));
  return match && { start: match.index, query: match[1].toLowerCase() };
}

/** Members whose name matches the query. Names that start with it come first. */
export function matchMembers(members: ChatMention[], query: string): ChatMention[] {
  const names = (m: ChatMention) => [m.username.toLowerCase(), m.displayName.toLowerCase()];
  const starts = (m: ChatMention) =>
    names(m).some((name) => name.split(/\s+/).some((word) => word.startsWith(query)));
  const matches = members.filter((m) => names(m).some((name) => name.includes(query)));
  return [...matches.filter(starts), ...matches.filter((m) => !starts(m))];
}
