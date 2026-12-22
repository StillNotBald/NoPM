// Two-step step of the authenticated smoke (decision 22 / R-91 / R-124).
// The smoke account gets no exemption: it signs in like a person does, by
// answering /api/auth/mfa/challenge with a TOTP code from ADMIN_TOTP_SECRET.
// Errors thrown here are printed in a public CI log: never include the secret,
// the code or a cookie in them.
import { authenticator } from "otplib";

const SETUP =
  "Setup: sign in to the site as the ADMIN_EMAIL account, open Settings > " +
  "Two-factor authentication, turn it on, and store the manual entry secret " +
  "as the repository secret ADMIN_TOTP_SECRET. The secret is shown only while " +
  "turning two-step on; if it is already on and the secret was not kept, turn " +
  "it off and on again.";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Returns the Cookie header to use for the page walk (with `nopm_mfa` added
 * when the account has two-step on) or throws with a plain reason.
 */
export async function completeMfa({ base, cookie, totpSecret, fetchImpl = fetch, log = console.log, wait = sleep }) {
  const statusRes = await fetchImpl(`${base}/api/auth/mfa`, { headers: { Cookie: cookie }, redirect: "manual" });
  if (statusRes.status !== 200) {
    throw new Error(`Could not read the two-step status: GET /api/auth/mfa answered ${statusRes.status}.`);
  }
  const status = (await statusRes.json()).data;

  if (!status.enabled) {
    if (status.must_enrol) {
      throw new Error(
        `The smoke account has no two-step sign-in and its grace period is over, so every console page redirects to Settings. ${SETUP}`,
      );
    }
    if (status.in_grace) {
      log(`WARNING: two-step is not set up; this smoke starts failing in ${status.grace_days_left} day(s). ${SETUP}`);
    }
    return cookie;
  }
  if (status.satisfied) return cookie;

  const secret = (totpSecret ?? "").replace(/\s+/g, "").toUpperCase();
  if (!secret) {
    throw new Error(`The smoke account has two-step on but ADMIN_TOTP_SECRET is not set. ${SETUP}`);
  }
  if (!/^[A-Z2-7]{16,}=*$/.test(secret)) {
    throw new Error(`ADMIN_TOTP_SECRET is not a base32 authenticator secret (the manual entry secret, not a 6-digit code). ${SETUP}`);
  }

  // The app accepts only the current 30-second code: near the end, use the next one.
  const left = authenticator.timeRemaining();
  if (left <= 5) await wait((left + 1) * 1000);

  const res = await fetchImpl(`${base}/api/auth/mfa/challenge`, {
    method: "POST",
    headers: { Cookie: cookie, "Content-Type": "application/json" },
    body: JSON.stringify({ code: authenticator.generate(secret) }),
    redirect: "manual",
  });
  if (res.status !== 200) {
    const reason = (await res.json().catch(() => null))?.error ?? "no reason given";
    throw new Error(
      `Two-step challenge refused (${res.status}: ${reason}). Check that ADMIN_TOTP_SECRET matches the account's ` +
        `current enrolment. A code works once, so wait a minute before re-running.`,
    );
  }
  const mfaCookie = res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .find((c) => c.startsWith("nopm_mfa="));
  if (!mfaCookie) throw new Error("Two-step challenge succeeded but no nopm_mfa cookie came back.");
  return `${cookie}; ${mfaCookie}`;
}
