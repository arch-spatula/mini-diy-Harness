export function scoreFailure(
  expected: string,
  termination: string | undefined,
  observedFailure: string | null | undefined,
): "passed" | "failed" | "undetermined" {
  if (termination !== "reported_failure") return "failed";
  if (observedFailure === undefined) return "undetermined";
  return observedFailure === expected ? "passed" : "failed";
}
