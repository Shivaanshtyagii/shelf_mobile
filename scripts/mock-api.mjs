// A local stand-in for the Spring API, Neon Auth, the website's API proxy and private storage.
// Everything is invented and held in memory. It only listens on this computer and is never part of the app.
//
//   npm run mock-api
//   EXPO_PUBLIC_API_URL=http://localhost:8787/api EXPO_PUBLIC_AUTH_URL=http://localhost:8787/auth npm start
//   adb reverse tcp:8787 tcp:8787        (Android emulator)
//
// Sign in with any email and the password "shelfhub". riya@example.com already has notes, messages and a verified college.
// mod@example.com is a moderator with a queue to work through.
// A password reset prints its link here instead of sending an email.
// New accounts are verified with the code 123456, and "taken@example.com" is always taken.
// Signing in with an unknown email that starts with "new" gives a member who still has to verify it.
//
// Failures on purpose
//   SLOW=800            delays every answer
//   OLD_API=1           leaves the like fields out of GET /notes/{id}, like a backend that doesn't have them yet
//   PROXY_BEARER=1      makes /api/shelf accept bearer tokens. Without it, /api/shelf behaves like the website's proxy today:
//                       it ignores bearer tokens, reads a cookie, checks Origin on writes and turns Spring's 401 into 502.
//   A note titled "Fails to like" returns 500 when liked, and a comment with "fail" in it is refused.
//   A PDF that contains the word REJECTME fails its check.
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";

const hour = 3600_000;
const seeds = [
  ["Rotational motion, solved from first principles", "JEE Main", "Physics", ["Rotational Motion"], "HANDWRITTEN", 0, 42, 128, 4.8, 31],
  ["Organic reaction mechanisms on one sheet", "NEET UG", "Chemistry", ["Organic Chemistry"], "CHEATSHEET", 0, 6, 342, 4.6, 58],
  ["Operating systems: scheduling to deadlocks", "GATE CS", "Operating System", ["CPU Scheduling", "Deadlock"], "NOTES", 14900, 88, 76, 4.9, 12],
  ["Indian polity, article by article", "UPSC CSE", "Polity", ["Constitution"], "NOTES", 0, 214, 1290, 4.7, 203],
  ["Fails to like", "CAT", "Quantitative Aptitude", ["Arithmetic"], "PYQ", 4900, 24, 9, null, 0],
  ["Human physiology diagrams with every label NCERT asks for, plus the ones examiners like to add", "NEET UG", "Biology", ["Human Physiology"], "HANDWRITTEN", 0, 67, 540, 4.4, 88],
  ["Integration techniques", "JEE Advanced", "Mathematics", ["Calculus"], "NOTES", 0, 35, 0, null, 0],
  ["Thermodynamics PYQs, 2010 to 2025", "GATE ME", "Thermodynamics", ["Second Law"], "PYQ", 9900, 120, 61, 4.2, 9],
  ["Modern history timeline", "SSC CGL", "General Awareness", ["Modern History"], "CHEATSHEET", 0, 4, 233, 4.5, 40],
];
const catalog = [
  { code: "calc-sci", category: "Electronics", subcategory: "Calculators", item: "Scientific calculator" },
  { code: "lamp", category: "Hostel", subcategory: "Lighting", item: "Study lamp" },
  { code: "coat", category: "Lab", subcategory: "Clothing", item: "Lab coat" },
];
const colleges = [
  { code: "C-1", id: "col1", name: "Mock Institute of Technology", district: "Pune", state: "Maharashtra", domain: "mit.ac.in" },
  { code: "C-2", id: "col2", name: "Sample College of Science", district: "Delhi", state: "Delhi", domain: "scs.ac.in" },
];
const offerings = [
  { degree: "B.Tech", branch: "Computer Science", alias: "CSE" }, { degree: "B.Tech", branch: "Mechanical Engineering", alias: "ME" }, { degree: "B.S.", branch: "Physics", alias: null },
];

class Problem extends Error { constructor(status, detail, code) { super(detail); this.status = status; this.code = code; } }
const bad = detail => { throw new Problem(400, detail); };
const unique = values => [...new Set(values.filter(Boolean))].sort();

function pdf(title, pages) {
  const objects = ["<</Type/Catalog/Pages 2 0 R>>", `<</Type/Pages/Kids[${Array.from({ length: pages }, (_, i) => `${4 + i * 2} 0 R`).join(" ")}]/Count ${pages}>>`, "<</Type/Font/Subtype/Type1/BaseFont/Times-Roman>>"];
  for (let page = 0; page < pages; page++) {
    const text = `BT /F1 22 Tf 60 760 Td (${title.replace(/[^\x20-\x7e]|[()\\]/g, "")}) Tj 0 -40 Td /F1 14 Tf (Page ${page + 1} of ${pages}) Tj ET`;
    objects.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F1 3 0 R>>>>/Contents ${5 + page * 2} 0 R>>`, `<</Length ${text.length}>>\nstream\n${text}\nendstream`);
  }
  let out = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => {
    const offset = out.length;
    out += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map(offset => String(offset).padStart(10, "0") + " 00000 n \n").join("")}`;
  return Buffer.from(out + `trailer\n<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`);
}

function cover(note) {
  const ink = ["#22405c", "#3a3a3a", "#5a2f2f"][note.id.length % 3];
  const lines = Array.from({ length: 13 }, (_, i) => `<path d="M22 ${86 + i * 16}q${20 + (i * 37) % 40} ${i % 2 ? 5 : -5} ${70 + (i * 53) % 90} 0" stroke="${ink}" stroke-width="2.4" fill="none" opacity=".72"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="188" height="256" viewBox="0 0 188 306"><rect width="188" height="306" fill="#fffef9"/><path d="M18 0v306" stroke="#e7a3a3"/><text x="24" y="40" font-family="serif" font-size="17" fill="${ink}">${note.subject.replace(/[<&]/g, "")}</text><text x="24" y="62" font-family="serif" font-size="12" fill="${ink}">${(note.topics?.[0] ?? "").replace(/[<&]/g, "")}</text>${lines}</svg>`;
}

function portrait(name) {
  const hue = [...name].reduce((sum, letter) => sum + letter.charCodeAt(0) * 7, 0) % 360;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160"><rect width="160" height="160" fill="hsl(${hue} 45% 78%)"/><circle cx="80" cy="62" r="30" fill="hsl(${hue} 40% 35%)"/><path d="M22 160a58 58 0 0 1 116 0" fill="hsl(${hue} 40% 35%)"/></svg>`);
}

/** Reads a multipart/form-data body into { name: { data, type } }. */
function parseForm(body, contentType) {
  const boundary = contentType.match(/boundary="?([^";]+)"?/)?.[1];
  if (!boundary) bad("Missing form boundary.");
  const fields = {}, mark = Buffer.from("--" + boundary);
  for (let start = body.indexOf(mark); start >= 0;) {
    const next = body.indexOf(mark, start + mark.length);
    if (next < 0) break;
    const part = body.subarray(start + mark.length + 2, next - 2);
    const split = part.indexOf("\r\n\r\n");
    const head = part.subarray(0, split).toString();
    const name = head.match(/name="([^"]+)"/)?.[1];
    if (name) fields[name] = { data: part.subarray(split + 4), type: head.match(/content-type:\s*([^\r\n]+)/i)?.[1] };
    start = next;
  }
  return fields;
}

