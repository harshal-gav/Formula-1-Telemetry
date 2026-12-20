import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  COMPANY_PAGES,
  CREATIVE_THEMES,
  POST_FORMATS,
  assertLinkedInAuthenticated,
  buildBrowserUserAgent,
  buildPrompt,
  buildStorageStateFromLiAt,
  enforceLinksAndTags,
  extractTimezoneFromStorageState,
  hydrateLinkedInAuthSession,
  isAuthWallUrl,
  openCompanyPostModal,
  parseOrgIds,
  parseProxyUrl,
  parseStorageState,
  postToCompanyPagesWithPlaywright,
  resolveCompanyPages,
  sanitizeForLinkedIn,
} from "../post-to-linkedin.mjs";

const VALID_EXPIRY = Math.floor(Date.now() / 1000) + 3600 * 24;
const EXPIRED_EXPIRY = Math.floor(Date.now() / 1000) - 60;

test("parseStorageState handles raw JSON, base64 JSON, and expired li_at", () => {
  const validState = {
    cookies: [{ name: "li_at", value: "token", domain: ".www.linkedin.com", path: "/", expires: VALID_EXPIRY }],
    origins: [],
  };

  const parsedRaw = parseStorageState(JSON.stringify(validState));
  assert.equal(parsedRaw.hasLiAt, true);
  assert.equal(parsedRaw.liAtExpired, false);

  const encoded = Buffer.from(JSON.stringify(validState), "utf8").toString("base64");
  const parsedB64 = parseStorageState(encoded);
  assert.equal(parsedB64.hasLiAt, true);
  assert.equal(parsedB64.liAtExpired, false);

  const expiredState = {
    cookies: [{ name: "li_at", value: "old", domain: ".www.linkedin.com", path: "/", expires: EXPIRED_EXPIRY }],
    origins: [],
  };
  const parsedExpired = parseStorageState(JSON.stringify(expiredState));
  assert.equal(parsedExpired.hasLiAt, true);
  assert.equal(parsedExpired.liAtExpired, true);
});

