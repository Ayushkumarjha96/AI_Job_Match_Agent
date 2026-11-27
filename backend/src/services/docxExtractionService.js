const mammoth = require("mammoth");

/**
 * DOCX -> plain text, server-side only.
 *
 * Mammoth is deliberately kept on the Node side: its Node build reads from a
 * `buffer`/`path`, while its browser build expects an `arrayBuffer`. Importing
 * either build into the Vite bundle is therefore wrong, so the frontend posts
 * the raw DOCX bytes to `POST /profiles/extract-docx` instead.
 */
async function extractTextFromDocx(buffer) {
  const { value } = await mammoth.extractRawText({ buffer });
  return value.trim();
}

module.exports = { extractTextFromDocx };
