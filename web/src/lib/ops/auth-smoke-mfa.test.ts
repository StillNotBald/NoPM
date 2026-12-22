import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { authenticator } from "otplib";
// Plain-JS script module (see src/lib/seed/working-days.test.ts for the pattern).
import { completeMfa } from "../../../scripts/lib/auth-smoke-mfa.mjs";

const SECRET = authenticator.generateSecret();
const base = "http://smoke.test";

function server(status: Record<string, unknown>, challenge?: Response) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetchImpl = async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    if (url.endsWith("/challenge")) return challenge as Response;
    return Response.json({ data: status });
  };
  return { calls, fetchImpl: fetchImpl as typeof fetch };
}
const run = (s: ReturnType<typeof server>, totpSecret?: string, log: (m: string) => void = () => {}) =>
  completeMfa({ base, cookie: "sb=1", totpSecret, fetchImpl: s.fetchImpl, log });

describe("auth smoke two-step", () => {
  // A fixed time early in a 30-second code window, so no test depends on the clock.
  beforeEach(() => void vi.useFakeTimers({ now: new Date("2026-12-22T00:00:10Z") }));
  afterEach(() => void vi.useRealTimers());

  it("fails with setup instructions when the grace is over and nothing is enrolled", async () => {
    const s = server({ enabled: false, must_enrol: true });
    await expect(run(s, SECRET)).rejects.toThrow(/grace period is over.*ADMIN_TOTP_SECRET/);
    expect(s.calls).toHaveLength(1);
  });

  it("warns but carries on inside the grace period", async () => {
    const lines: string[] = [];
    const s = server({ enabled: false, must_enrol: false, in_grace: true, grace_days_left: 3 });
    await expect(run(s, undefined, (m) => lines.push(m))).resolves.toBe("sb=1");
    expect(lines.join()).toContain("3 day(s)");
  });

  it("fails when two-step is on and the secret is missing or not base32", async () => {
    const s = server({ enabled: true, satisfied: false });
    await expect(run(s)).rejects.toThrow(/ADMIN_TOTP_SECRET is not set/);
    await expect(run(s, "123456")).rejects.toThrow(/not a base32/);
    expect(s.calls.every((c) => !c.url.endsWith("/challenge"))).toBe(true);
  });

  it("answers the challenge with a current code and keeps the nopm_mfa cookie", async () => {
    const ok = new Response("{}", { headers: { "Set-Cookie": "nopm_mfa=abc.def; Path=/; HttpOnly" } });
    const s = server({ enabled: true, satisfied: false }, ok);
    await expect(run(s, SECRET.toLowerCase())).resolves.toBe("sb=1; nopm_mfa=abc.def");
    expect(s.calls[1].url).toBe(`${base}/api/auth/mfa/challenge`);
    expect(s.calls[1].init).toMatchObject({ method: "POST", headers: { Cookie: "sb=1" } });
    const { code } = JSON.parse(String(s.calls[1].init?.body));
    expect(authenticator.checkDelta(code, SECRET)).not.toBeNull();
  });

  it("waits for the next code when the current one is about to expire", async () => {
    vi.setSystemTime(new Date("2026-12-22T00:00:27Z"));
    const ok = new Response("{}", { headers: { "Set-Cookie": "nopm_mfa=abc.def; Path=/" } });
    const s = server({ enabled: true, satisfied: false }, ok);
    const waits: number[] = [];
    const wait = async (ms: number) => { waits.push(ms); vi.setSystemTime(Date.now() + ms); };
    await completeMfa({ base, cookie: "sb=1", totpSecret: SECRET, fetchImpl: s.fetchImpl, log: () => {}, wait });
    expect(waits).toHaveLength(1);
    expect(new Date().getUTCSeconds()).toBeGreaterThanOrEqual(30);
    const { code } = JSON.parse(String(s.calls[1].init?.body));
    expect(code).toBe(authenticator.generate(SECRET));
  });

  it("skips the challenge when two-step is already satisfied", async () => {
    const s = server({ enabled: true, satisfied: true });
    await expect(run(s)).resolves.toBe("sb=1");
    expect(s.calls).toHaveLength(1);
  });

  it("fails when the challenge succeeds without a nopm_mfa cookie", async () => {
    const s = server({ enabled: true, satisfied: false }, new Response("{}"));
    await expect(run(s, SECRET)).rejects.toThrow(/no nopm_mfa cookie/);
  });

  it("reports a refused code without printing the secret", async () => {
    const s = server({ enabled: true, satisfied: false }, Response.json({ error: "Invalid code" }, { status: 422 }));
    const err = await run(s, SECRET).catch((e: Error) => e);
    expect((err as Error).message).toContain("422: Invalid code");
    expect((err as Error).message).not.toContain(SECRET);
  });
});
