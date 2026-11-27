const { Router } = require("express");

const controller = require("../controllers/jobsController");
const validate = require("../middleware/validate");
const {
  createJobSchema,
  updateJobSchema,
  listJobsQuerySchema,
} = require("../validators/jobValidator");

const router = Router();

router.get("/", validate(listJobsQuerySchema, "query"), controller.listJobs);
router.post("/", validate(createJobSchema), controller.createJob);
router.get("/:id", controller.getJob);
router.patch("/:id", validate(updateJobSchema), controller.updateJob);
router.delete("/:id", controller.deleteJob);

module.exports = router;
