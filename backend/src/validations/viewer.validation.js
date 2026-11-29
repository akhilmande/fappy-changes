import Joi from "joi";

// HTTPS image URL (legacy) or S3 object key written by /users/me/avatar.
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

// NULL preference means "Any" — the online list isn't gender-filtered.
const genderPreferenceSchema = Joi.string().valid("MALE", "FEMALE", "OTHER").allow(null);
const latitudeSchema = Joi.number().min(-90).max(90);
const longitudeSchema = Joi.number().min(-180).max(180);

export const onboardViewerSchema = Joi.object({
  displayName: Joi.string().trim().min(2).max(50).required(),
  avatar: pictureRefSchema.optional().allow("", null),
  bio: Joi.string().trim().max(300).allow("", null),
  dateOfBirth: Joi.date().iso().required().custom(minAdultDob),
  country: Joi.string().trim().min(2).max(50).required(),
  genderPreference: genderPreferenceSchema.optional(),
  // Captured via browser geolocation; both provided together or not at all.
  latitude: latitudeSchema.optional(),
  longitude: longitudeSchema.optional(),
})
  .and("latitude", "longitude")
  .required();

export const updateViewerSchema = Joi.object({
  displayName: Joi.string().trim().min(2).max(50),
  avatar: pictureRefSchema,
  bio: Joi.string().trim().max(300).allow("", null),
  country: Joi.string().trim().min(2).max(50),
  genderPreference: genderPreferenceSchema,
  latitude: latitudeSchema,
  longitude: longitudeSchema,
})
  .and("latitude", "longitude")
  .min(1)
  .required();
