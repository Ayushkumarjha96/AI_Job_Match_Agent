const AppError = require("../utils/AppError");

/**
 * Validates req[source] against a Zod schema.
 * On success the parsed (and coerced) data replaces the original.
 * `req.query` is read-only in Express 5, so query data lands on req.validatedQuery.
 */
function validate(schema, source = "body") {
  return (req, res, next) => {
    const result = schema.safeParse(req[source]);

    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join(".") || source,
        message: issue.message,
      }));
      return next(new AppError("Validation failed", 400, details));
    }

    if (source === "query") req.validatedQuery = result.data;
    else req[source] = result.data;

    return next();
  };
}

module.exports = validate;
