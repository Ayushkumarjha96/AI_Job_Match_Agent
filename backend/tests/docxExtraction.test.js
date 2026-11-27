const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");

const { createFixture } = require("./helpers/fixture");

let fixture;
let createApp;
let docxExtractionService;
let profilesRepository;

before(() => {
  // Sets DATABASE_PATH + offline embeddings before anything reaches ../src/db.
  fixture = createFixture();
  createApp = require("../src/app");
  docxExtractionService = require("../src/services/docxExtractionService");
  profilesRepository = require("../src/repositories/profilesRepository");
});

after(() => fixture && fixture.cleanup());

/* ------------------------------------------------------------------ *
 * Minimal ZIP/DOCX writer (stored entries only) so the test does not
 * depend on a binary fixture checked into the repository.
 * ------------------------------------------------------------------ */

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buffer) {
  let crc = -1;
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ -1) >>> 0;
}

/** A ZIP archive whose entries are stored (uncompressed), which DOCX allows. */
function zip(files) {
  const parts = [];
  const central = [];
  let offset = 0;

  for (const { name, data } of files) {
    const nameBuffer = Buffer.from(name, "utf8");
    const crc = crc32(data);

    const local = Buffer.alloc(30 + nameBuffer.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4); // version needed
    local.writeUInt16LE(0, 6); // flags
    local.writeUInt16LE(0, 8); // method: stored
    local.writeUInt16LE(0x21, 12); // date (1980-01-01)
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuffer.length, 26);
    nameBuffer.copy(local, 30);

    const entry = Buffer.alloc(46 + nameBuffer.length);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4); // version made by
    entry.writeUInt16LE(20, 6); // version needed
    entry.writeUInt16LE(0x21, 14); // date
    entry.writeUInt32LE(crc, 16);
    entry.writeUInt32LE(data.length, 20);
    entry.writeUInt32LE(data.length, 24);
    entry.writeUInt16LE(nameBuffer.length, 28);
    entry.writeUInt32LE(offset, 42);
    nameBuffer.copy(entry, 46);

    parts.push(local, data);
    central.push(entry);
    offset += local.length + data.length;
  }

  const centralBuffer = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralBuffer.length, 12);
  end.writeUInt32LE(offset, 16);

  return Buffer.concat([...parts, centralBuffer, end]);
}

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`;

const RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;

/** A real (minimal) DOCX containing one paragraph per supplied line. */
function docx(paragraphs) {
  const body = paragraphs
    .map((line) => `<w:p><w:r><w:t xml:space="preserve">${line}</w:t></w:r></w:p>`)
    .join("");

  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`;

  return zip([
    { name: "[Content_Types].xml", data: Buffer.from(CONTENT_TYPES, "utf8") },
    { name: "_rels/.rels", data: Buffer.from(RELS, "utf8") },
    { name: "word/document.xml", data: Buffer.from(document, "utf8") },
  ]);
}

const RESUME_LINES = [
  "Jane Doe",
  "Senior Backend Engineer with 7 years of Node.js and PostgreSQL experience.",
];

/** Mammoth separates paragraphs with a blank line. */
const RESUME_TEXT = RESUME_LINES.join("\n\n");

/* ------------------------------------------------------------------ */

test("extracts plain text from a DOCX buffer (Mammoth, server-side)", async () => {
  const text = await docxExtractionService.extractTextFromDocx(docx(RESUME_LINES));

  assert.equal(text, RESUME_TEXT);
});

test("returns empty text for a DOCX whose body has no runs", async () => {
  assert.equal(await docxExtractionService.extractTextFromDocx(docx([])), "");
});

test("POST /profiles/extract-docx returns the text and creates no profile", async () => {
  const before = profilesRepository.listProfiles({ limit: 100, offset: 0 }).total;

  const app = createApp();
  const server = app.listen(0);
  const { port } = server.address();

  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/v1/profiles/extract-docx`, {
      method: "POST",
      headers: { "content-type": "application/octet-stream" },
      body: docx(RESUME_LINES),
    });

    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.data.text, RESUME_TEXT);
    assert.equal(body.data.characters, RESUME_TEXT.length);
  } finally {
    server.close();
  }

  assert.equal(profilesRepository.listProfiles({ limit: 100, offset: 0 }).total, before);
});

test("POST /profiles/extract-docx rejects a JSON body with 400", async () => {
  const app = createApp();
  const server = app.listen(0);
  const { port } = server.address();

  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/v1/profiles/extract-docx`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: "not a docx" }),
    });

    assert.equal(response.status, 400);
    const body = await response.json();
    assert.match(body.error.message, /octet-stream/);
  } finally {
    server.close();
  }
});

test("POST /profiles/extract-docx reports a corrupted upload as 422", async () => {
  const app = createApp();
  const server = app.listen(0);
  const { port } = server.address();

  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/v1/profiles/extract-docx`, {
      method: "POST",
      headers: { "content-type": "application/octet-stream" },
      body: Buffer.from("definitely not a zip archive"),
    });

    assert.equal(response.status, 422);
    const body = await response.json();
    assert.match(body.error.message, /Could not read that DOCX file/);
  } finally {
    server.close();
  }
});
