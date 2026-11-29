import Joi from "joi";

const VALID_ROLES=["publisher","subscriber"];


export const rtcTokenSchema=Joi.object({
    channelName:Joi.string().trim().min(1).required(),
    uid:Joi.number().integer().required(),
    role:Joi.string().valid(...VALID_ROLES).default("publisher"),
}).required();

export const rtmTokenSchema=Joi.object({
    uid:Joi.string().trim().min(1).required(),
}).required();