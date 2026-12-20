import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";
import { chromium } from "playwright";
import {
  assertLinkedInAuthenticated,
  buildStorageStateFromLiAt,
  filterLinkedInStorageState,
  hydrateAuthSession,
  launchPlaywrightBrowser,
  parseAuthStorageState,
  resolvePlaywrightProxy,
  resolveStealthUserAgent,
  resolveTimezoneFromState,
} from "../post-to-linkedin.mjs";

const FUTURE_EXPIRES = Math.floor(Date.now() / 1000) + 86400;

test("filterLinkedInStorageState strips third-party cookies and origins", () => {
  const filtered = filterLinkedInStorageState({
    cookies: [
      { name: "li_at", value: "token", domain: ".www.linkedin.com" },
      { name: "timezone", value: '"Asia/Calcutta"', domain: ".www.linkedin.com" },
      { name: "_px3", value: "bot", domain: ".protechts.net" },
      { name: "IDE", value: "ad", domain: ".doubleclick.net" },
    ],
    origins: [
      { origin: "https://www.linkedin.com", localStorage: [] },
      { origin: "https://li.protechts.net", localStorage: [] },
    ],
  });

  assert.equal(filtered.cookies.length, 2);
  assert.deepEqual(
    filtered.cookies.map((c) => c.name),
    ["li_at", "timezone"]
  );
  assert.equal(filtered.origins.length, 1);
  assert.equal(filtered.origins[0].origin, "https://www.linkedin.com");
});

test("parseAuthStorageState supports Cookie-Editor arrays, base64, and strips trackers", () => {
  const rawArray = [
    {
      name: "li_at",
      value: "valid-session-token",
      domain: ".www.linkedin.com",
      expirationDate: FUTURE_EXPIRES,
      sameSite: "no_restriction",
    },
    {
      name: "_px3",
      value: "tracker",
      domain: ".protechts.net",
      expirationDate: FUTURE_EXPIRES,
      sameSite: "unspecified",
    },
  ];

  const parsedFromArray = parseAuthStorageState(JSON.stringify(rawArray));
  assert.equal(parsedFromArray.cookies.length, 1);
  assert.equal(parsedFromArray.cookies[0].sameSite, "None");
  assert.equal(parsedFromArray.cookies[0].expires, FUTURE_EXPIRES);
  assert.equal("expirationDate" in parsedFromArray.cookies[0], false);

  const b64 = Buffer.from(JSON.stringify({ cookies: rawArray, origins: [] })).toString("base64");
  const parsedFromB64 = parseAuthStorageState(b64);
  assert.equal(parsedFromB64.cookies.length, 1);
  assert.equal(parsedFromB64.cookies[0].name, "li_at");
});

test("parseAuthStorageState rejects delete me and expired li_at cookies", () => {
  assert.throws(
    () =>
      parseAuthStorageState(
        JSON.stringify({
          cookies: [{ name: "li_at", value: "delete me", domain: ".www.linkedin.com" }],
        })
      ),
    /does not contain an active LinkedIn `li_at` cookie/
  );

  assert.throws(
    () =>
      parseAuthStorageState(
        JSON.stringify({
          cookies: [
            {
              name: "li_at",
              value: "old-token",
              domain: ".www.linkedin.com",
              expires: Math.floor(Date.now() / 1000) - 60,
            },
          ],
        })
      ),
    /expired/
  );
});

test("buildStorageStateFromLiAt normalizes li_at and rejects invalid tokens", () => {
  const state = buildStorageStateFromLiAt('li_at="abc123"');
  assert.equal(state.cookies[0].value, "abc123");
  assert.throws(() => buildStorageStateFromLiAt("delete me"), /empty or invalid/);
});

test("hydrateAuthSession uses env vars without touching local file", () => {
  const prevAuth = process.env.LINKEDIN_AUTH_JSON;
  const prevData = process.env.LINKEDIN_AUTH_DATA;
  const prevLiAt = process.env.LINKEDIN_LI_AT;
  try {
    process.env.LINKEDIN_AUTH_JSON = JSON.stringify({
      cookies: [{ name: "li_at", value: "env-token", domain: ".www.linkedin.com", expires: FUTURE_EXPIRES }],
    });
    delete process.env.LINKEDIN_AUTH_DATA;
    delete process.env.LINKEDIN_LI_AT;

    const session = hydrateAuthSession();
    assert.equal(session.sourceLabel, "LINKEDIN_AUTH_JSON");
    assert.equal(session.persistPath, null);
    assert.equal(session.storageState.cookies[0].value, "env-token");
  } finally {
    if (prevAuth === undefined) delete process.env.LINKEDIN_AUTH_JSON;
    else process.env.LINKEDIN_AUTH_JSON = prevAuth;
    if (prevData === undefined) delete process.env.LINKEDIN_AUTH_DATA;
    else process.env.LINKEDIN_AUTH_DATA = prevData;
    if (prevLiAt === undefined) delete process.env.LINKEDIN_LI_AT;
    else process.env.LINKEDIN_LI_AT = prevLiAt;
  }
});

