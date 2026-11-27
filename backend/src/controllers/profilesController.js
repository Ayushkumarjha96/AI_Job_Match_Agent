const profilesRepository = require("../repositories/profilesRepository");
const embeddingService = require("../services/embeddingService");
const resumeExtractionService = require("../services/resumeExtractionService");
const docxExtractionService = require("../services/docxExtractionService");
const AppError = require("../utils/AppError");
const logger = require("../utils/logger");

function parseId(raw) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id < 1) {
    throw new AppError(`Invalid id: ${raw}`, 400);
  }
  return id;
}

function listProfiles(req, res) {
  const { total, items } = profilesRepository.listProfiles(req.validatedQuery);

  res.json({
    data: items,
    meta: {
      total,
      limit: req.validatedQuery.limit,
      offset: req.validatedQuery.offset,
      count: items.length,
    },
  });
}

function getProfile(req, res) {
  const profile = profilesRepository.getProfileById(parseId(req.params.id));
  if (!profile) throw new AppError("Profile not found", 404);
  res.json({ data: profile });
}

function createProfile(req, res) {
  const profile = profilesRepository.createProfile(req.body);
  embeddingService.scheduleProfileEmbedding(profile); // fire-and-forget
  res.status(201).json({ data: profile });
}

function updateProfile(req, res) {
  const profile = profilesRepository.updateProfile(parseId(req.params.id), req.body);
  if (!profile) throw new AppError("Profile not found", 404);
  embeddingService.scheduleProfileEmbedding(profile);
  res.json({ data: profile });
}

function deleteProfile(req, res) {
  const id = parseId(req.params.id);
  const deleted = profilesRepository.deleteProfile(id);
  if (!deleted) throw new AppError("Profile not found", 404);
  embeddingService.scheduleEmbeddingRemoval("profile", id);
  res.status(204).send();
}

/**
 * POST /profiles/extract-docx
 * Raw DOCX bytes -> plain text. Mammoth runs here (Node) so the browser build
 * is never bundled; this endpoint only reads text and never writes a profile,
 * so it cannot create duplicates.
 */
async function extractDocx(req, res) {
  if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
    throw new AppError(
      "Send the DOCX file as raw bytes with Content-Type: application/octet-stream.",
      400,
    );
  }

  let text;
  try {
    text = await docxExtractionService.extractTextFromDocx(req.body);
  } catch (error) {
    logger.warn("DOCX extraction failed", { error: error.message });
    throw new AppError("Could not read that DOCX file. It may be corrupted or password-protected.", 422);
  }

  if (text.length === 0) {
    throw new AppError("No text found in that DOCX file.", 422, [
      { field: "file", message: "No extractable text found" },
    ]);
  }

  res.json({ data: { text, characters: text.length } });
}

/**
 * POST /profiles/extract
 * Raw resume text -> LLM extraction -> Zod validation -> stored profile
 * -> embedding. Explicit `fullName`/`email` in the body win over extraction.
 */
async function extractProfile(req, res) {
  const { resumeText, fullName, email } = req.body;

  const { profile: extracted, model, attempts } =
    await resumeExtractionService.extractProfileFromResume(resumeText);

  const payload = {
    ...extracted,
    fullName: fullName ?? extracted.fullName,
    email: email ?? extracted.email,
    resumeText,
  };

  // full_name is NOT NULL: refuse rather than store a placeholder.
  if (!payload.fullName) {
    throw new AppError(
      "Could not determine a candidate name from the resume; pass `fullName` in the request body.",
      422,
      [{ field: "fullName", message: "Required (not found in the resume)" }],
    );
  }

  let profile;
  try {
    profile = profilesRepository.createProfile(payload);
  } catch (error) {
    if (/UNIQUE constraint failed: profiles\.email/.test(error.message)) {
      throw new AppError(`A profile with email ${payload.email} already exists`, 409);
    }
    throw error;
  }

  // Embed inline so the response reflects a fully indexed profile. A transient
  // embedding failure must not lose the stored profile, so it is not fatal.
  let embedded = false;
  try {
    await embeddingService.indexProfile(profile);
    embedded = true;
  } catch (error) {
    logger.warn("Post-extraction embedding failed", { profileId: profile.id, error: error.message });
  }

  res.status(201).json({ data: profile, meta: { model, attempts, embedded } });
}

module.exports = {
  listProfiles,
  getProfile,
  createProfile,
  updateProfile,
  deleteProfile,
  extractDocx,
  extractProfile,
};
