import express from "express";
import authMiddleware, { requireRole } from "../middlewares/authMiddleware.js";
import validate from "../middlewares/validate.middleware.js";
import {
  onboard,
  getMe,
  updateMe,
  getCreatorCount,
  getCreatorList,
  getTopCreators,
  getPublicProfile,
  getRates,
  updateRates,
} from "../controllers/creator.controller.js";
import {
  onboardCreatorSchema,
  updateCreatorSchema,
  listCreatorsQuerySchema,
  topCreatorsQuerySchema,
  updateRatesSchema,
} from "../validations/creator.validation.js";

const router = express.Router();

const creatorOnly = [authMiddleware, requireRole("CREATOR")];

router.post("/onboard", ...creatorOnly, validate(onboardCreatorSchema, "body"), onboard);
router.get("/me", ...creatorOnly, getMe);
router.patch("/me", ...creatorOnly, validate(updateCreatorSchema, "body"), updateMe);
router.get("/me/rates", ...creatorOnly, getRates);
router.patch("/me/rates", ...creatorOnly, validate(updateRatesSchema, "body"), updateRates);

router.get("/count", getCreatorCount);
router.get("/list", validate(listCreatorsQuerySchema, "query"), getCreatorList);
// Public, no auth — the landing page's "Top creators" strip. Declared before
// "/:userId" so the literal path isn't swallowed by the param route.
router.get("/top", validate(topCreatorsQuerySchema, "query"), getTopCreators);
router.get("/:userId", authMiddleware, getPublicProfile);
router.get("/:userId/rates", getRates);

export default router;
