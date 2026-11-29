import ApiError from "./apiError.js";

class ApiResponse {

  constructor(statusCode, data = null, message = "Success") {
    this.success = statusCode >= 200 && statusCode < 400;
    this.statusCode = statusCode;
    this.message = message;
    this.data = data;
    this.timestamp = new Date().toISOString();
  }

  send(res) {
    const body = {
      success: this.success,
      statusCode: this.statusCode,
      message: this.message,
      data: this.data,
      timestamp: this.timestamp,
    };
    const requestId = res.req?.id;
    if (requestId) body.requestId = requestId;
    return res.status(this.statusCode).json(body);
  }
}

const sendSuccess = (
  res,
  { statusCode = 200, data = null, message = "Success" } = {}
) => new ApiResponse(statusCode, data, message).send(res);


const sendError = (res, err) => {
  const statusCode = err?.statusCode || 500;
  const body = {
    success: false,
    statusCode,
    message: err?.message || "Internal Server Error",
    errors: Array.isArray(err?.errors) ? err.errors : [],
    timestamp: new Date().toISOString(),
  };
  const requestId = res.req?.id;
  if (requestId) body.requestId = requestId;
  if (process.env.NODE_ENV !== "production" && err?.stack) {
    body.stack = err.stack;
  }
  return res.status(statusCode).json(body);
};

export default ApiResponse;
export { ApiResponse, sendSuccess, sendError, ApiError };
