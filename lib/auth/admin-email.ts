export function parseAdminEmails(value: string | undefined) {
  return new Set(
    (value ?? "")
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function isAdminEmail(
  email: string | null | undefined,
  configuredEmails = process.env.ADMIN_EMAILS,
) {
  if (!email) return false;
  return parseAdminEmails(configuredEmails).has(email.trim().toLowerCase());
}
