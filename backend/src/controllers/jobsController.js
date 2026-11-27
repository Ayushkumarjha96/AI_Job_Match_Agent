const jobsRepository = require("../repositories/jobsRepository");
const embeddingService = require("../services/embeddingService");
const AppError = require("../utils/AppError");

/** Parse a route :id parameter, rejecting anything that is not a positive integer. */
function parseId(raw) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id < 1) {
    throw new AppError(`Invalid id: ${raw}`, 400);
  }
  return id;
}

function listJobs(req, res) {
  const filters = req.validatedQuery;
  const { total, items } = jobsRepository.listJobs(filters);

  res.json({
    data: items,
    meta: { total, limit: filters.limit, offset: filters.offset, count: items.length },
  });
}

function getJob(req, res) {
  const job = jobsRepository.getJobById(parseId(req.params.id));
  if (!job) throw new AppError("Job not found", 404);
  res.json({ data: job });
}

function createJob(req, res) {
  const job = jobsRepository.createJob(req.body);
  embeddingService.scheduleJobEmbedding(job); // fire-and-forget, never blocks the response
  res.status(201).json({ data: job });
}

function updateJob(req, res) {
  const job = jobsRepository.updateJob(parseId(req.params.id), req.body);
  if (!job) throw new AppError("Job not found", 404);
  embeddingService.scheduleJobEmbedding(job);
  res.json({ data: job });
}

function deleteJob(req, res) {
  const id = parseId(req.params.id);
  const deleted = jobsRepository.deleteJob(id);
  if (!deleted) throw new AppError("Job not found", 404);
  embeddingService.scheduleEmbeddingRemoval("job", id);
  res.status(204).send();
}

module.exports = { listJobs, getJob, createJob, updateJob, deleteJob };
