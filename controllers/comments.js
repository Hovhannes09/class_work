import createError from "http-errors";

import { Articles, Comments, Users } from "../models/index.js";

export default {
  async create(req, res, next) {
    try {
      const article = await Articles.findByPk(req.params.id);
      if (!article) throw createError(404, "Article not found");

      const comment = await Comments.create({
        body: req.body.body,
        articleId: article.id,
        userId: req.userId,
      });

      const result = await Comments.findByPk(comment.id, {
        include: [{ model: Users, as: "author", attributes: ["id", "name"] }],
      });

      res.status(201).json(result);
    } catch (e) {
      next(e);
    }
  },

  async list(req, res, next) {
    try {
      const article = await Articles.findByPk(req.params.id);
      if (!article) throw createError(404, "Article not found");

      const comments = await Comments.findAll({
        where: { articleId: req.params.id },
        include: [{ model: Users, as: "author", attributes: ["id", "name"] }],
        order: [["createdAt", "DESC"]],
      });

      res.json(comments);
    } catch (e) {
      next(e);
    }
  },
};