test("resolveTimezoneFromState extracts valid cookie timezone and honors override", () => {
  const prevTz = process.env.LINKEDIN_TIMEZONE;
  try {
    delete process.env.LINKEDIN_TIMEZONE;
    assert.equal(
      resolveTimezoneFromState({ cookies: [{ name: "timezone", value: '"Asia/Calcutta"' }] }),
      "Asia/Calcutta"
    );
    assert.equal(
      resolveTimezoneFromState({ cookies: [{ name: "timezone", value: "Invalid/Zone" }] }),
      undefined
    );

    process.env.LINKEDIN_TIMEZONE = "America/New_York";
    assert.equal(
      resolveTimezoneFromState({ cookies: [{ name: "timezone", value: "Asia/Calcutta" }] }),
      "America/New_York"
    );
  } finally {
    if (prevTz === undefined) delete process.env.LINKEDIN_TIMEZONE;
    else process.env.LINKEDIN_TIMEZONE = prevTz;
  }
});

test("resolvePlaywrightProxy parses optional proxy env vars", () => {
  const prevServer = process.env.LINKEDIN_PROXY_SERVER;
  const prevUser = process.env.LINKEDIN_PROXY_USERNAME;
  const prevPass = process.env.LINKEDIN_PROXY_PASSWORD;
  try {
    delete process.env.LINKEDIN_PROXY_SERVER;
    assert.equal(resolvePlaywrightProxy(), undefined);

    process.env.LINKEDIN_PROXY_SERVER = "http://proxy.example.com:8080";
    process.env.LINKEDIN_PROXY_USERNAME = "user";
    process.env.LINKEDIN_PROXY_PASSWORD = "pass";
    assert.deepEqual(resolvePlaywrightProxy(), {
      server: "http://proxy.example.com:8080",
      username: "user",
      password: "pass",
    });
  } finally {
    if (prevServer === undefined) delete process.env.LINKEDIN_PROXY_SERVER;
    else process.env.LINKEDIN_PROXY_SERVER = prevServer;
    if (prevUser === undefined) delete process.env.LINKEDIN_PROXY_USERNAME;
    else process.env.LINKEDIN_PROXY_USERNAME = prevUser;
    if (prevPass === undefined) delete process.env.LINKEDIN_PROXY_PASSWORD;
    else process.env.LINKEDIN_PROXY_PASSWORD = prevPass;
  }
});

test("assertLinkedInAuthenticated explains CI edge cookie rejection clearly", async () => {
  const mockPage = {
    url: () => "https://www.linkedin.com/login/?session_redirect=https%3A%2F%2Fwww.linkedin.com%2Ffeed%2F",
    waitForLoadState: async () => {},
    locator: () => ({ count: async () => 1 }),
  };

  await assert.rejects(
    () => assertLinkedInAuthenticated(mockPage, "LinkedIn Feed", { isCi: true, liAtCleared: true }),
    /cleared `li_at` \(`delete me`\)/
  );

  await assert.rejects(
    () => assertLinkedInAuthenticated(mockPage, "Company Page", { feedAuthenticated: true }),
    /authenticated on \/feed\/ but redirected/
  );
});

test("launchPlaywrightBrowser avoids HeadlessChrome in Sec-CH-UA and User-Agent", async () => {
  const server = http.createServer((req, res) => {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(req.headers));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();

  const browser = await launchPlaywrightBrowser(chromium, true, undefined);
  try {
    const userAgent = await resolveStealthUserAgent(browser);
    const ctx = await browser.newContext({
      locale: "en-US",
      ...(userAgent ? { userAgent } : {}),
    });
    const page = await ctx.newPage();
    await page.goto(`http://127.0.0.1:${port}/`);
    const headers = JSON.parse(await page.evaluate(() => document.body.innerText));
    assert.equal(/HeadlessChrome/i.test(headers["user-agent"] || ""), false);
    assert.equal(/HeadlessChrome/i.test(headers["sec-ch-ua"] || ""), false);
    await ctx.close();
  } finally {
    await browser.close();
    server.close();
  }
});
