import { describe, expect, it } from "vitest";

import { isAdminEmail, parseAdminEmails } from "@/lib/auth/admin-email";

describe("admin email allowlist", () => {
  it("normalizes comma-separated email addresses", () => {
    expect([
      ...parseAdminEmails(" Admin@example.com,second@example.com , "),
    ]).toEqual(["admin@example.com", "second@example.com"]);
  });

  it("matches email addresses case-insensitively", () => {
    expect(isAdminEmail("DingJianRui@gmail.com", "dingjianrui@gmail.com")).toBe(
      true,
    );
  });

  it("denies missing and unlisted email addresses", () => {
    expect(isAdminEmail(null, "admin@example.com")).toBe(false);
    expect(isAdminEmail("user@example.com", "admin@example.com")).toBe(false);
  });
});