export function createMock({ slow = 0, oldApi = false, proxyBearer = false, polls = 2, log = false } = {}) {
  const now = Date.now();
  const ago = hours => new Date(now - hours * hour).toISOString();
  /** Tests flip these to make the next answers fail. Counters run down to zero. */
  const faults = { rejectTokens: false, tokenDown: 0, partFails: 0, partExpired: 0, dropEtag: false, completeFails: 0, listingCreateLost: 0, storageDown: false, html: 0, failing: "" };
  const seen = { views: 0, requests: [], leaks: [], mints: 0 };

  const people = new Map();
  const accounts = new Map();
  function addPerson(id, username, displayName, extra = {}) {
    const person = { id, username, displayName, college: null, verifiedCollege: false, profile: { profileVersion: 0 }, following: new Set(), saved: new Set(), photo: null, ...extra };
    people.set(id, person);
    return person;
  }
  const home = { college: "C-1", verifiedCollege: true };
  addPerson("m0", "riya_reads", "Riya Sen", home);
  addPerson("m1", "arjun_v", "Arjun Verma", home);
  addPerson("m2", "meher", "Meher Kaur", home);
  addPerson("m3", "kabir_notes", "Kabir Anand Krishnamurthy");
  addPerson("m9", "shelf_mod", "Mira Moderator", { moderator: true });
  people.get("m0").profile = { profileVersion: 1, fullName: "Riya Sen", collegeCode: "C-1", collegeName: colleges[0].name, course: "B.Tech", specialisation: "Computer Science", about: "Second-year student who draws every diagram twice." };
  people.get("m0").saved.add("n3");
  accounts.set("riya@example.com", { email: "riya@example.com", password: "shelfhub", verified: true, id: "m0" });
  accounts.set("arjun@example.com", { email: "arjun@example.com", password: "shelfhub", verified: true, id: "m1" });
  accounts.set("mod@example.com", { email: "mod@example.com", password: "shelfhub", verified: true, id: "m9" });

  function addAccount(email, password, name, verified) {
    const id = "u" + (accounts.size + 1);
    addPerson(id, email.split("@")[0].replace(/\W/g, "_").toLowerCase() + id, name);
    const account = { email, password, verified, id };
    accounts.set(email, account);
    return account;
  }

  const listings = Array.from({ length: 52 }, (_, index) => {
    const [title, examName, subject, topics, materialType, priceMinor, pages, likes, rating, reviews] = seeds[index % seeds.length];
    const round = Math.floor(index / seeds.length);
    return {
      id: "n" + index, scope: "EXPLORE", title: round ? `${title}, part ${round + 1}` : title, subject, examName, topics, materialType, priceMinor, status: "APPROVED",
      description: "Written while preparing, then cleaned up for juniors. Each section starts with the idea, works one full example, and ends with the questions that catch people out.",
      publishedAt: ago(5 + index * 19), ownerId: index % 6 === 5 ? "m0" : "m1", revision: 1, assetId: "seed-" + index, institutionId: null, extraPhotoCount: 0,
      pages, baseLikes: likes, likedBy: new Set(), downloads: likes * 3 + 4, views: likes * 12, rating, reviewCount: reviews, reviews: new Map(),
    };
  });
  const seeded = (id, fields) => listings.push({ status: "APPROVED", publishedAt: ago(9), revision: 1, assetId: "seed-" + id, institutionId: "col1", extraPhotoCount: 0, pages: null, baseLikes: 0, likedBy: new Set(), downloads: 0, views: 0, rating: null, reviewCount: 0, reviews: new Map(), id, ...fields });
  seeded("c1", { scope: "CAMPUS_MATERIALS", title: "Data structures, mid-sem 2026", subject: "Data Structures", branch: "Computer Science", semester: 3, materialType: "MID_SEM", priceMinor: 0, ownerId: "m1", description: "Scanned paper with worked answers.", pages: 6 });
  seeded("c2", { scope: "CAMPUS_MATERIALS", title: "Fluid mechanics lab manual", subject: "Fluid Mechanics", branch: "Mechanical Engineering", semester: 4, materialType: "LAB_MANUAL", priceMinor: 0, ownerId: "m2", description: "All ten experiments with readings.", pages: 31 });
  seeded("i1", { scope: "CAMPUS_MARKETPLACE", title: "Scientific calculator", subject: "Marketplace", description: "Works perfectly. Cover included.", priceMinor: 45000, saleType: "NEGOTIABLE", itemCondition: "GOOD", marketplaceItemCode: "calc-sci", brandModel: "FX-991", pickupLocation: "Library gate", pickupPlaceId: "ChIJmocklibrary", extraPhotoCount: 2, ownerId: "m1" });
  seeded("i2", { scope: "CAMPUS_MARKETPLACE", title: "Lab coat, size M", subject: "Marketplace", description: "Used for one semester.", priceMinor: 0, saleType: "GIVEAWAY", itemCondition: "FAIR", marketplaceItemCode: "coat", pickupLocation: "Hostel 4", ownerId: "m0" });
  seeded("w1", { scope: "EXPLORE", title: "Electrochemistry in ten pages", subject: "Chemistry", examName: "JEE Main", topics: ["Electrochemistry"], institutionId: null, materialType: "NOTES", priceMinor: 0, ownerId: "m2", description: "Cells, Nernst and the tricky sign conventions.", pages: 10, status: "PENDING", publishedAt: null });
  seeded("w2", { scope: "CAMPUS_MARKETPLACE", title: "Drafting table", subject: "Marketplace", description: "Folds flat. One small scratch.", priceMinor: 120000, saleType: "FIXED_PRICE", itemCondition: "GOOD", pickupLocation: "Workshop block", extraPhotoCount: 1, ownerId: "m2", status: "PENDING", publishedAt: null });
  seeded("r1", { scope: "EXPLORE", title: "Scanned textbook, chapter 4", subject: "Physics", examName: "JEE Main", topics: ["Waves"], institutionId: null, materialType: "NOTES", priceMinor: 0, ownerId: "m0", description: "Chapter four.", pages: 18, status: "REJECTED", publishedAt: null });

  const comments = [];
  const comment = (materialId, id, authorId, content, hours, likes = 0, parentId = null) => {
    const row = { id, materialId, parentId, authorId, content, base: likes, likedBy: new Set(), createdAt: ago(hours), updatedAt: ago(hours) };
    comments.push(row);
    return row;
  };
  comment("n0", "c1", "m2", "The parallel axis section finally made this click. Is there a version with the rolling-without-slipping problems too?", 50, 14);
  comment("n0", "c2", "m1", "Yes, uploading it this weekend. @meher I will tag you there.", 48, 6, "c1");
  comment("n0", "c3", "m3", "Waiting for this one as well.", 30, 1, "c1");
  comment("n0", "c4", "m3", "Small slip on page 12: the moment of inertia of the disc should be half MR squared.", 20, 9);
  comment("n0", "c5", "m2", "Printed and stuck on my wall.", 3, 0);
  for (let index = 0; index < 24; index++) comment("n3", "p" + index, ["m1", "m2", "m3"][index % 3], "Article " + (12 + index) + " is explained better here than in my coaching notes.", index + 2, index % 5);

  let sequence = 100;
  const messages = [
    { id: 1, from: "m1", to: "m0", body: "Hi! Is the lab coat still available?", sent_at: ago(6), delivered: true, read: true },
    { id: 2, from: "m0", to: "m1", body: "Yes, it is.", sent_at: ago(5), delivered: true, read: true },
    { id: 3, from: "m1", to: "m0", body: "Great. Can we meet at the library?", sent_at: ago(1), delivered: false, read: false },
  ];
  const checks = new Map([
    ["w1", { status: "PENDING_REVIEW", reasons: ["Client scan requires review"], sampled: [1, 3, 5, 8, 10], flagged: [3], snippet: null }],
    ["w2", { status: "PENDING_REVIEW", reasons: ["First-time or unverified uploader"], sampled: [], flagged: [], snippet: null }],
  ]);
  const decisions = [{ id: 1, targetId: "r1", revision: 1, outcome: "REJECTED", reason: "These pages are copied from a published book.", createdAt: ago(30) }];
  const appeals = [];
  const pendingPhotos = [{ asset_id: "photo-new-m2", owner_id: "m2", moderation_status: "PENDING_REVIEW", flag_reason: "Server moderation is not configured" }];
  const directory = [{ id: "d1", memberId: "m3", kind: "INSTITUTION", institutionId: null, name: "Riverside Polytechnic", detail: "Government college in Nashik", status: "PENDING" }];
  const resets = new Map();
  const pickups = [{ id: "k1", listingId: "i2", listingTitle: "Lab coat, size M", buyerId: "m1", sellerId: "m0", status: "REQUESTED", meetingLocation: null, meetingTime: null }];
  const reports = [{ id: "q1", by: "m1", listingId: "n5", reason: "Two of the diagrams are labelled the wrong way round.", status: "PENDING", response: null, createdAt: ago(12) }], memberReviews = new Map();
  const files = new Map(), documents = new Map();
  const sessions = new Map(), tokens = new Map(), challenges = new Map(), verifiers = new Map();
  for (const id of ["m0", "m1", "m2"]) {
    people.get(id).photo = "photo-" + id;
    files.set("photo-" + id, { data: portrait(people.get(id).displayName), type: "image/svg+xml", owner: id, kind: "PHOTO" });
  }
  files.set("photo-new-m2", { data: portrait("Meher, new"), type: "image/svg+xml", owner: "m2", kind: "PHOTO" });
  let origin = "http://localhost";

  const encode = value => Buffer.from(JSON.stringify(value)).toString("base64url");
  const cookie = (name, value) => ({ "Set-Cookie": `__Secure-neon-auth.${name}=${value}; Path=/; HttpOnly; Secure; SameSite=None` });
  function startSession(account) {
    const id = "s." + randomUUID();
    sessions.set(id, account);
    return cookie("session_token", id);
  }
  const sessionOf = headers => sessions.get(headers.cookie?.match(/neon-auth\.session_token=([^;\s]+)/)?.[1]);
  function mint(account) {
    seen.mints++;
    const token = `${encode({ alg: "none" })}.${encode({ sub: account.id, email: account.email, emailVerified: account.verified, iss: origin, exp: Math.floor(Date.now() / 1000) + 900, jti: randomUUID() })}.mock`;
    tokens.set(token, { account, verified: account.verified });
    return token;
  }
  const link = (key, extra = "") => `${origin}/storage/${key}?signature=${randomUUID()}${extra}`;

  function auth(method, path, url, headers, body) {
    if (method === "POST" && !headers.origin) throw new Problem(403, "Missing or null Origin", "MISSING_OR_NULL_ORIGIN");
    switch (path) {
      case "/sign-in/email": {
        let account = accounts.get(body.email);
        if (body.password !== (account?.password ?? "shelfhub")) throw new Problem(401, "Invalid email or password", "INVALID_EMAIL_OR_PASSWORD");
        if (account && !account.verified && account.mustVerify) throw new Problem(403, "Email not verified", "EMAIL_NOT_VERIFIED");
        account ??= addAccount(body.email, body.password, body.email.split("@")[0], !body.email.startsWith("new"));
        return { json: { user: { email: account.email } }, headers: startSession(account) };
      }
      case "/sign-up/email":
        if (body.email === "taken@example.com" || accounts.has(body.email)) throw new Problem(422, "User already exists. Use another email.", "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL");
        addAccount(body.email, body.password, body.name, false).mustVerify = true;
        return { json: { token: null, user: { email: body.email, emailVerified: false } } };
      case "/email-otp/send-verification-otp": return { json: { success: true } };
      case "/email-otp/verify-email":
        if (body.otp !== "123456" || !accounts.has(body.email)) throw new Problem(400, "Invalid OTP", "INVALID_OTP");
        accounts.get(body.email).verified = true;
        return { json: { status: true, token: null, user: { emailVerified: true } } };
      case "/request-password-reset": {
        // Neon accepts only an address on a trusted website. Whether the account exists is never said.
        if (!body.redirectTo?.startsWith(headers.origin + "/")) throw new Problem(403, "Invalid redirectURL", "INVALID_REDIRECT_URL");
        if (accounts.has(body.email)) {
          const token = randomUUID().replaceAll("-", "");
          resets.set(token, body.email);
          if (log) console.log("Password reset: adb shell am start -a android.intent.action.VIEW -d 'shelfhub://reset-password?token=" + token + "'");
        }
        return { json: { status: true } };
      }
      case "/reset-password": {
        const account = accounts.get(resets.get(body.token));
        if (!account) throw new Problem(400, "Invalid token", "INVALID_TOKEN");
        if (!(body.newPassword?.length >= 8)) throw new Problem(400, "Password too short", "PASSWORD_TOO_SHORT");
        resets.delete(body.token);
        account.password = body.newPassword;
        return { json: { status: true } };
      }
      case "/token": {
        const account = sessionOf(headers);
        if (faults.tokenDown > 0) { faults.tokenDown--; throw new Problem(503, "Unavailable"); }
        if (!account) throw new Problem(401, "Unauthorized");
        return { json: { token: mint(account) } };
      }
      case "/sign-out":
        sessions.delete(headers.cookie?.match(/neon-auth\.session_token=([^;\s]+)/)?.[1]);
        return { json: { success: true } };
      case "/sign-in/social": {
        // Neon accepts only a trusted website address. The website then opens one of two fixed addresses in the app.
        const landing = headers.origin + "/mobile-auth/return";
        const target = { [landing]: "shelfhub://auth/google", [landing + "?preview=expo"]: "exp://127.0.0.1:8081/--/auth/google" }[body.callbackURL];
        if (body.provider !== "google" || !target || body.errorCallbackURL !== body.callbackURL) throw new Problem(403, "Invalid callbackURL", "INVALID_CALLBACKURL");
        const challenge = randomUUID(), state = randomUUID();
        challenges.set(state, { challenge, target });
        return { json: { url: `${origin}/auth/mock-google?state=${state}`, redirect: false }, headers: cookie("session_challenge", challenge) };
      }
      case "/mock-google": {
        // Plays Google, Neon's own callback and the website's return page: one approval, then back to the app with a one-time verifier.
        const started = challenges.get(url.searchParams.get("state"));
        if (!started) throw new Problem(400, "Unknown state");
        challenges.delete(url.searchParams.get("state"));
        const verifier = "v" + randomUUID();
        verifiers.set(verifier, started.challenge);
        return { status: 302, headers: { Location: started.target + "?neon_auth_session_verifier=" + verifier } };
      }
      case "/get-session": {
        const verifier = url.searchParams.get("neon_auth_session_verifier");
        const held = headers.cookie?.match(/neon-auth\.session_challenge=([^;\s]+)/)?.[1];
        if (!verifier || !held || verifiers.get(verifier) !== held) return { json: null };
        verifiers.delete(verifier);
        const account = accounts.get("google@example.com") ?? addAccount("google@example.com", randomUUID(), "Google Member", true);
        return { json: { session: { id: "x" }, user: { email: account.email } }, headers: startSession(account) };
      }
    }
    throw new Problem(404, "Not found");
  }

  function storage(method, key, url, headers, body) {
    // Signed links carry their own permission. Real storage rejects a request that adds another, and it would also be a leak.
    if (headers.authorization || headers.cookie) {
      seen.leaks.push(method + " " + key);
      throw new Problem(400, "Only one auth mechanism allowed");
    }
    if (faults.storageDown) throw new Problem(503, "Slow down");
    if (method === "PUT") {
      if (faults.partExpired > 0) { faults.partExpired--; throw new Problem(403, "Request has expired"); }
      if (faults.partFails > 0) { faults.partFails--; throw new Problem(500, "Internal error"); }
      const document = documents.get(key);
      const part = Number(url.searchParams.get("part"));
      if (!document || body.length !== Number(url.searchParams.get("size"))) throw new Problem(403, "Signature does not match");
      document.parts[part - 1] = body;
      return { headers: faults.dropEtag ? {} : { ETag: `"etag-${part}"` } };
    }
    const file = files.get(key);
    if (!file) throw new Problem(404, "NoSuchKey");
    return { raw: file.data, type: file.type };
  }

  function api(method, path, url, viewerToken, body, contentType) {
    const query = url.searchParams;
    const enabled = query.get("enabled") === "true";
    const me = viewerToken && people.get(viewerToken.account.id);
    const member = () => me ?? (() => { throw new Problem(401, "Sign in to continue."); })();
    const moderator = () => { member(); if (!me.moderator) throw new Problem(403, "Moderator access is required."); return me; };
    const reason = (value = body.reason) => { if (!value?.trim() || value.length > 800) bad("Check the value for reason."); return value.trim(); };
    const decided = (row, outcome) => decisions.unshift({ id: decisions.length + 1, targetId: row.id, revision: row.revision, outcome, reason: reason(), createdAt: new Date().toISOString() });
    const reported = ({ by, ...row }) => { const about = listings.find(item => item.id === row.listingId); return { ...row, reporterId: by, listingTitle: about?.title ?? null, listingScope: about?.scope ?? null }; };
    const verified = () => { member(); if (!viewerToken.verified) throw new Problem(403, "Verify your email first."); return me; };
    const campusOf = person => colleges.find(college => college.code === person?.college)?.id;
    const visible = row => row?.status === "APPROVED" && (row.scope !== "CAMPUS_MARKETPLACE" || (me && row.institutionId === campusOf(me)));
    const find = id => { const row = listings.find(item => item.id === id); if (!visible(row)) throw new Problem(404, "Listing unavailable."); return row; };
    const note = id => { const row = find(id); if (row.scope === "CAMPUS_MARKETPLACE") throw new Problem(404, "Note unavailable."); return row; };
    const owned = id => { member(); const row = listings.find(item => item.id === id && item.ownerId === me.id); if (!row) throw new Problem(404, "Listing unavailable."); return row; };
    /** The stored file behind a listing. Seeded listings get theirs when somebody first asks. */
    const attached = (row, photo = 0) => {
      const key = photo ? row.photos?.[photo - 1] ?? `${row.assetId}-${photo}` : row.assetId;
      if (!files.has(key)) files.set(key, row.scope === "CAMPUS_MARKETPLACE"
        ? { data: Buffer.from(cover({ ...row, id: row.id + "x".repeat(photo), subject: row.title, topics: [`Photo ${photo + 1}`] })), type: "image/svg+xml", owner: row.ownerId }
        : { data: pdf(row.title, row.pages ?? 3), type: "application/pdf", owner: row.ownerId });
      return key;
    };
    const metrics = row => ({ likes: row.baseLikes + row.likedBy.size, liked: Boolean(me && row.likedBy.has(me.id)), downloads: row.downloads, rating: row.rating, reviews: row.reviewCount, pages: row.pages });
    const response = ({ pages, baseLikes, likedBy, downloads, views, rating, reviewCount, reviews, photos, ...row }) => ({ scanInProgress: false, ...row });
    const card = row => { const { status, assetId, revision, institutionId, scanInProgress, ...rest } = response(row); return { ...rest, metrics: row.scope === "CAMPUS_MARKETPLACE" ? null : metrics(row) }; };
    const paged = (found, more) => {
      const page = Number(query.get("page") || 0), size = Number(query.get("size") || 12);
      return { items: found.slice(page * size, page * size + size).map(card), page, hasNext: found.length > (page + 1) * size, totalPages: Math.ceil(found.length / size), ...more };
    };
    const sorted = found => {
      const by = { NEWEST: (a, b) => b.publishedAt.localeCompare(a.publishedAt), PRICE_LOW: (a, b) => a.priceMinor - b.priceMinor, PRICE_HIGH: (a, b) => b.priceMinor - a.priceMinor }[query.get("sort")];
      return by ? [...found].sort(by) : found;
    };
    const summary = map => ({
      myReview: me && map.has(me.id) ? [map.get(me.id)] : [],
      distribution: [5, 4, 3, 2, 1].map(stars => ({ stars, votes: [...map.values()].filter(review => review.stars === stars).length })).filter(row => row.votes),
      reviews: [...map].map(([id, review]) => ({ display_name: people.get(id).displayName, ...review, reviewed_at: ago(1) })),
    });
    const review = () => { if (!(body.stars >= 1 && body.stars <= 5) || typeof body.body !== "string") bad("Check the value for stars."); return { stars: body.stars, body: body.body }; };
    let match;

    if (path === "/health") return { json: { status: "UP" } };
    if (path === "/capabilities") return { json: { assets: true, digitalCommerce: false } };
    if (path === "/marketplace/catalog") { member(); return { json: catalog }; }

    if (path === "/explore") {
      const get = key => query.get(key) ?? "", q = get("q").toLowerCase();
      const all = listings.filter(row => row.scope === "EXPLORE" && row.status === "APPROVED");
      const inExam = all.filter(row => (!q || [row.title, row.subject, row.examName, ...row.topics].join(" ").toLowerCase().includes(q))
        && (!get("examGroup") || row.examName.startsWith(get("examGroup"))) && (!get("exam") || row.examName === get("exam")));
      const found = inExam.filter(row => (!get("subject") || row.subject === get("subject")) && (!get("topic") || row.topics.includes(get("topic"))));
      return { json: paged(sorted(found), { exploreFilters: {
        exams: unique(all.map(row => row.examName)), subjects: unique(inExam.map(row => row.subject)),
        topics: unique(inExam.filter(row => !get("subject") || row.subject === get("subject")).flatMap(row => row.topics)),
      } }) };
    }
    if (path === "/campus") {
      const scope = query.get("scope"), q = (query.get("q") ?? "").toLowerCase();
      let college = query.get("collegeId");
      if (scope === "CAMPUS_MARKETPLACE") {
        if (!me) throw new Problem(403, "Sign in and select your college to browse Campus Marketplace.");
        college = campusOf(me);
        if (!college) throw new Problem(409, "Choose your college in your profile first.");
      } else if (query.get("allColleges") === "true") college = null;
      else college ??= campusOf(me) ?? null;
      const inScope = listings.filter(row => row.scope === scope && row.status === "APPROVED" && (!college || row.institutionId === college));
      const item = code => catalog.find(entry => entry.code === code);
      const found = inScope.filter(row => (!q || (row.title + " " + row.subject).toLowerCase().includes(q))
        && ["branch", "semester", "materialType", "saleType"].every(key => !query.get(key) || String(row[key]) === query.get(key))
        && (!query.get("condition") || row.itemCondition === query.get("condition"))
        && (!query.get("category") || item(row.marketplaceItemCode)?.category === query.get("category")));
      return { json: paged(sorted(found), { filters: scope === "CAMPUS_MATERIALS" ? {
        branches: unique(inScope.map(row => row.branch)), semesters: [...new Set(inScope.map(row => row.semester))].sort(),
        colleges: colleges.map(({ id, name }) => ({ id, name })), selectedCollegeId: college,
      } : null }) };
    }

    if (path === "/auth/me") {
      member();
      if (method === "PUT") { if (!body.displayName?.trim() || body.displayName.length > 80) bad("Check the value for displayName."); me.displayName = body.displayName.trim(); }
      return { json: { id: me.id, email: viewerToken.account.email, displayName: me.displayName, verified: viewerToken.verified, photoAssetId: me.photo, role: me.moderator ? "MODERATOR" : "MEMBER" } };
    }
    if (path === "/account/profile") {
      member();
      if (method === "PUT") {
        if (body.profileVersion !== me.profile.profileVersion) throw new Problem(409, "Your profile changed in another tab. Reload before saving again.");
        if (body.mobileNumber && !/^\+[1-9][0-9]{6,14}$/.test(body.mobileNumber)) bad("Check the value for mobileNumber.");
        me.profile = { ...body, profileVersion: body.profileVersion + 1 };
        if (!me.verifiedCollege) me.college = body.collegeCode ?? null;
      }
      const empty = { fullName: null, contactEmail: null, mobileNumber: null, collegeName: null, collegeCode: null, course: null, specialisation: null, semester: null, studyYear: null, graduationYear: null, about: null };
      return { json: { ...empty, ...me.profile } };
    }
    if (path === "/account/profile/photo" && method === "PUT") {
      verified();
      if (!files.has(body.assetId)) bad("Choose an available, scanned attachment of the correct type.");
      if (pendingPhotos.some(row => row.owner_id === me.id)) throw new Problem(409, "A profile photo is already awaiting review.");
      pendingPhotos.push({ asset_id: body.assetId, owner_id: me.id, moderation_status: "PENDING_REVIEW", flag_reason: body.clientFlagHint ? "Potential explicit content" : "Server moderation is not configured" });
      return { status: 202, json: { status: "PENDING_REVIEW" } };
    }
    if ((match = path.match(/^\/(?:account\/profile|messages\/people\/([\w-]+))\/photo\/([\w-]+)$/)) && method === "GET") {
      if (member() && (people.get(match[1] ?? me.id)?.photo !== match[2])) throw new Problem(404, "Profile photo unavailable.");
      return { status: 302, headers: { Location: link(match[2]) } };
    }
    if ((match = path.match(/^\/account\/college-verification(?:\/(email|confirm))?$/))) {
      member();
      const college = colleges.find(entry => entry.code === me.college);
      if (method === "DELETE") { me.verifiedCollege = false; return {}; }
      if (match[1] === "email") { if (!college || !body.email?.endsWith("@" + college.domain)) bad("Use an email address from your college."); return {}; }
      if (match[1] === "confirm") { if (body.otp !== "123456") bad("Incorrect or expired verification code."); me.verifiedCollege = true; return {}; }
      return { json: { code: college?.code ?? null, college: college?.name ?? null, status: me.verifiedCollege ? "VERIFIED" : "UNVERIFIED", method: null, reason: null, suggestedEmail: null, studentIdAvailable: false } };
    }
    if (path === "/institutions/catalog") { member(); return { json: colleges.filter(college => college.name.toLowerCase().includes((query.get("q") ?? "").toLowerCase())).map(({ code, name, district, state }) => ({ code, name, district, state })) }; }
    if (/^\/institutions\/catalog\/[\w-]+\/offerings$/.test(path)) { member(); return { json: offerings }; }

    if (path === "/assets" && method === "POST") {
      member();
      const form = parseForm(body, contentType);
      const kind = query.get("kind"), data = form.file?.data;
      if (!data?.length || data.length > (kind === "PDF" ? 25_000_000 : 8_000_000)) bad("The file is empty or too large.");
      const good = kind === "PDF" ? data.subarray(0, 5).toString() === "%PDF-" : data[0] === 0xff || data[0] === 0x89;
      if (!good) bad("The file could not be read as the selected type.");
      if (data.includes("REJECTME")) bad("The file did not pass malware screening.");
      const id = randomUUID();
      files.set(id, { data: Buffer.from(data), type: kind === "PDF" ? "application/pdf" : "image/jpeg", owner: me.id, kind, signals: form.clientModerationSignals?.data.toString() });
      return { json: { id, kind, sizeBytes: data.length } };
    }
    if (path === "/documents" && method === "POST") {
      member();
      const size = body.files?.[0]?.sizeBytes;
      if (body.type !== "PDF" || !(size > 0) || size > 256 * 1024 ** 2) bad("A document can contain up to 256 MiB.");
      const id = randomUUID();
      documents.set(id, { id, owner: me.id, size, status: "INITIATED", parts: [], polls: 0, signals: body.clientModerationSignals });
      return { status: 201, json: { id, status: "INITIATED" } };
    }
    if ((match = path.match(/^\/documents\/([\w-]+)(?:\/uploads\/1\/(urls|complete))?$/))) {
      member();
      const seedRow = listings.find(row => row.assetId === match[1] && row.ownerId === me.id);
      const document = documents.get(match[1]);
      if (!match[2] && !document && (seedRow || files.get(match[1])?.owner === me.id)) {
        if (!files.has(match[1])) files.set(match[1], { data: pdf(seedRow.title, seedRow.pages), type: "application/pdf", owner: me.id });
        return { json: { id: match[1], status: "READY", originalUrl: link(match[1]), errorReason: null } };
      }
      if (!document || document.owner !== me.id) throw new Problem(404, "Document unavailable.");
      const partSize = 8 * 1024 ** 2, count = Math.ceil(document.size / partSize);
      if (match[2] === "urls") {
        if (!["INITIATED", "UPLOADING"].includes(document.status)) throw new Problem(409, "This input is already closed.");
        document.status = "UPLOADING";
        return { json: { multipart: document.size > partSize, contentType: "application/pdf", expiresInSeconds: 600, targets: Array.from({ length: count }, (_, index) => {
          const sizeBytes = Math.min(partSize, document.size - index * partSize);
          return { partNumber: index + 1, offset: index * partSize, sizeBytes, url: link(document.id, `&part=${index + 1}&size=${sizeBytes}`) };
        }) } };
      }
      if (match[2] === "complete") {
        if (document.status === "UPLOADING") {
          if (body.etags.length !== count || body.etags.some((etag, index) => etag !== `"etag-${index + 1}"`)) bad("Provide one ETag per part, in part-number order.");
          document.data = Buffer.concat(document.parts);
          if (document.data.length !== document.size) bad("The stored size or content type differs from the upload declaration.");
          document.status = "PROCESSING";
        }
        if (faults.completeFails > 0) { faults.completeFails--; throw new Problem(503, "Cloud storage is temporarily unavailable."); }
        return { json: { id: document.id, status: document.status } };
      }
      if (document.status === "PROCESSING" && ++document.polls >= polls) {
        document.status = document.data.includes("REJECTME") ? "FAILED" : "READY";
        if (document.status === "READY") files.set(document.id, { data: document.data, type: "application/pdf", owner: me.id, kind: "PDF", signals: document.signals });
      }
      return { json: { id: document.id, status: document.status, errorReason: document.status === "FAILED" ? "This PDF did not pass its safety check." : null, originalUrl: document.status === "READY" ? link(document.id) : null } };
    }

    if (path === "/listings/check-text") { member(); if (/hentai/i.test(body.title + body.description)) bad("Explicit content is not allowed in listing details. Please revise the text."); return { status: 204 }; }
    if (path === "/listings/mine/counts") {
      member();
      const mine = listings.filter(row => row.ownerId === me.id), count = status => mine.filter(row => row.status === status).length;
      return { json: { published: count("APPROVED"), drafts: count("DRAFT") + count("REJECTED"), pending: count("PENDING"), saved: me.saved.size, views: mine.reduce((sum, row) => sum + row.views, 0), followers: [...people.values()].filter(person => person.following.has(me.id)).length, following: me.following.size } };
    }
    if (path === "/listings/mine") {
      member();
      const drafts = query.get("drafts") === "true", page = Number(query.get("page") || 0), title = (query.get("title") ?? "").toLowerCase();
      const mine = listings.filter(row => row.ownerId === me.id && ["DRAFT", "REJECTED", "ARCHIVED"].includes(row.status) === drafts
        && row.title.toLowerCase().includes(title) && (!query.get("scope") || row.scope === query.get("scope")));
      // One more than a page, which is how the server says there is another.
      const rows = mine.slice(page * 20, page * 20 + 21).map(response);
      for (const row of mine) if (row.scanInProgress) {
        row.scanInProgress = false;
        // A hint from the phone keeps the listing private until a person has looked.
        if (row.clientSignals?.some(signal => signal.clientFlagHint)) checks.set(row.id, { status: "PENDING_REVIEW", reasons: ["Client scan requires review"], sampled: row.clientSignals[0].sampledPages, flagged: [], snippet: null });
        else { row.status = "APPROVED"; row.publishedAt = new Date().toISOString(); }
      }
      return { json: rows };
    }
    if (path === "/listings" && method === "POST" || (method === "PUT" && (match = path.match(/^\/listings\/([\w-]+)$/)))) {
      member();
      const previous = match ? owned(match[1]) : undefined;
      if (previous && previous.revision !== body.revision) throw new Problem(409, "This draft has changed. Reload and try again.");
      if (!body.title?.trim() || !body.description?.trim()) bad("Check the value for title.");
      if (body.scope !== "EXPLORE" && !me.verifiedCollege) throw new Problem(403, "Verify your college before creating a campus listing.");
      if (body.scope !== "CAMPUS_MARKETPLACE" && (!body.materialType || !body.subject)) bad("Choose a material type.");
      if ((body.examName == null) !== (body.topics == null)) bad("Choose an exam and at least one topic.");
      if (body.publish && !body.assetId) bad("Add an attachment before publishing.");
      const wanted = [body.assetId, ...(body.extraPhotoIds ?? [])].filter(Boolean);
      for (const asset of wanted) {
        const taken = listings.some(row => row !== previous && [row.assetId, ...(row.photos ?? [])].includes(asset));
        if (taken || (files.get(asset)?.owner !== me.id && previous?.assetId !== asset)) bad("Choose an available, scanned attachment of the correct type.");
      }
      const row = previous ?? { id: randomUUID(), ownerId: me.id, baseLikes: 0, likedBy: new Set(), downloads: 0, views: 0, rating: null, reviewCount: 0, reviews: new Map(), publishedAt: null };
      const { publish, clientModerationSignals, extraPhotoIds, revision, ...fields } = body;
      Object.assign(row, fields, { subject: fields.subject ?? "Marketplace", institutionId: body.scope === "EXPLORE" ? null : campusOf(me), photos: extraPhotoIds ?? row.photos ?? [], revision: (previous?.revision ?? 0) + 1,
        status: publish ? "PENDING" : "DRAFT", scanInProgress: publish, pages: 3, clientSignals: clientModerationSignals });
      row.extraPhotoCount = row.photos.length;
      if (!previous) listings.push(row);
      if (!previous && faults.listingCreateLost > 0) { faults.listingCreateLost--; return { drop: true }; }
      return { json: response(row) };
    }
    if ((match = path.match(/^\/listings\/([\w-]+)\/attachment$/))) {
      member();
      const row = listings.find(item => item.id === match[1]), photo = Number(query.get("photo") || 0);
      if (!row || (row.ownerId !== me.id && !(me.moderator && row.status === "PENDING")) || row.status === "ARCHIVED" || !row.assetId) throw new Problem(404, "Attachment unavailable.");
      if (photo > row.extraPhotoCount) throw new Problem(404, "Photo unavailable.");
      return { status: 302, headers: { Location: link(attached(row, photo)) } };
    }
    if (method === "POST" && (match = path.match(/^\/listings\/([\w-]+)\/(publish|archive)$/))) {
      const row = owned(match[1]);
      if (match[2] === "archive") { row.status = "ARCHIVED"; row.assetId = null; return { json: response(row) }; }
      if (row.status !== "DRAFT" || row.revision !== body.revision) throw new Problem(409, "This draft has changed. Refresh My Stuff before publishing.");
      if (!row.assetId) bad("Add an attachment before publishing.");
      Object.assign(row, { status: "PENDING", scanInProgress: true });
      return { json: response(row) };
    }
    if ((match = path.match(/^\/listings\/([\w-]+)$/))) {
      const row = owned(match[1]);
      if (method === "DELETE") { listings.splice(listings.indexOf(row), 1); return { status: 204 }; }
      return { json: response(row) };
    }

    if (path === "/saved-notes") { member(); const offset = Number(query.get("offset") || 0); return { json: [...me.saved].filter(id => listings.some(row => row.id === id)).slice(offset, offset + 50).map(id => listings.find(row => row.id === id)).map(row => ({ id: row.id, title: row.title, scope: row.scope, published_at: row.publishedAt })) }; }
    if ((match = path.match(/^\/campus\/([\w-]+)\/preview$/))) {
      member();
      const row = note(match[1]), key = "cover-" + row.id;
      if (row.scope !== "CAMPUS_MATERIALS") throw new Problem(404, "Preview unavailable.");
      files.set(key, { data: Buffer.from(cover(row)), type: "image/svg+xml" });
      return { status: 302, headers: { Location: link(key) } };
    }
    if ((match = path.match(/^\/explore\/([\w-]+)\/preview$/))) return { type: "image/svg+xml", raw: Buffer.from(cover(note(match[1]))) };
    if ((match = path.match(/^\/(?:published\/([\w-]+)\/file|notes\/([\w-]+)\/download)$/))) {
      // Spring serves the file of anything published by its id. Only the pages that list items check the college.
      const row = match[1] ? listings.find(item => item.id === match[1] && item.status === "APPROVED") ?? find(match[1]) : find(match[2]), preview = query.get("preview") === "true";
      if (row.priceMinor && row.scope !== "CAMPUS_MARKETPLACE" && !preview && !(match[2] && me?.id === row.ownerId)) throw new Problem(403, "Only the preview is available for paid materials.");
      if (match[2]) row.downloads++;
      const photo = Number(query.get("photo") || 0);
      if (photo > row.extraPhotoCount) throw new Problem(404, "Photo unavailable.");
      if (!preview) return { status: 302, headers: { Location: link(attached(row, photo)) } };
      const key = row.id + "-preview";
      if (!files.has(key)) files.set(key, { data: pdf(row.title, 5), type: "application/pdf" });
      return { status: 302, headers: { Location: link(key) } };
    }
    if ((match = path.match(/^\/notes\/([\w-]+)$/))) {
      const row = note(match[1]), author = people.get(row.ownerId), ratings = summary(row.reviews);
      if (query.get("opened") === "true") { row.views++; seen.views++; }
      return { json: {
        note: response(row), owned: me?.id === row.ownerId, signedIn: Boolean(me), file: { bytes: (row.pages ?? 3) * 61_000, pages: row.pages },
        author: {
          display_name: author.displayName, verified: true, uploads: listings.filter(item => item.ownerId === author.id && item.status === "APPROVED").length, downloads: 4100, saved: Boolean(me?.saved.has(row.id)),
          followers: 310 + [...people.values()].filter(person => person.following.has(author.id)).length, following: Boolean(me?.following.has(author.id)), rating: 4.1, rating_count: 90, created_at: ago(9000),
        },
        activity: { views: row.views, downloads: row.downloads, ...(!oldApi && { likes: metrics(row).likes, liked: metrics(row).liked }) },
        related: listings.filter(item => item.scope === row.scope && item.subject === row.subject && item.id !== row.id && item.status === "APPROVED").slice(0, 4).map(({ id, title }) => ({ id, title })),
        ...ratings,
      } };
    }
    if (method === "PUT" && (match = path.match(/^\/notes\/([\w-]+)\/(like|bookmark|follow|rating)$/))) {
      member();
      const row = note(match[1]), own = row.ownerId === me.id;
      if (match[2] === "like") {
        if (row.title.startsWith("Fails")) throw new Problem(500, "Your like wasn’t saved. Try again.");
        if (enabled) row.likedBy.add(me.id); else row.likedBy.delete(me.id);
        return { json: { likes: metrics(row).likes } };
      }
      if (match[2] === "rating") { if (own) bad("Choose a note by another author."); row.reviews.set(me.id, review()); return {}; }
      if (match[2] === "follow" && own) bad("You cannot follow yourself.");
      const [set, key] = match[2] === "bookmark" ? [me.saved, row.id] : [me.following, row.ownerId];
      if (enabled) set.add(key); else set.delete(key);
      return {};
    }
    if ((match = path.match(/^\/notes\/([\w-]+)\/comments(?:\/([\w-]+))?(\/like)?$/))) {
      const [, noteId, id, like] = match;
      note(noteId);
      const shape = ({ base, likedBy, ...row }) => ({ ...row, likesCount: base + likedBy.size, isLikedByCurrentUser: Boolean(me && likedBy.has(me.id)), mentions: [...row.content.matchAll(/@(\w+)/g)].map(found => found[1].toLowerCase()).filter(name => [...people.values()].some(person => person.username === name)) });
      const person = ({ id, username, displayName }) => ({ id, username, displayName });
      if (!id && method === "GET") {
        const shown = comments.filter(row => row.materialId === noteId);
        return { json: { viewerId: me?.id ?? null, people: Object.fromEntries([...new Set(shown.map(row => row.authorId))].map(key => [key, person(people.get(key))])), comments: shown.map(shape) } };
      }
      member();
      if (id === "suggestions") return { json: [...people.values()].filter(row => row.username.startsWith(query.get("q").toLowerCase())).map(person) };
      if (method === "POST") {
        if (body.content.includes("fail")) throw new Problem(500, "Your comment wasn’t posted. Try again.");
        const created = comment(noteId, "c" + sequence++, me.id, body.content, 0, 0, body.parentId);
        created.createdAt = created.updatedAt = new Date().toISOString();
        return { json: shape(created) };
      }
      const current = comments.find(row => row.id === id && row.materialId === noteId);
      if (!current) throw new Problem(404, "That comment was deleted.");
      if (like) { if (enabled) current.likedBy.add(me.id); else current.likedBy.delete(me.id); return { json: shape(current) }; }
      if (current.authorId !== me.id && !(method === "DELETE" && listings.find(row => row.id === noteId).ownerId === me.id)) throw new Problem(403, "Access denied.");
      if (method === "DELETE") {
        for (let i = comments.length - 1; i >= 0; i--) if (comments[i].id === id || comments[i].parentId === id) comments.splice(i, 1);
        return {};
      }
      Object.assign(current, { content: body.content, updatedAt: new Date().toISOString() });
      return { json: shape(current) };
    }

    if ((match = path.match(/^\/members\/([\w-]+)(?:\/(follow|rating))?$/))) {
      const person = people.get(match[1]) ?? [...people.values()].find(row => row.username === match[1].toLowerCase());
      if (!person) throw new Problem(404, "Member profile unavailable.");
      if (!memberReviews.has(person.id)) memberReviews.set(person.id, new Map());
      if (match[2]) {
        // Spring reads a profile by id or username, but takes only the id for changes.
        if (!people.has(match[1])) bad("Check the value for id.");
        if (member().id === person.id) bad("Choose another member.");
        if (match[2] === "rating") memberReviews.get(person.id).set(me.id, review());
        else if (enabled) me.following.add(person.id); else me.following.delete(person.id);
        return {};
      }
      const shared = listings.filter(row => row.ownerId === person.id && row.status === "APPROVED"), notes = shared.filter(row => row.scope === "EXPLORE");
      return { json: {
        id: person.id, display_name: person.displayName, username: person.username, created_at: ago(9000), about: person.profile.about ?? null, contact_email: person.profile.contactEmail ?? null,
        college_name: person.profile.collegeName ?? null, course: person.profile.course ?? null, specialisation: person.profile.specialisation ?? null, semester: null, study_year: null, graduation_year: null,
        campus_verified: person.verifiedCollege, following: Boolean(me?.following.has(person.id)), followers: [...people.values()].filter(row => row.following.has(person.id)).length, public_uploads: notes.length,
        notes: notes.map(row => ({ id: row.id, title: row.title, subject: row.subject, price_minor: row.priceMinor, published_at: row.publishedAt, pages: row.pages, saves: 0, saved: Boolean(me?.saved.has(row.id)), rating: row.rating })),
        marketplace: shared.filter(row => row.scope === "CAMPUS_MARKETPLACE" && me && row.institutionId === campusOf(me)).map(row => ({ id: row.id, title: row.title, item_condition: row.itemCondition, price_minor: row.priceMinor, pickup_location: row.pickupLocation })),
        ratings: summary(memberReviews.get(person.id)), signedIn: Boolean(me), canMessage: Boolean(me && me.id !== person.id),
      } };
    }

    const entry = row => {
      const outgoing = row.from === me.id, peer = people.get(outgoing ? row.to : row.from);
      return { id: row.id, body: row.body, filename: row.filename ?? null, sent_at: row.sent_at, outgoing, delivered: row.delivered, unread: !row.read, peer: peer.id, peer_name: peer.displayName, display_name: outgoing ? me.displayName : peer.displayName, peer_photo_asset_id: peer.photo };
    };
    if (path === "/messages/people") { member(); const q = query.get("q").toLowerCase(); return { json: [...people.values()].filter(row => row.id !== me.id && (row.username.includes(q) || row.displayName.toLowerCase().includes(q))).map(row => ({ id: row.id, display_name: row.displayName, username: row.username, photo_asset_id: row.photo })) }; }
    if ((match = path.match(/^\/messages\/people\/([\w-]+)$/))) { member(); const row = people.get(match[1]); if (!row) throw new Problem(404, "Member unavailable."); return { json: { id: row.id, displayName: row.displayName, username: row.username, photoAssetId: row.photo } }; }
    if (path === "/messages/unread") { member(); return { json: messages.filter(row => row.to === me.id && !row.read).length }; }
    if (path === "/messages/delivered") { member(); for (const row of messages) if (row.to === me.id && body.ids.includes(row.id)) row.delivered = true; return {}; }
    if ((match = path.match(/^\/messages\/files\/(\d+)$/))) {
      member();
      const row = messages.find(item => item.id === Number(match[1]) && [item.from, item.to].includes(me.id));
      if (!row?.attachment) throw new Problem(404, "Attachment unavailable.");
      return { status: 302, headers: { Location: link(row.attachment) } };
    }
    if (path === "/messages") {
      member();
      const latest = new Map();
      for (const row of messages) if ([row.from, row.to].includes(me.id)) latest.set(row.from === me.id ? row.to : row.from, row);
      const undelivered = peer => messages.findLast(row => row.from === peer && row.to === me.id && !row.delivered)?.id;
      return { json: [...latest].sort((a, b) => b[1].id - a[1].id).slice(Number(query.get("offset") || 0)).slice(0, 50).map(([peer, row]) => ({
        ...entry(row), display_name: people.get(peer).displayName, photo_asset_id: people.get(peer).photo, delivery_id: undelivered(peer), unread_count: messages.filter(item => item.from === peer && item.to === me.id && !item.read).length,
      })) };
    }
    if ((match = path.match(/^\/messages\/([\w-]+)(\/read)?$/))) {
      member();
      const peer = match[1];
      if (!people.has(peer) || peer === me.id) throw new Problem(404, "Member unavailable.");
      if (match[2]) { for (const row of messages) if (row.from === peer && row.to === me.id && row.id <= Number(query.get("through"))) row.read = row.delivered = true; return {}; }
      if (method === "POST") {
        if (!body.body?.trim() && !body.attachment) bad("Write a message or attach a file.");
        if (body.attachment && files.get(body.attachment)?.owner !== me.id) bad("Choose an available, scanned attachment of the correct type.");
        messages.push({ id: sequence++, from: me.id, to: peer, body: body.body ?? "", attachment: body.attachment, filename: body.filename, sent_at: new Date().toISOString(), delivered: false, read: false });
        return {};
      }
      const before = Number(query.get("before") ?? Infinity);
      return { json: messages.filter(row => [row.from, row.to].includes(me.id) && [row.from, row.to].includes(peer) && row.id < before).slice(-50).reverse().map(entry) };
    }

    const offered = row => { const item = listings.find(entry => entry.id === row.listingId); return { ...row, pickupLocation: item?.pickupLocation ?? null, pickupPlaceId: item?.pickupPlaceId ?? null }; };
    if (path === "/pickup") {
      if (method === "POST") {
        verified();
        const row = find(body.listingId);
        if (row.scope !== "CAMPUS_MARKETPLACE" || row.ownerId === me.id) bad("Choose a campus item offered by another seller.");
        if (pickups.some(item => item.listingId === row.id && ["REQUESTED", "ACCEPTED"].includes(item.status))) throw new Problem(409, "This item is already reserved.");
        pickups.push({ id: "k" + sequence++, listingId: row.id, listingTitle: row.title, buyerId: me.id, sellerId: row.ownerId, status: "REQUESTED", meetingLocation: null, meetingTime: null });
        return { json: offered(pickups.at(-1)) };
      }
      member();
      return { json: pickups.filter(row => [row.buyerId, row.sellerId].includes(me.id) && (!query.get("peer") || [row.buyerId, row.sellerId].includes(query.get("peer")))).map(offered) };
    }
    if ((match = path.match(/^\/pickup\/([\w-]+)$/))) {
      verified();
      const row = pickups.find(item => item.id === match[1] && [item.buyerId, item.sellerId].includes(me.id));
      if (!row) throw new Problem(404, "Pickup request unavailable.");
      const seller = row.sellerId === me.id;
      const allowed = { ACCEPTED: seller && row.status === "REQUESTED", DECLINED: seller && row.status === "REQUESTED", COLLECTED: seller && row.status === "ACCEPTED", CANCELLED: ["REQUESTED", "ACCEPTED"].includes(row.status) }[body.status];
      if (!allowed) throw new Problem(409, "This pickup cannot move to the selected status.");
      if (body.status === "ACCEPTED" && (!body.meetingLocation?.trim() || !(Date.parse(body.meetingTime) > Date.now()))) bad("Provide a public meeting location and a future time.");
      Object.assign(row, { status: body.status, ...(body.status === "ACCEPTED" && { meetingLocation: body.meetingLocation, meetingTime: body.meetingTime }) });
      return { json: offered(row) };
    }
    if ((match = path.match(/^\/moderation\/listings\/([\w-]+)\/reports$/))) {
      verified();
      find(match[1]);
      if (reports.some(row => row.by === me.id && row.listingId === match[1] && row.status === "PENDING")) throw new Problem(409, "This change conflicts with an existing record.");
      reports.push({ id: randomUUID(), by: me.id, listingId: match[1], reason: reason(), status: "PENDING", response: null, createdAt: new Date().toISOString() });
      return {};
    }
    if (path === "/moderation/mine") { member(); return { json: { reports: reports.filter(row => row.by === me.id).map(reported), appeals: appeals.filter(row => row.memberId === me.id) } }; }
    if ((match = path.match(/^\/moderation\/listings\/([\w-]+)\/history$/))) {
      verified();
      if (!me.moderator) owned(match[1]);
      return { json: decisions.filter(row => row.targetId === match[1]) };
    }
    if ((match = path.match(/^\/moderation\/decisions\/(\d+)\/appeals$/))) {
      verified();
      const decision = decisions.find(row => row.id === Number(match[1]) && ["REJECTED", "ARCHIVED"].includes(row.outcome));
      if (!decision) throw new Problem(404, "This decision cannot be appealed.");
      owned(decision.targetId);
      if (appeals.some(row => row.decisionId === decision.id)) throw new Problem(409, "This change conflicts with an existing record.");
      appeals.push({ id: randomUUID(), decisionId: decision.id, memberId: me.id, reason: reason(), status: "PENDING", response: null, createdAt: new Date().toISOString() });
      return {};
    }
    if (path === "/moderation/queue") {
      moderator();
      const waiting = listings.filter(row => row.status === "PENDING");
      return { json: { listings: waiting.map(response), sellers: [], reports: reports.filter(row => row.status === "PENDING").map(reported), appeals: appeals.filter(row => row.status === "PENDING"),
        contentChecks: waiting.filter(row => checks.has(row.id)).map(row => {
          const check = checks.get(row.id);
          return { listing_id: row.id, moderation_status: check.status, moderation_provider: "MOCK", sampled_pages: JSON.stringify(check.sampled), flagged_page_numbers: JSON.stringify(check.flagged), flag_reasons: JSON.stringify(check.reasons), text_snippet: check.snippet, moderated_at: null };
        }) } };
    }
    if ((match = path.match(/^\/moderation\/listings\/([\w-]+)(\/takedown)?$/)) && method === "POST") {
      moderator();
      const row = listings.find(item => item.id === match[1]);
      if (!row) throw new Problem(404, "Listing unavailable.");
      if (match[2]) {
        if (row.status !== "APPROVED") throw new Problem(409, "Only published listings can be taken down.");
        decided(row, "ARCHIVED");
        row.status = "ARCHIVED";
        return {};
      }
      if (row.revision !== body.revision) throw new Problem(409, "The listing revision has changed.");
      if (row.status !== "PENDING") throw new Problem(409, "The listing is no longer under review.");
      if (!["APPROVED", "REJECTED"].includes(body.outcome)) bad("Choose a valid review outcome.");
      decided(row, body.outcome);
      Object.assign(row, { status: body.outcome, scanInProgress: false, ...(body.outcome === "APPROVED" && { publishedAt: new Date().toISOString() }) });
      return {};
    }
    if ((match = path.match(/^\/moderation\/(reports|appeals)\/([\w-]+)$/))) {
      moderator();
      const row = (match[1] === "reports" ? reports : appeals).find(item => item.id === match[2] && item.status === "PENDING");
      if (!row) throw new Problem(409, `This ${match[1].slice(0, -1)} is no longer pending.`);
      Object.assign(row, { response: reason(), status: body.accepted ? match[1] === "reports" ? "RESOLVED" : "UPHELD" : "DISMISSED" });
      return {};
    }
    if (path === "/moderation/photos") { moderator(); return { json: pendingPhotos }; }
    if ((match = path.match(/^\/moderation\/photos\/([\w-]+)(\/preview)?$/))) {
      moderator();
      const row = pendingPhotos.find(item => item.asset_id === match[1]);
      if (match[2]) { if (!row) throw new Problem(404, "Photo unavailable."); return { status: 302, headers: { Location: link(row.asset_id) } }; }
      if (!row) throw new Problem(409, "Photo is no longer awaiting review.");
      reason();
      if (body.accepted) people.get(row.owner_id).photo = row.asset_id;
      pendingPhotos.splice(pendingPhotos.indexOf(row), 1);
      return {};
    }
    if (path === "/institutions/review") { moderator(); return { json: directory }; }
    if ((match = path.match(/^\/institutions\/review\/([\w-]+)$/))) {
      moderator();
      const row = directory.find(item => item.id === match[1]);
      if (!row) throw new Problem(409, "This request is no longer pending.");
      if (body.approved && row.kind !== "AFFILIATION" && !body.verifiedValue?.trim()) bad("Enter the verified value.");
      directory.splice(directory.indexOf(row), 1);
      return {};
    }
    throw new Problem(404, "Not Found");
  }

  /** Spring's view: a bad token is refused even on public routes, and no token means a guest. */
  function spring(method, path, url, authorization, body, contentType) {
    // While a test names a part of an address here, requests to it fail.
    if (faults.failing && (path + url.search).includes(faults.failing)) throw new Problem(500, "Something went wrong. Try again.");
    let viewer;
    if (authorization !== undefined) {
      viewer = authorization.startsWith("Bearer ") ? tokens.get(authorization.slice(7)) : undefined;
      if (!viewer || faults.rejectTokens) throw new Problem(401, "Sign in to continue.");
    }
    return api(method, path, url, viewer, body, contentType);
  }

  /** The website's /api/shelf, as checked in at frontend/src/app/api/shelf/[...path]/route.ts. */
  function proxy(method, path, url, headers, body) {
    if (proxyBearer && headers.authorization !== undefined) return spring(method, path, url, headers.authorization, body, headers["content-type"]);
    if (method !== "GET" && headers.origin !== "https://shelfhub.in") throw new Problem(403, "This request must originate from Shelf.");
    const account = sessionOf(headers);
    const open = method === "GET" && /^\/(explore|campus|capabilities|health|institutions|members\/[\w-]+|published\/[\w-]+\/file|explore\/[\w-]+\/preview|notes\/[\w-]+(\/(download|comments))?)$/.test(path);
    if (!account && !open) throw new Problem(401, "Sign in to continue.");
    try {
      return spring(method, path, url, account && "Bearer " + mint(account), body, headers["content-type"]);
    } catch (error) {
      if (error.status === 401) throw new Problem(502, "Neon signed you in, but Shelf could not validate the session. Check that both apps use the same Neon branch.");
      throw error;
    }
  }

  const server = createServer((request, response) => {
    const chunks = [];
    request.on("data", chunk => chunks.push(chunk));
    request.on("end", () => setTimeout(() => {
      const url = new URL(request.url, origin), { pathname } = url, { method, headers } = request;
      const raw = Buffer.concat(chunks);
      let status = 200, result;
      try {
        const body = raw.length && headers["content-type"]?.includes("application/json") ? JSON.parse(raw) : raw;
        if (faults.html > 0) { faults.html--; result = { raw: Buffer.from("<html>Sign in to this Wi-Fi</html>"), type: "text/html" }; }
        else if (pathname.startsWith("/auth/")) result = auth(method, pathname.slice(5), url, headers, body);
        else if (pathname.startsWith("/storage/")) result = storage(method, pathname.slice(9), url, headers, raw);
        else if (pathname.startsWith("/api/shelf/")) result = proxy(method, pathname.slice(10), url, headers, body);
        else if (pathname.startsWith("/api/")) result = spring(method, pathname.slice(4), url, headers.authorization, body, headers["content-type"]);
        else throw new Problem(404, "Not found");
        status = result.status ?? 200;
      } catch (error) {
        status = error.status ?? 500;
        result = { json: { detail: error.message, message: error.message, code: error.code } };
      }
      seen.requests.push({ method, path: pathname, status });
      if (log) console.log(method, pathname, status);
      if (result.drop) return request.socket.destroy();
      const type = result.type ?? ("json" in result ? "application/json" : undefined);
      response.writeHead(status, { ...(type && { "Content-Type": type }), ...result.headers });
      response.end(result.raw ?? ("json" in result ? JSON.stringify(result.json) : undefined));
    }, slow));
  });

  return {
    faults, seen, sessions, tokens, listings, documents, files, messages, resets, people,
    /** Ends a member's sessions on the server, as an admin or another device would. */
    revoke: email => { for (const [id, account] of sessions) if (account.email === email) sessions.delete(id); tokens.clear(); },
    /** Makes every issued token invalid while the sessions stay good, like a key rotation. */
    rotateKeys: () => tokens.clear(),
    listen: (port = 0) => new Promise(resolve => server.listen(port, "127.0.0.1", () => {
      origin = "http://localhost:" + server.address().port;
      resolve(origin);
    })),
    close: () => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }),
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const { OLD_API, PORT, PROXY_BEARER, SLOW } = process.env;
  const mock = createMock({ slow: Number(SLOW ?? 0), oldApi: Boolean(OLD_API), proxyBearer: Boolean(PROXY_BEARER), log: true });
  console.log("Mock ShelfHub on " + await mock.listen(Number(PORT ?? 8787)));
}
