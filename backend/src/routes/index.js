const { Router } = require("express");

const jobsRoutes = require("./jobsRoutes");
const profilesRoutes = require("./profilesRoutes");
const searchRoutes = require("./searchRoutes");
const embeddingsRoutes = require("./embeddingsRoutes");
const agentRoutes = require("./agentRoutes");

const router = Router();

/** Liveness/readiness probe used by deploys and the frontend. */
router.get("/health", (req, res) => {
  res.json({
    status: "ok",
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
});

router.use("/jobs", jobsRoutes);
router.use("/profiles", profilesRoutes);
router.use("/search", searchRoutes);
router.use("/embeddings", embeddingsRoutes);
router.use("/agent", agentRoutes);

module.exports = router;
