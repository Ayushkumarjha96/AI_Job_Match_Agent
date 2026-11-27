const { Router } = require("express");

const controller = require("../controllers/embeddingsController");
const validate = require("../middleware/validate");
const { indexEmbeddingsSchema } = require("../validators/embeddingValidator");

const router = Router();

router.get("/stats", controller.getStats);
router.post("/index", validate(indexEmbeddingsSchema), controller.indexEmbeddings);

module.exports = router;
