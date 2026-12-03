import { timingSafeEqual } from "node:crypto";
// O Vercel Cron manda "Authorization: Bearer $CRON_SECRET".
export function isCronRequest(request: Request) {
  const secret = process.env.CRON_SECRET;
  const actual = Buffer.from(request.headers.get("authorization") || "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return !!secret && actual.length === expected.length && timingSafeEqual(actual, expected);
}
