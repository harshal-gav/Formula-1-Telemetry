/**
 * LinkedIn OAuth Step 2: Handle callback and exchange authorization code for Access Token.
 * Displays credentials for GitHub Actions secrets.
 */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const error = url.searchParams.get("error");
  const errorDescription = url.searchParams.get("error_description");

  if (error) {
    return new Response(
      `<html><body style="font-family:system-ui;max-width:640px;margin:40px auto;padding:24px;background:#090a0f;color:#fff;">
        <h1 style="color:#e10600;">Authorization Failed</h1>
        <p>${escapeHtml(error)}: ${escapeHtml(errorDescription || "")}</p>
        <a href="/" style="color:#27f4d2;">Back to Formula 1 Telemetry</a>
      </body></html>`,
      { status: 400, headers: { "Content-Type": "text/html" } }
    );
  }

  if (!code) {
    return new Response(
      `<html><body style="font-family:system-ui;max-width:640px;margin:40px auto;padding:24px;background:#090a0f;color:#fff;">
        <h1 style="color:#e10600;">Missing Authorization Code</h1>
        <a href="/" style="color:#27f4d2;">Back to Formula 1 Telemetry</a>
      </body></html>`,
      { status: 400, headers: { "Content-Type": "text/html" } }
    );
  }

  const clientId = process.env.LINKEDIN_CLIENT_ID;
  const clientSecret = process.env.LINKEDIN_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    return Response.json(
      { error: "LINKEDIN_CLIENT_ID or LINKEDIN_CLIENT_SECRET not configured." },
      { status: 500 }
    );
  }

  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL ||
    (url.hostname === "localhost"
      ? `${url.protocol}//${url.host}`
      : "https://www.formula1telemetry.com");
  const redirectUri = `${baseUrl.replace(/\/$/, "")}/api/linkedin/callback`;

  try {
    const tokenRes = await fetch("https://www.linkedin.com/oauth/v2/accessToken", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
        client_id: clientId,
        client_secret: clientSecret,
      }).toString(),
    });

    if (!tokenRes.ok) {
      const errText = await tokenRes.text();
      throw new Error(`Token exchange failed: ${tokenRes.status} ${errText}`);
    }

    const tokenData = (await tokenRes.json()) as {
      access_token: string;
      expires_in: number;
    };

    let memberId = "unknown";
    let memberName = "";
    try {
      const meRes = await fetch("https://api.linkedin.com/v2/userinfo", {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      if (meRes.ok) {
        const meData = (await meRes.json()) as { sub?: string; name?: string };
        memberId = meData.sub || "unknown";
        memberName = meData.name || "";
      }
    } catch {
      // Non-fatal
    }

    const orgIds: string[] = [];
    try {
      const aclRes = await fetch(
        "https://api.linkedin.com/rest/organizationAcls?q=roleAssignee&role=ADMINISTRATOR&state=APPROVED",
        {
          headers: {
            Authorization: `Bearer ${tokenData.access_token}`,
            "X-Restli-Protocol-Version": "2.0.0",
            "LinkedIn-Version": "202608",
          },
        }
      );
      if (aclRes.ok) {
        const aclData = (await aclRes.json()) as {
          elements?: Array<{ organization?: string }>;
        };
        for (const el of aclData.elements || []) {
          const match = String(el.organization || "").match(/urn:li:organization:(\d+)/);
          if (match) orgIds.push(match[1]);
        }
      }
    } catch {
      // Non-fatal; Community Management API scope may not be enabled
    }

    const expiryDays = Math.round((tokenData.expires_in || 5184000) / 86400);

    return new Response(
      `<html>
      <body style="font-family:system-ui;max-width:720px;margin:40px auto;padding:24px;background:#090a0f;color:#fff;">
        <h1 style="color:#27f4d2;">LinkedIn Authorization Successful</h1>
        ${memberName ? `<p>Connected profile: <strong>${escapeHtml(memberName)}</strong></p>` : ""}
        <p>Token expires in approximately <strong>${expiryDays} days</strong>.</p>

        <h2 style="color:#fff;margin-top:28px;">GitHub Actions Secrets Setup</h2>
        <p style="color:#a1a1aa;font-size:14px;">Repo Settings &rarr; Secrets and variables &rarr; Actions</p>

        <div style="background:#11131a;border:1px solid #27272a;border-radius:8px;padding:16px;margin:12px 0;">
          <p style="color:#a1a1aa;margin:0 0 6px 0;font-size:12px;">LINKEDIN_ACCESS_TOKEN</p>
          <textarea readonly style="width:100%;height:90px;background:#090a0f;border:1px solid #27272a;color:#27f4d2;padding:8px;font-family:monospace;font-size:12px;border-radius:6px;" onclick="this.select()">${escapeHtml(tokenData.access_token)}</textarea>
        </div>

        <div style="background:#11131a;border:1px solid #27272a;border-radius:8px;padding:16px;margin:12px 0;">
          <p style="color:#a1a1aa;margin:0 0 6px 0;font-size:12px;">LINKEDIN_PERSON_ID</p>
          <input readonly value="${escapeHtml(memberId)}" style="width:100%;background:#090a0f;border:1px solid #27272a;color:#27f4d2;padding:8px;font-family:monospace;font-size:14px;border-radius:6px;" onclick="this.select()" />
        </div>

        ${
          orgIds.length > 0
            ? `<div style="background:#11131a;border:1px solid #27272a;border-radius:8px;padding:16px;margin:12px 0;">
          <p style="color:#a1a1aa;margin:0 0 6px 0;font-size:12px;">LINKEDIN_ORG_ID (Administered Company Pages)</p>
          <input readonly value="${escapeHtml(orgIds.join(","))}" style="width:100%;background:#090a0f;border:1px solid #27272a;color:#27f4d2;padding:8px;font-family:monospace;font-size:14px;border-radius:6px;" onclick="this.select()" />
        </div>`
            : ""
        }

        <p style="color:#a1a1aa;font-size:13px;margin-top:16px;">For the Formula 1 Telemetry Company Page, authorize with <code>?org=1</code> (requires Community Management API) and set <strong>LINKEDIN_ORG_ID</strong>, or set <strong>LINKEDIN_AUTH_JSON</strong> from <code>npm run linkedin:login</code>.</p>
        <a href="/" style="color:#27f4d2;display:inline-block;margin-top:16px;">Back to Formula 1 Telemetry</a>
      </body></html>`,
      { status: 200, headers: { "Content-Type": "text/html" } }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return new Response(
      `<html><body style="font-family:system-ui;max-width:640px;margin:40px auto;padding:24px;background:#090a0f;color:#fff;">
        <h1 style="color:#e10600;">Token Exchange Failed</h1>
        <pre style="background:#11131a;padding:12px;border-radius:8px;overflow:auto;color:#f87171;">${escapeHtml(message)}</pre>
        <a href="/" style="color:#27f4d2;">Back to Formula 1 Telemetry</a>
      </body></html>`,
      { status: 500, headers: { "Content-Type": "text/html" } }
    );
  }
}
