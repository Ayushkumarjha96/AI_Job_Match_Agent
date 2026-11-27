const { Router } = require("express");

const controller = require("../controllers/profilesController");
const validate = require("../middleware/validate");
const {
  createProfileSchema,
  updateProfileSchema,
  listProfilesQuerySchema,
} = require("../validators/profileValidator");
const { extractResumeSchema } = require("../validators/extractionValidator");

const router = Router();

router.get("/", validate(listProfilesQuerySchema, "query"), controller.listProfiles);
router.post("/", validate(createProfileSchema), controller.createProfile);
// Declared before "/:id" so "extract" is never treated as an id.
router.post("/extract", validate(extractResumeSchema), controller.extractProfile);
router.get("/:id", controller.getProfile);
router.patch("/:id", validate(updateProfileSchema), controller.updateProfile);
router.delete("/:id", controller.deleteProfile);

module.exports = router;
