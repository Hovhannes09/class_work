import Joi from "joi";

export default {
  create: Joi.object({
    body: Joi.string().min(1).max(500).required(),
  }),
};
