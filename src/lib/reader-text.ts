// Display-only normalization: stored text, evidence, times and booking data stay intact.
export function readerText(text: string) {
  const endings: [string, string][] = [
    ["한다", "합니다"],
    ["된다", "됩니다"],
    ["있다", "있습니다"],
    ["없다", "없습니다"],
    ["이다", "입니다"],
    ["아니다", "아닙니다"],
    ["고른다", "고릅니다"],
    ["바라본다", "바라봅니다"],
    ["돌아온다", "돌아옵니다"],
    ["삼는다", "삼습니다"],
    ["맞춘다", "맞춥니다"],
    ["내린다", "내립니다"],
    ["남긴다", "남깁니다"],
    ["찾아본다", "찾아봅니다"],
    ["걷는다", "걷습니다"],
    ["앞당긴다", "앞당깁니다"],
    ["쉰다", "쉽니다"],
    ["돌아간다", "돌아갑니다"],
    ["둔다", "둡니다"],
  ];
  return endings.reduce(
    (value, [from, to]) =>
      value.replace(new RegExp(`${from}(?=[.!?](?:\\s|$))`, "g"), to),
    text,
  );
}
export function dayHeading(title: string) {
  if (title.length <= 38) return title;
  const theme = title.split(/\s*→\s*/)[0];
  if (theme.length <= 38) return theme;
  const prefix = theme.slice(0, 36);
  const boundary = prefix.lastIndexOf(" ");
  return `${prefix.slice(0, boundary > 18 ? boundary : 36)}…`;
}

export function activityHeading(title: string) {
  return title.replace(
    /\s*·\s*(?:(?:식당|찻집|카페|숙소|2박 숙소|연박 숙소)\s*)?추천 후보$/,
    "",
  );
}
