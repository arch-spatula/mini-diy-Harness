import { checkListingPolicy, crawlerName, liveUrl, robotsUrl } from "./live-policy.ts";

try {
  const response = await fetch(robotsUrl, {
    headers: { "user-agent": crawlerName },
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`robots.txt returned HTTP ${response.status}`);
  const result = checkListingPolicy(await response.text());
  console.log(JSON.stringify({ url: liveUrl, robotsUrl, status: result.allowed ? "no_matching_disallow" : "robots_disallowed",
    rule: result.rule }));
  if (!result.allowed) process.exitCode = 1;
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
