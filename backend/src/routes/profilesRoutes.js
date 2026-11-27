const { Router } = require("express");
const express = require("express");

const controller = require("../controllers/profilesController");
const validate = require("../middleware/validate");
const {
  createProfileSchema,
  updateProfileSchema,
  listProfilesQuerySchema,
} = require("../validators/profileValidator");
const { extractResumeSchema } = require("../validators/extractionValidator");

const router = Router();

/** Uploads above this are rejected before Mammoth ever sees them. */
const DOCX_UPLOAD_LIMIT = "10mb";

router.get("/", validate(listProfilesQuerySchema, "query"), controller.listProfiles);
router.post("/", validate(createProfileSchema), controller.createProfile);
// Both literal paths are declared before "/:id" so neither is treated as an id.
router.post("/extract", validate(extractResumeSchema), controller.extractProfile);
// Raw DOCX bytes, so the global 1 MB JSON parser is bypassed for this route.
router.post(
  "/extract-docx",
  express.raw({ type: "application/octet-stream", limit: DOCX_UPLOAD_LIMIT }),
  controller.extractDocx,
);
router.get("/:id", controller.getProfile);
router.patch("/:id", validate(updateProfileSchema), controller.updateProfile);
router.delete("/:id", controller.deleteProfile);

module.exports = router;
