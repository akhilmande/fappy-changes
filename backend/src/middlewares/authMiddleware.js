import jwt from "jsonwebtoken";
import * as userService from "../services/user.service.js";
import ApiError from "../utils/apiError.js";
import asyncHandler from "../utils/asyncHandler.js";

const authMiddleware = asyncHandler(async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    throw new ApiError(401, "Not authorized, no token provided");
  }

  const token = authHeader.split(" ")[1];
  const decoded = jwt.verify(token, process.env.JWT_SECRET);

  const user = await userService.findPublicById(decoded.id);
  if (!user) {
    throw new ApiError(401, "User no longer exists");
  }

  // Admin-imposed account locks apply to every authenticated surface at once.
  // 401 (not 403) so the frontend interceptor clears the dead session.
  if (user.status && user.status !== "ACTIVE") {
    throw new ApiError(
      401,
      user.status === "BANNED"
        ? "This account has been banned"
        : "This account is suspended"
    );
  }

  req.user = user;
  next();
});

export const requireRole = (...allowed) => (req, res, next) => {
  if (!req.user) throw new ApiError(401, "Not authenticated");
  const role = typeof req.user.role === "string" ? req.user.role.toUpperCase() : req.user.role;
  const allowedUpper = allowed.map((r) => (typeof r === "string" ? r.toUpperCase() : r));
  if (!allowedUpper.includes(role)) {
    throw new ApiError(403, "Forbidden: insufficient role");
  }
  next();
};

export default authMiddleware;
