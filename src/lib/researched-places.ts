import { z } from "zod";

export const researchedPlaceSchema = z.object({
  id: z.string().max(100),
  name: z.string().min(1).max(200),
  area: z.string().max(500),
  kind: z.enum(["see", "do", "eat", "drink", "sleep", "listing", "marker"]),
  address: z.string().max(500),
  lat: z.number().min(-85).max(85),
  lon: z.number().min(-180).max(180),
  sourceId: z.string().max(100),
});
export type ResearchedPlace = z.infer<typeof researchedPlaceSchema>;

// Split only top-level template fields: nested templates and wiki links may contain pipes.
function fields(value: string) {
  const parts: string[] = [];
  let start = 0,
    template = 0,
    link = 0;
  for (let i = 0; i < value.length; i++) {
    const pair = value.slice(i, i + 2);
    if (pair === "{{") {
      template++;
      i++;
    } else if (pair === "}}") {
      template--;
      i++;
    } else if (pair === "[[") {
      link++;
      i++;
    } else if (pair === "]]") {
      link--;
      i++;
    } else if (value[i] === "|" && template === 0 && link === 0) {
      parts.push(value.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(value.slice(start));
  return parts;
}
function plain(value: string) {
  return value
    .replace(/\[\[(?:[^\]|]+\|)?([^\]]+)\]\]/g, "$1")
    .replace(/'{2,5}/g, "")
    .trim();
}

export function extractResearchedPlaces(
  wikitext: string,
  sourceId: string,
  area: string,
): ResearchedPlace[] {
  const result: ResearchedPlace[] = [];
  const clean = wikitext
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(nowiki|pre|syntaxhighlight)\b[^>]*>[\s\S]*?<\/\1>/gi, "");
  let depth = 0,
    start = 0;
  for (let i = 0; i < clean.length - 1; i++) {
    const pair = clean.slice(i, i + 2);
    if (pair === "{{") {
      if (depth === 0) start = i + 2;
      depth++;
      i++;
    } else if (pair === "}}" && depth > 0) {
      depth--;
      i++;
      if (depth !== 0) continue;
      const parts = fields(clean.slice(start, i - 1));
      const kind = parts.shift()?.trim().toLowerCase();
      if (!/^(see|do|eat|drink|sleep|listing|marker)$/.test(kind || ""))
        continue;
      const values: Record<string, string> = {};
      for (const part of parts) {
        const eq = part.indexOf("=");
        if (eq > 0)
          values[part.slice(0, eq).trim().toLowerCase()] = plain(
            part.slice(eq + 1),
          );
      }
      if (
        !/^-?\d+(?:\.\d+)?$/.test(values.lat || "") ||
        !/^-?\d+(?:\.\d+)?$/.test(values.long || "")
      )
        continue;
      if (/[{}<>]/.test(values.name || "") || !values.name) continue;
      const parsed = researchedPlaceSchema.safeParse({
        id: `${sourceId}-p${result.length}`,
        name: values.name,
        area,
        kind,
        address: (values.address || "").slice(0, 500),
        lat: Number(values.lat),
        lon: Number(values.long),
        sourceId,
      });
      if (parsed.success && (parsed.data.lat !== 0 || parsed.data.lon !== 0))
        result.push(parsed.data);
      if (result.length === 1000) break;
    }
  }
  return selectResearchedPlaces(result, 120);
}

// Do not let a long See section crowd out restaurants, hotels or later districts.
export function selectResearchedPlaces(
  places: ResearchedPlace[],
  limit: number,
) {
  const groups = new Map<string, ResearchedPlace[]>();
  for (const p of places) {
    const key = `${p.area}|${p.kind}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(p);
  }
  const selected: ResearchedPlace[] = [];
  for (let i = 0; selected.length < limit; i++) {
    let found = false;
    for (const group of groups.values()) {
      if (group[i]) {
        selected.push(group[i]);
        found = true;
      }
      if (selected.length === limit) break;
    }
    if (!found) break;
  }
  return selected;
}
