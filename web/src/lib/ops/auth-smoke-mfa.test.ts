import { describe, it, expect } from "vitest";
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
    const { code } = JSON.parse(String(s.calls[1].init?.body));
    expect(authenticator.checkDelta(code, SECRET)).not.toBeNull();
  });

  it("reports a refused code without printing the secret", async () => {
    const s = server({ enabled: true, satisfied: false }, Response.json({ error: "Invalid code" }, { status: 422 }));
    const err = await run(s, SECRET).catch((e: Error) => e);
    expect((err as Error).message).toContain("422: Invalid code");
    expect((err as Error).message).not.toContain(SECRET);
  });
});
