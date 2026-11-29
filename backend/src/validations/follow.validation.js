import Joi from "joi";

// Pagination for the following / followers lists.
export const followListQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(50).default(20),
}).required();
