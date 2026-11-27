const { Router } = require("express");

const controller = require("../controllers/agentController");
const validate = require("../middleware/validate");
const { agentRunSchema } = require("../validators/agentValidator");

const router = Router();

router.get("/tools", controller.getTools);
router.post("/run", validate(agentRunSchema), controller.run);

module.exports = router;
