import { Router } from "express";

import controller from "../controllers/articles.js";
import validation from "../middlewares/validation.js";
import authorization from "../middlewares/authorization.js";
import upload from "../middlewares/upload.js";
import schema from "../middlewares/schemas/article.schema.js";

const router = new Router();

router.post(
  "/",
  authorization,
  validation(schema.create, "body"),
  controller.create,
);

router.get("/", validation(schema.list, "query"), controller.list);

router.get("/:id", validation(schema.idParam, "params"), controller.getOne);

router.put(
  "/:id",
  authorization,
  validation(schema.idParam, "params"),
  validation(schema.update, "body"),
  controller.update,
);

router.delete(
  "/:id",
  authorization,
  validation(schema.idParam, "params"),
  controller.remove,
);

router.post(
  "/:id/cover",
  authorization,
  validation(schema.idParam, "params"),
  upload.single("file"),
  controller.cover,
);

router.post(
  "/:id/tags",
  authorization,
  validation(schema.idParam, "params"),
  validation(schema.tags, "body"),
  controller.setTags,
);

export default router;
