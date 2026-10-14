export function isRealLaunchAccount(account: { email: string; external: boolean }) {
  const staff = new Set((process.env.NORO_INTERNAL_ADMINS || "").toLowerCase().split(/[,\s]+/));
  return account.external && !staff.has(account.email.toLowerCase()) && !/@(?:n0ro\.com|noro\.com)$|example\.(com|org)|test|proof|smoke|audit|localhost/i.test(account.email);
}
