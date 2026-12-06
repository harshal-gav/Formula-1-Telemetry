import { NextResponse } from "next/server";

/**
 * LinkedIn OAuth Step 1: Redirect user to LinkedIn authorization.
 * Visit: https://www.formula1telemetry.com/api/linkedin/auth
 */
export async function GET(request: Request) {
  const clientId = process.env.LINKEDIN_CLIENT_ID;
  if (!clientId) {
    return NextResponse.json(
      { error: "LINKEDIN_CLIENT_ID is not configured in environment variables." },
      { status: 500 }
    );
  }

  const reqUrl = new URL(request.url);
  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL ||
    (reqUrl.hostname === "localhost"
      ? `${reqUrl.protocol}//${reqUrl.host}`
      : "https://www.formula1telemetry.com");

  const redirectUri = `${baseUrl.replace(/\/$/, "")}/api/linkedin/callback`;
  const state = Math.random().toString(36).substring(2, 15);
  const includeOrgScope = reqUrl.searchParams.get("org") === "1";

  const scope = includeOrgScope
    ? "openid profile w_member_social w_organization_social r_organization_admin"
    : "openid profile w_member_social";

  const authUrl = new URL("https://www.linkedin.com/oauth/v2/authorization");
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("scope", scope);
  authUrl.searchParams.set("state", state);

  return NextResponse.redirect(authUrl.toString());
}
