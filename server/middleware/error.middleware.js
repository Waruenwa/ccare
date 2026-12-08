function errorHandler(error, req, res, next) {
  const statusCode = Number(error.statusCode || error.status || 500);

  if (statusCode >= 500) {
    console.error("Server error", {
      name: error.name,
      path: req.originalUrl,
    });
  }

  return res.status(statusCode).json({
    error:
      statusCode >= 500
        ? "Internal server error"
        : error.message || "Request failed",
  });
}

module.exports = errorHandler;
