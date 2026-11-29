import Joi from "joi";

export const listOnlineQuerySchema = Joi.object({
  limit: Joi.number().integer().min(1).max(100).default(50),
  // Optional viewer filters: hard-filter by creator gender and supply the
  // viewer's coordinates so the list can be sorted nearest-first.
  gender: Joi.string().valid("MALE", "FEMALE", "OTHER"),
  lat: Joi.number().min(-90).max(90),
  lng: Joi.number().min(-180).max(180),
})
  .and("lat", "lng")
  .required();

export const userIdParamSchema = Joi.object({
  userId: Joi.string().uuid().required(),
}).required();

// Allowed presence states. Mirrors STATUS in availability.service.js.
// "offline" is intentionally excluded — use POST /availability/offline.
export const updateStatusSchema = Joi.object({
  status: Joi.string().valid("online", "in_call", "streaming").required(),
}).required();
