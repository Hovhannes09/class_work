import { Router } from "express";

import controller from "../controllers/comments.js";
import validation from "../middlewares/validation.js";
import authorization from "../middlewares/authorization.js";
import schema from "../middlewares/schemas/comments.schema.js";

const router = new Router({ mergeParams: true });

router.post(
  "/",
  authorization,
  validation(schema.create, "body"),
  controller.create,
);

router.get("/", controller.list);

export default router;
