import { Router } from "express";

import articlesRouter from "./articles.js";
import commentsRouter from "./comments.js";
import usersRouter from "./users.js";

const router = Router();

router.use("/articles/:id/comments", commentsRouter);
router.use("/comments", commentsRouter);
router.use("/users", usersRouter);

export default router;
