function legacyKeyRole(key: string): string | undefined {
  try {
    const payload = key.split(".")[1]?.replace(/-/g, "+").replace(/_/g, "/");
    return payload ? JSON.parse(atob(payload)).role : undefined;
  } catch {
    return undefined;
  }
}

export function isSupabaseServiceKey(key: string) {
  return key.startsWith("sb_secret_") || legacyKeyRole(key) === "service_role";
}
