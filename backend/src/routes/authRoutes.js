import express from "express";
import { signup, login, getMe, updateMe } from "../controllers/authController.js";
import authMiddleware from "../middlewares/authMiddleware.js";
import validate from '../middlewares/validate.middleware.js'
import {signupSchema,loginSchema, updateUserSchema} from "../validations/auth.validation.js"



const router = express.Router();

// Public routes
router.post("/signup",validate(signupSchema,"body"), signup);
router.post("/login",validate(loginSchema,"body") ,login);

// Protected route
router.get("/me", authMiddleware, getMe);
router.patch("/me", authMiddleware, validate(updateUserSchema, "body"), updateMe);


export default router;
