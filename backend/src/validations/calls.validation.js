import Joi from "joi";

// initiate: viewer starts a private call (video or audio) to a creator OR
// a creator starts a livestream.
// For PRIVATE_CALL / AUDIO_CALL: calleeUserId must be the creator's userId.
// For LIVESTREAM: calleeUserId is omitted (the creator IS the host).
export const initiateCallSchema = Joi.object({
  calleeUserId: Joi.string().uuid().when("callType", {
    is: Joi.valid("PRIVATE_CALL", "AUDIO_CALL"),
    then: Joi.required(),
    otherwise: Joi.forbidden(),
  }),
  callType: Joi.string()
    .valid("PRIVATE_CALL", "AUDIO_CALL", "LIVESTREAM")
    .default("PRIVATE_CALL"),
}).required();

// /calls/token: caller passes the callId returned by /initiate (or pulled from
// a socket invite). Server looks up the call, asserts the requester is a
// participant, and signs an Agora RTC token. uid is derived from the user
// (numeric hash of UUID) so the client never needs to supply it.
export const callTokenSchema = Joi.object({
  callId: Joi.string().uuid().required(),
  // role is optional — server picks the correct one based on call type and
  // whether the requester is the caller/host.
  role: Joi.string().valid("publisher", "subscriber").optional(),
}).required();

// PATCH /calls/:id/status — update lifecycle state.
export const updateCallStatusSchema = Joi.object({
  status: Joi.string()
    .valid("RINGING", "ACCEPTED", "REJECTED", "MISSED", "ENDED", "CANCELLED", "LIVE")
    .required(),
}).required();

export const callIdParamSchema = Joi.object({
  id: Joi.string().uuid().required(),
}).required();

export const creatorUserIdParamSchema = Joi.object({
  creatorUserId: Joi.string().uuid().required(),
}).required();

// GET /calls/history — paginated list scoped to req.user.
export const callHistoryQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  callType: Joi.string().valid("PRIVATE_CALL", "AUDIO_CALL", "LIVESTREAM").optional(),
}).required();