test("hydrateLinkedInAuthSession mirrors job-portal env/file hydration and li_at fallback", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "f1-li-poster-test-"));
  try {
    const validState = {
      cookies: [{ name: "li_at", value: "token", domain: ".www.linkedin.com", path: "/", expires: VALID_EXPIRY }],
      origins: [],
    };
    const expiredState = {
      cookies: [{ name: "li_at", value: "old", domain: ".www.linkedin.com", path: "/", expires: EXPIRED_EXPIRY }],
      origins: [],
    };

    const tmpAuthPath = path.join(tmpDir, "linkedin-auth.json");
    fs.writeFileSync(tmpAuthPath, JSON.stringify(expiredState));

    const ciHydration = hydrateLinkedInAuthSession({
      authPath: tmpAuthPath,
      envAuth: JSON.stringify(validState),
      isCI: true,
    });
    assert.equal(ciHydration.valid, true);
    assert.equal(ciHydration.source, "env");

    const missingHydration = hydrateLinkedInAuthSession({
      authPath: path.join(tmpDir, "does-not-exist.json"),
      envAuth: "",
      envLiAt: "",
      isCI: true,
    });
    assert.equal(missingHydration.valid, false);
    assert.equal(missingHydration.source, "none");

    const liAtHydration = hydrateLinkedInAuthSession({
      authPath: path.join(tmpDir, "li-at-auth.json"),
      envAuth: "",
      envLiAt: "AQEDATestLiAtValue",
      isCI: true,
    });
    assert.equal(liAtHydration.valid, true);
    assert.equal(liAtHydration.source, "li_at");

    const built = buildStorageStateFromLiAt("AQEDATestLiAtValue");
    assert.equal(built.cookies[0].name, "li_at");
    assert.equal(built.cookies[0].value, "AQEDATestLiAtValue");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("company page resolution, auth wall check, UA, org IDs, proxy, and timezone", () => {
  assert.equal(COMPANY_PAGES.length, 1);
  assert.equal(COMPANY_PAGES[0].orgId, "145437498");
  assert.equal(COMPANY_PAGES[0].name, "Formula 1 Telemetry");

  assert.equal(resolveCompanyPages().length, 1);
  assert.equal(resolveCompanyPages(new Set(["145437498"])).length, 0);

  assert.equal(isAuthWallUrl("https://www.linkedin.com/login/?session_redirect=abc"), true);
  assert.equal(isAuthWallUrl("https://www.linkedin.com/checkpoint/challenge/123"), true);
  assert.equal(isAuthWallUrl("https://www.linkedin.com/"), true);
  assert.equal(isAuthWallUrl("https://www.linkedin.com/company/145437498/admin/page-posts/published/"), false);

  const linuxUa = buildBrowserUserAgent("151.0.7922.34", "linux");
  assert.equal(linuxUa.includes("X11; Linux x86_64"), true);
  assert.equal(linuxUa.includes("Chrome/151.0.0.0"), true);
  assert.equal(linuxUa.includes("HeadlessChrome"), false);

  assert.deepEqual(parseOrgIds("145437498, 999, 145437498"), ["145437498", "999"]);

  const proxy = parseProxyUrl("http://user%40name:pass%21@proxy.example.com:8080");
  assert.deepEqual(proxy, {
    server: "http://proxy.example.com:8080",
    username: "user@name",
    password: "pass!",
  });
  assert.equal(parseProxyUrl(""), undefined);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "f1-tz-test-"));
  try {
    const tzAuthPath = path.join(tmpDir, "tz-auth.json");
    fs.writeFileSync(
      tzAuthPath,
      JSON.stringify({
        cookies: [{ name: "timezone", value: "Asia/Calcutta", domain: ".www.linkedin.com", path: "/" }],
        origins: [],
      })
    );
    assert.equal(extractTimezoneFromStorageState(tzAuthPath), "Asia/Calcutta");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("Formula 1 Telemetry prompt, sanitization, and CTA/tag enforcement stay intact", () => {
  assert.equal(sanitizeForLinkedIn("**Hello** (world) [test](https://x.com)"), "Hello world test - https://x.com");

  const f1Context = {
    season: 2027,
    hasPoints: false,
    hasCompletedRace: false,
    seasonStageNote: "2027 Season Build-Up - 24 rounds, 10 Sprints, opening at Bahrain International Circuit",
    leaderName: "Andrea Kimi Antonelli",
    leaderTeam: "Mercedes",
    leaderPoints: 0,
    leaderWins: 0,
    p2Name: "Max Verstappen",
    p2Team: "Red Bull Racing",
    p2Points: 0,
    p2Wins: 0,
    p3Name: "George Russell",
    p3Team: "Mercedes",
    p3Points: 0,
    p4Name: "Lando Norris",
    p4Team: "McLaren",
    p4Points: 0,
    p1Constructor: "Mercedes",
    p1ConstructorPts: 0,
    p2Constructor: "Ferrari",
    p2ConstructorPts: 0,
    focusRaceName: "Bahrain Grand Prix",
    focusRound: 1,
    focusCircuit: "Bahrain International Circuit",
    focusTopSpeedKmH: 338.4,
    focusTotalLaps: 57,
    focusLapDistanceMeters: 5412,
    latestWinnerName: null,
    latestWinnerTeam: null,
    latestWinnerRace: null,
    latestWinningTime: null,
    latestFastestLap: null,
  };

  const prompt = buildPrompt(
    CREATIVE_THEMES[0],
    POST_FORMATS[0],
    CREATIVE_THEMES[0].hookAngles[0],
    f1Context,
    true,
    123456
  );
  assert.equal(prompt.includes("Formula1Telemetry.com"), true);
  assert.equal(prompt.includes("https://www.formula1telemetry.com/pro/telemetry"), true);

  const post = enforceLinksAndTags(
    "Most F1 overtakes are won 150 meters before the corner.\n\nhttps://spam.example.com",
    CREATIVE_THEMES[0],
    f1Context
  );
  assert.equal(post.includes("spam.example.com"), false);
  assert.equal(post.includes("https://www.formula1telemetry.com/pro/telemetry"), true);
  assert.equal(post.includes("#Formula1"), true);
});

test("postToCompanyPagesWithPlaywright handles company modal, auto-signin redirect, and auth wall", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "f1-pw-test-"));
  const submittedPosts = [];

  const server = http.createServer((req, res) => {
    if (req.method === "POST" && req.url === "/api/submit") {
      let body = "";
      req.on("data", (chunk) => {
        body += chunk;
      });
      req.on("end", () => {
        submittedPosts.push(JSON.parse(body));
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: true }));
      });
      return;
    }

    if (req.url === "/company/145437498/admin/page-posts/published/") {
      res.writeHead(200, { "Content-Type": "text/html" });
      res.end(`
        <!doctype html>
        <html>
        <body>
          <div role="dialog" aria-label="Announcement">
            <p>New LinkedIn feature!</p>
            <button aria-label="Dismiss" onclick="this.closest('[role=dialog]').remove()">X</button>
          </div>
          <button class="share-box-feed-entry__trigger">Start a post</button>
          <script>
            document.querySelector('.share-box-feed-entry__trigger').addEventListener('click', () => {
              const modal = document.createElement('div');
              modal.setAttribute('role', 'dialog');
              modal.innerHTML =
                '<div class="ql-editor" contenteditable="true" role="textbox"></div>' +
                '<button disabled>Post</button>';
              document.body.appendChild(modal);
              const editor = modal.querySelector('[contenteditable="true"]');
              const btn = modal.querySelector('button');
              editor.addEventListener('input', () => {
                btn.disabled = editor.innerText.trim().length === 0;
              });
              btn.addEventListener('click', async () => {
                await fetch('/api/submit', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ orgId: '145437498', text: editor.innerText })
                });
                modal.remove();
              });
            });
          </script>
        </body>
        </html>
      `);
      return;
    }

    if (req.url === "/company/999/admin/page-posts/published/") {
      res.writeHead(302, { Location: `${baseUrl}/login/?session_redirect=test` });
      res.end();
      return;
    }

    if (req.url === "/company/145437498/auto-signin-entry") {
      res.writeHead(302, {
        Location: `${baseUrl}/login/?session_redirect=${encodeURIComponent(`${baseUrl}/company/145437498/admin/page-posts/published/`)}`,
      });
      res.end();
      return;
    }

    if (req.url?.startsWith("/login/?session_redirect=" + encodeURIComponent(baseUrl))) {
      res.writeHead(200, { "Content-Type": "text/html" });
      res.end(`
        <html><body>
          <p>We’re signing you in</p>
          <p>If you remain on this page, you’ll be signed in.</p>
          <button>Cancel sign in</button>
          <script>
            setTimeout(() => {
              location.replace(${JSON.stringify(`${baseUrl}/company/145437498/admin/page-posts/published/`)});
            }, 1200);
          </script>
        </body></html>
      `);
      return;
    }

    if (req.url?.startsWith("/login")) {
      res.writeHead(200, { "Content-Type": "text/html" });
      res.end('<html><body><form action="/login"><input id="username" /></form></body></html>');
      return;
    }

    res.writeHead(404);
    res.end("Not found");
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const mockAuthFile = path.join(tmpDir, "mock-auth.json");
    const mockDebugDir = path.join(tmpDir, "debug");
    fs.writeFileSync(
      mockAuthFile,
      JSON.stringify({
        cookies: [{ name: "li_at", value: "token", domain: ".www.linkedin.com", path: "/", expires: VALID_EXPIRY }],
        origins: [],
      })
    );

    const postText = "Formula1Telemetry.com compares driver speed, throttle, and braking meter by meter!";
    const result = await postToCompanyPagesWithPlaywright(
      postText,
      [
        {
          name: "Formula 1 Telemetry",
          orgId: "145437498",
          adminUrl: `${baseUrl}/company/145437498/admin/page-posts/published/`,
        },
      ],
      {
        authPath: mockAuthFile,
        envAuth: "",
        headless: true,
        skipFeedWarmup: true,
        skipInterPageDelay: true,
        debugDir: mockDebugDir,
      }
    );
    assert.equal(result.successCount, 1);
    assert.equal(submittedPosts.length, 1);
    assert.equal(submittedPosts[0].orgId, "145437498");
    assert.equal(submittedPosts[0].text.includes("Formula1Telemetry.com"), true);

    const authWallResult = await postToCompanyPagesWithPlaywright(
      postText,
      [
        {
          name: "Auth Wall Org",
          orgId: "999",
          adminUrl: `${baseUrl}/company/999/admin/page-posts/published/`,
        },
      ],
      {
        authPath: mockAuthFile,
        envAuth: "",
        headless: true,
        skipFeedWarmup: true,
        skipInterPageDelay: true,
        debugDir: mockDebugDir,
      }
    );
    assert.equal(authWallResult.successCount, 0);
    assert.equal(authWallResult.authFailed, true);
    assert.equal(fs.existsSync(path.join(mockDebugDir, "company-999-auth-wall.png")), true);

    const autoSignInResult = await postToCompanyPagesWithPlaywright(
      postText,
      [
        {
          name: "Auto Sign-In Org",
          orgId: "145437498",
          adminUrl: `${baseUrl}/company/145437498/auto-signin-entry`,
        },
      ],
      {
        authPath: mockAuthFile,
        envAuth: "",
        headless: true,
        skipFeedWarmup: true,
        skipInterPageDelay: true,
        debugDir: mockDebugDir,
      }
    );
    assert.equal(autoSignInResult.successCount, 1);
    void assertLinkedInAuthenticated;
    void openCompanyPostModal;
  } finally {
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
