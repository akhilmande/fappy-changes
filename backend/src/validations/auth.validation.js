import Joi from "joi";

export const signupSchema=Joi.object({
    name:Joi.string().trim().min(2).max(30).required(),
    email:Joi.string().trim().lowercase().email().max(255).required(),
    password:Joi.string().min(6).max(128).required(),
    role:Joi.string().valid("CREATOR","VIEWER").default("VIEWER"),

}).required();

export const loginSchema=Joi.object({
    email:Joi.string().trim().lowercase().email().max(255).required(),
    password:Joi.string().required(),
}).required();

export const updateUserSchema = Joi.object({
    name: Joi.string().trim().min(2).max(30),
    email: Joi.string().trim().lowercase().email().max(255),
    password: Joi.string().min(6).max(128),
}).min(1).required();


