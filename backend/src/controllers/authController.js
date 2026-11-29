import * as userService from "../services/user.service.js";
import ApiError from "../utils/apiError.js";
import ApiResponse from "../utils/apiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import generateToken from "../utils/generateToken.js";

export const signup = asyncHandler(async (req, res) => {
  const { name, email, password, role } = req.body;

  const existing = await userService.findPublicByEmail(email);
  if (existing) {
    throw new ApiError(400, "Email already registered");
  }

  const user = await userService.createUser({ name, email, password, role });
  const token = generateToken(user.id);

  return new ApiResponse(
    201,
    { token, user },
    "User registered successfully"
  ).send(res);
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const user = await userService.findWithPasswordByEmail(email);
  if (!user || !(await userService.verifyPassword(password, user.password))) {
    throw new ApiError(401, "Invalid credentials");
  }

  // Suspended/banned accounts can't open new sessions (existing tokens are
  // rejected in authMiddleware with the same message).
  if (user.status && user.status !== "ACTIVE") {
    throw new ApiError(
      403,
      user.status === "BANNED" ? "This account has been banned" : "This account is suspended"
    );
  }

  const token = generateToken(user.id);
  const { password: _pw, ...safeUser } = user;
  const publicUser = await userService.toPublicUser(safeUser);

  return new ApiResponse(
    200,
    { token, user: publicUser },
    "Login successful"
  ).send(res);
});

export const getMe = asyncHandler(async (req, res) => {
  return new ApiResponse(
    200,
    { user: req.user },
    "User fetched successfully"
  ).send(res);
});

export const updateMe = asyncHandler(async (req, res) => {
  const user = await userService.updateUser(req.user.id, req.body);
  return new ApiResponse(200, { user }, "User updated successfully").send(res);
});

