const { Router } = require("express");

const controller = require("../controllers/searchController");
const validate = require("../middleware/validate");
const { semanticSearchSchema } = require("../validators/searchValidator");

const router = Router();

router.post("/semantic", validate(semanticSearchSchema), controller.semanticSearch);

module.exports = router;
