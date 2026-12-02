// VitePress serializes this function for its search dialog. Keep it self-contained.
export function tokenizeSearchText(text: string): string[] {
  // Preserve MiniSearch's whitespace and punctuation boundaries for non-Han text.
  const fragments = text.match(/\p{Script=Han}+|[^\n\r\p{Z}\p{P}\p{Script=Han}]+/gu) ?? [];
  const tokens: string[] = [];

  for (const fragment of fragments) {
    if (!/^\p{Script=Han}/u.test(fragment)) {
      tokens.push(fragment);
      continue;
    }

    // Overlapping pairs match a query within a sentence with no spaces.
    const characters = Array.from(fragment);
    if (characters.length === 1) tokens.push(fragment);
    for (let i = 1; i < characters.length; i++) {
      tokens.push(characters[i - 1] + characters[i]);
    }
  }

  return tokens;
}
