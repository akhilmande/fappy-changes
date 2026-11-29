import express from "express";
import authMiddleware from "../middlewares/authMiddleware.js";
import validate from "../middlewares/validate.middleware.js";
import { getWallet, topUp, getTransactions } from "../controllers/wallet.controller.js";
import { topUpSchema, walletTransactionsQuerySchema } from "../validations/wallet.validation.js";

const router = express.Router();

// All wallet endpoints are scoped to the authenticated user.
router.use(authMiddleware);

router.get("/", getWallet);
router.post("/topup", validate(topUpSchema, "body"), topUp);
router.get("/transactions", validate(walletTransactionsQuerySchema, "query"), getTransactions);

export default router;
