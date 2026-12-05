import { getApiBaseUrl } from "@/shared/api/baseUrl";
import {
  getAuthSession,
  getValidAccessToken,
  setAuthSession,
} from "@/shared/api/auth-session";
import type { AuthUser } from "@/shared/contracts/auth";
export async function changeCredentials(input: {
  currentPassword: string;
  email?: string;
  newPassword?: string;
}): Promise<AuthUser> {
  const owner = getAuthSession()?.user.id,
    token = await getValidAccessToken();
  if (!token || !owner) throw Error("Sign in again to update your account.");
  const response = await fetch(getApiBaseUrl() + "/v1/me/credentials", {
    method: "PATCH",
    headers: {
      "content-type": "application/json",
      authorization: "Bearer " + token,
    },
    body: JSON.stringify(input),
    signal: AbortSignal.timeout(20000),
  });
  const body = await response.json();
  if (!response.ok)
    throw Error(body.message || body.error || "Could not update your account.");
  if (body.user?.id !== owner)
    throw Error("The server returned an invalid account update.");
  const current = getAuthSession();
  if (current?.user.id !== owner)
    throw Error("Your signed-in account changed.");
  setAuthSession({ ...current, user: body.user });
  return body.user;
}
