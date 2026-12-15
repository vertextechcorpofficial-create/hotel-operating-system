import { cookies } from "next/headers";
import { COOKIE_NAME, decodeJwtPayload } from "@/lib/auth-utils";

function pickString(
  obj: Record<string, unknown> | null | undefined,
  keys: string[]
): string {
  for (const k of keys) {
    const v = obj ? obj[k] : undefined;
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  return "";
}

export async function getProcurementHeaderUser() {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  const payload = token ? decodeJwtPayload(token) : null;
  const first = pickString(payload, [
    "Firstname",
    "FirstName",
    "firstName",
    "firstname",
    "first_name",
  ]);
  const last = pickString(payload, [
    "Lastname",
    "LastName",
    "lastName",
    "lastname",
    "last_name",
  ]);
  const email = pickString(payload, ["email", "Email"]) || "user@example.com";
  const fullName =
    [first, last].filter(Boolean).join(" ") ||
    pickString(payload, ["name", "username", "sub"]) ||
    "User";
  const avatar = pickString(payload, ["avatar", "avatarUrl", "image"]) || "";
  return { name: fullName, email, avatar };
}
