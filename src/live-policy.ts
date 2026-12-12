export const liveUrl = "https://8percent.kr/deals/real-estate-special/";
export const robotsUrl = new URL("/robots.txt", liveUrl).href;
export const crawlerName = "mini-diy-harness";

type Rule = { allow: boolean; pattern: string };

export function checkListingPolicy(robots: string): { allowed: boolean; rule: string | null } {
  const groups: { agents: string[]; rules: Rule[] }[] = [];
  let group: (typeof groups)[number] | undefined;
  let hasRules = false;
  for (const line of robots.split(/\r?\n/)) {
    const match = /^\s*(user-agent|allow|disallow)\s*:\s*([^#]*)/i.exec(line);
    if (!match) continue;
    const key = match[1].toLowerCase();
    const value = match[2].trim();
    if (key === "user-agent") {
      if (!group || hasRules) {
        group = { agents: [], rules: [] };
        groups.push(group);
        hasRules = false;
      }
      group.agents.push(value.toLowerCase());
    } else if (group) {
      hasRules = true;
      if (value.startsWith("/")) group.rules.push({ allow: key === "allow", pattern: value });
    }
  }

  const specific = groups.filter(({ agents }) => agents.includes(crawlerName));
  const applicable = specific.length ? specific : groups.filter(({ agents }) => agents.includes("*"));
  const path = new URL(liveUrl).pathname;
  let best: Rule | undefined;
  let bestLength = -1;
  for (const rule of applicable.flatMap(({ rules }) => rules)) {
    const end = rule.pattern.endsWith("$");
    const pattern = end ? rule.pattern.slice(0, -1) : rule.pattern;
    const expression = pattern.split("*")
      .map((part) => part.replace(/[.*+?^$\{\}()[\]\\|]/g, "\\$&"))
      .join(".*");
    if (!new RegExp("^" + expression + (end ? "$" : "")).test(path)) continue;
    const length = pattern.replaceAll("*", "").length;
    if (length > bestLength || (length === bestLength && rule.allow)) {
      best = rule;
      bestLength = length;
    }
  }
  return { allowed: best?.allow ?? true, rule: best?.pattern ?? null };
}
