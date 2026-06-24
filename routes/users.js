import { Router } from "express";

import controller from "../controllers/users.js";
import validation from "../middlewares/validation.js";
import authorization from "../middlewares/authorization.js";
import upload from "../middlewares/upload.js";
import schema from "../middlewares/schemas/users.schema.js";

const router = new Router();

router.post(
  "/register",
  validation(schema.register, "body"),
  controller.register,
);

router.get("/activate/:token", controller.activate);

router.post("/login", validation(schema.login, "body"), controller.login);

router.post(
  "/forgot-password",
  validation(schema.forgot, "body"),
  controller.forgotPassword,
);

router.post(
  "/reset-password/:token",
  validation(schema.reset, "body"),
  controller.resetPassword,
);

router.get("/profile", authorization, controller.profile);

router.post("/avatar", authorization, upload.single("file"), controller.avatar);

export default router;
