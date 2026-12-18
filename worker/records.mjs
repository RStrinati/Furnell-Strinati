import { check } from "./auth.mjs";
// Project and quotation records live in the Studio Durable Object's SQLite
// database. Google Sheets keeps a readable mirror in 'Studio Projects' and
// 'Quotes' (same columns as before), rewritten after each change.
//
// Rows keep the sheet layout so the rest of Studio reads them unchanged:
//   project: [id, version, brief, design, updated, flow]  (JSON text cells)
//   quote:   [ref, rev, id, client, issued, status, ...]   (record() order)
const LIMIT = 1_000_000,
  FILE_LIMIT = 1_900_000;
export function records(storage) {
  const sql = storage.sql,
    rows = (q, ...b) => [...sql.exec(q, ...b)];
  sql.exec(
    "CREATE TABLE IF NOT EXISTS project (id TEXT PRIMARY KEY, version INTEGER NOT NULL, brief TEXT, design TEXT, updated TEXT, flow TEXT, stage TEXT, mirrored INTEGER NOT NULL DEFAULT 0)",
  );
  sql.exec(
    "CREATE TABLE IF NOT EXISTS quote (ref TEXT PRIMARY KEY, id TEXT NOT NULL, rev INTEGER NOT NULL, cells TEXT NOT NULL, mirrored INTEGER NOT NULL DEFAULT 0)",
  );
  sql.exec("CREATE TABLE IF NOT EXISTS imported (id TEXT PRIMARY KEY, at TEXT NOT NULL)");
  // Uploaded files (customer DXFs), stored once by SHA-256 so a frozen
  // quotation keeps pointing at exactly the file it was priced with.
  sql.exec("CREATE TABLE IF NOT EXISTS file (hash TEXT PRIMARY KEY, name TEXT NOT NULL, body TEXT NOT NULL, at TEXT NOT NULL)");
  // Client links: one unguessable token per quotation revision, which a
  // founder turns on or off. The client's online response is kept with it.
  sql.exec(
    "CREATE TABLE IF NOT EXISTS share (token TEXT PRIMARY KEY, id TEXT NOT NULL, ref TEXT NOT NULL, at TEXT NOT NULL, by TEXT NOT NULL, test INTEGER NOT NULL DEFAULT 0, revoked TEXT, response TEXT)",
  );
  // Larger uploads (3D models, drawing PDFs): base64 in parts under 2 MB, by SHA-256 of the whole file.
  sql.exec("CREATE TABLE IF NOT EXISTS blob (hash TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL, size INTEGER NOT NULL, parts INTEGER NOT NULL, done INTEGER NOT NULL DEFAULT 0, at TEXT NOT NULL)");
  sql.exec("CREATE TABLE IF NOT EXISTS blob_part (hash TEXT NOT NULL, n INTEGER NOT NULL, body TEXT NOT NULL, PRIMARY KEY (hash, n))");
  // Estimate templates saved by the founders (sections and lines only).
  sql.exec("CREATE TABLE IF NOT EXISTS template (name TEXT PRIMARY KEY, body TEXT NOT NULL, at TEXT NOT NULL, by TEXT NOT NULL)");
  const text = (v) => (v == null || v === "" ? null : String(v));
  const shareRow = (r) => r && { ...r, response: r.response ? JSON.parse(r.response) : null };
  const asRow = (p) => p && [p.id, p.version, p.brief ?? "", p.design ?? "", p.updated ?? "", p.flow ?? ""];
  const one = (id) => rows("SELECT * FROM project WHERE id = ?", id)[0];
  const sized = (...cells) =>
    check(cells.every((c) => c == null || c.length < LIMIT), "Record too large to store", 413);
  return {
    imported: (id) => rows("SELECT 1 FROM imported WHERE id = ?", id).length > 0,
    // First open of a job since the move: copy its rows from the sheets.
    // They are already in the sheets, so they start out mirrored.
    adopt(id, project, quotes) {
      if (project)
        sql.exec(
          "INSERT INTO project (id, version, brief, design, updated, flow, mirrored) VALUES (?, ?, ?, ?, ?, ?, 1)",
          id,
          Number(project[1] || 0),
          text(project[2]),
          text(project[3]),
          text(project[4]),
          text(project[5]),
        );
      for (const q of quotes)
        sql.exec(
          "INSERT INTO quote (ref, id, rev, cells, mirrored) VALUES (?, ?, ?, ?, 1)",
          q[0],
          id,
          Number(q[1]) || 0,
          JSON.stringify(q),
        );
      sql.exec("INSERT INTO imported (id, at) VALUES (?, ?)", id, new Date().toISOString());
    },
    project: (id) => asRow(one(id)),
    quotes: (id) =>
      rows("SELECT cells FROM quote WHERE id = ? ORDER BY rev, ref", id).map((r) => JSON.parse(r.cells)),
    // Save a new project version. stage: Jobs stage to write, or null.
    saveProject(id, { version, brief, design, flow }, stage) {
      sized(brief, design, flow);
      sql.exec(
        "INSERT INTO project (id, version, brief, design, updated, flow, stage, mirrored) VALUES (?, ?, ?, ?, ?, ?, ?, 0) " +
          "ON CONFLICT(id) DO UPDATE SET version = excluded.version, brief = excluded.brief, design = excluded.design, updated = excluded.updated, flow = excluded.flow, stage = coalesce(excluded.stage, project.stage), mirrored = 0",
        id,
        version,
        text(brief),
        text(design),
        new Date().toISOString(),
        text(flow),
        stage || null,
      );
    },
    stage(id, stage) {
      sql.exec("UPDATE project SET stage = ?, mirrored = 0 WHERE id = ?", stage, id);
    },
    putQuote(cells) {
      const value = JSON.stringify(cells);
      sized(value);
      sql.exec("INSERT INTO quote (ref, id, rev, cells, mirrored) VALUES (?, ?, ?, ?, 0)", cells[0], cells[2], Number(cells[1]), value);
    },
    // Set cells of a quote row: { 4: issuedAt, 5: "Issued", ... }.
    setQuote(ref, changes) {
      const [r] = rows("SELECT cells FROM quote WHERE ref = ?", ref);
      check(r, "Revision unavailable", 404);
      const cells = JSON.parse(r.cells);
      for (const [i, v] of Object.entries(changes)) cells[i] = v;
      const value = JSON.stringify(cells);
      sized(value);
      sql.exec("UPDATE quote SET cells = ?, mirrored = 0 WHERE ref = ?", value, ref);
    },
    // What the sheets have not caught up with for a job.
    behind(id) {
      const p = one(id);
      return {
        project: p && !p.mirrored ? { row: asRow(p), stage: p.stage } : null,
        quotes: rows("SELECT cells FROM quote WHERE id = ? AND mirrored = 0 ORDER BY rev", id).map((r) => JSON.parse(r.cells)),
      };
    },
    putFile(hash, name, body) {
      check(body.length <= FILE_LIMIT, "File too large (1.9 MB at most)", 413);
      sql.exec("INSERT OR IGNORE INTO file (hash, name, body, at) VALUES (?, ?, ?, ?)", hash, name, body, new Date().toISOString());
    },
    file: (hash) => rows("SELECT name, body FROM file WHERE hash = ?", hash)[0] || null,
    quote: (ref) => {
      const [r] = rows("SELECT cells FROM quote WHERE ref = ?", ref);
      return r ? JSON.parse(r.cells) : null;
    },
    // The live link for a revision, creating one if needed.
    share(id, ref, by, test = false) {
      const [live] = rows("SELECT * FROM share WHERE ref = ? AND revoked IS NULL", ref);
      if (live) return shareRow(live);
      const token = [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("");
      sql.exec("INSERT INTO share (token, id, ref, at, by, test) VALUES (?, ?, ?, ?, ?, ?)", token, id, ref, new Date().toISOString(), by, test ? 1 : 0);
      return shareRow(rows("SELECT * FROM share WHERE token = ?", token)[0]);
    },
    unshare(ref) {
      sql.exec("UPDATE share SET revoked = ? WHERE ref = ? AND revoked IS NULL", new Date().toISOString(), ref);
    },
    shared: (token) => shareRow(rows("SELECT * FROM share WHERE token = ?", token)[0]),
    shares: (id) => rows("SELECT * FROM share WHERE id = ? ORDER BY at", id).map(shareRow),
    respond(token, response) {
      sql.exec("UPDATE share SET response = ? WHERE token = ? AND response IS NULL", JSON.stringify(response), token);
    },
    blob: (hash) => rows("SELECT * FROM blob WHERE hash = ?", hash)[0] || null,
    // Store one part. Returns the parts still missing.
    putPart(hash, info, n, body) {
      check(body.length <= 1_900_000, "Upload part too large", 413);
      sql.exec(
        "INSERT OR IGNORE INTO blob (hash, name, type, size, parts, at) VALUES (?, ?, ?, ?, ?, ?)",
        hash, info.name, info.type, info.size, info.parts, new Date().toISOString(),
      );
      const b = rows("SELECT * FROM blob WHERE hash = ?", hash)[0];
      check(b.size === info.size && b.parts === info.parts && b.type === info.type, "Upload does not match the file started", 409);
      sql.exec("INSERT OR REPLACE INTO blob_part (hash, n, body) VALUES (?, ?, ?)", hash, n, body);
      const have = new Set(rows("SELECT n FROM blob_part WHERE hash = ?", hash).map((r) => r.n));
      return [...Array(b.parts).keys()].filter((i) => !have.has(i));
    },
    blobParts: (hash) => rows("SELECT body FROM blob_part WHERE hash = ? ORDER BY n", hash).map((r) => r.body),
    blobDone(hash) {
      sql.exec("UPDATE blob SET done = 1 WHERE hash = ?", hash);
    },
    dropBlob(hash) {
      sql.exec("DELETE FROM blob_part WHERE hash = ?", hash);
      sql.exec("DELETE FROM blob WHERE hash = ?", hash);
    },
    templates: () => rows("SELECT name, body, at, by FROM template ORDER BY name").map((t) => ({ ...JSON.parse(t.body), name: t.name, at: t.at, by: t.by })),
    putTemplate(name, sections, by) {
      const body = JSON.stringify({ sections });
      sized(body);
      check(rows("SELECT count(*) AS n FROM template WHERE name != ?", name)[0].n < 50, "Up to 50 templates. Delete one first.", 409);
      sql.exec(
        "INSERT INTO template (name, body, at, by) VALUES (?, ?, ?, ?) ON CONFLICT(name) DO UPDATE SET body = excluded.body, at = excluded.at, by = excluded.by",
        name,
        body,
        new Date().toISOString(),
        by,
      );
    },
    dropTemplate(name) {
      sql.exec("DELETE FROM template WHERE name = ?", name);
    },
    mirrored(id, refs) {
      sql.exec("UPDATE project SET mirrored = 1, stage = NULL WHERE id = ?", id);
      for (const ref of refs) sql.exec("UPDATE quote SET mirrored = 1 WHERE ref = ?", ref);
    },
  };
}
// Sheets cells hold at most 50,000 characters. Studio keeps the full record;
// the mirror shows a note instead of an oversized cell.
export const fit = (v) =>
  typeof v === "string" && v.length > 49000 ? "Too large for Sheets. Stored in Studio." : v;
