import Joi from "joi";

const pictureRefSchema = Joi.alternatives().try(
  Joi.string().trim().uri({ scheme: ["http", "https"] }).max(500),
  Joi.string()
    .trim()
    .pattern(/^avatars\/.+\.(jpg|png|webp)$/i)
    .max(200)
);

const minAdultDob = (value, helpers) => {
  const cutoff = new Date();
  cutoff.setFullYear(cutoff.getFullYear() - 18);
  if (value > cutoff) {
    return helpers.message("dateOfBirth must indicate an age of at least 18 years");
  }
  return value;
};

const genderSchema = Joi.string().valid("MALE", "FEMALE", "OTHER");
const latitudeSchema = Joi.number().min(-90).max(90);
const longitudeSchema = Joi.number().min(-180).max(180);

export const onboardCreatorSchema = Joi.object({
  bio: Joi.string().trim().min(10).max(500).required(),
  ratePerMinute: Joi.number().positive().precision(2).required(),
  profilePicture: pictureRefSchema.optional().allow("", null),
  dateOfBirth: Joi.date().iso().required().custom(minAdultDob),
  country: Joi.string().trim().min(2).max(50).required(),
  gender: genderSchema.required(),
  // Coordinates are optional — captured via browser geolocation, which the
  // user can decline. They must be provided together if at all.
  latitude: latitudeSchema.optional(),
  longitude: longitudeSchema.optional(),
})
  .and("latitude", "longitude")
  .required();

export const updateCreatorSchema = Joi.object({
  bio: Joi.string().trim().min(10).max(500),
  ratePerMinute: Joi.number().min(0).max(999.99).precision(2).strict(),
  audioRatePerMinute: Joi.number().min(0).max(999.99).precision(2).strict(),
  streamRatePerMinute: Joi.number().min(0).max(999.99).precision(2).strict(),
  chatRatePerMinute: Joi.number().min(0).max(999.99).precision(2).strict(),
  profilePicture: Joi.string().trim().uri({ scheme: ["http", "https"] }).max(500),
  country: Joi.string().trim().min(2).max(50),
  gender: genderSchema,
  latitude: latitudeSchema,
  longitude: longitudeSchema,
})
  .and("latitude", "longitude")
  .min(1)
  .required();

const rateField = () => Joi.number().min(0).max(999.99).precision(2);

export const updateRatesSchema = Joi.object({
  ratePerMinute: rateField(),
  audioRatePerMinute: rateField(),
  streamRatePerMinute: rateField(),
  chatRatePerMinute: rateField(),
})
  .min(1)
  .required();

export const listCreatorsQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  onboarded: Joi.boolean(),
}).required();

// GET /creator/top — how many of the most-followed creators to return. Capped
// well below the list endpoint's: this is a public marquee, not a directory.
export const topCreatorsQuerySchema = Joi.object({
  limit: Joi.number().integer().min(1).max(50).default(10),
}).required();
