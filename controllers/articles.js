import createError from "http-errors";
import _ from "lodash";

import { Articles, Users, Tags, Comments } from "../models/index.js";

const { BACKEND_HOST } = process.env;

const FULL_INCLUDE = [
  { model: Users, as: "author", attributes: ["id", "name", "avatar"] },
  { model: Tags, as: "tags", through: { attributes: [] } },
  {
    model: Comments,
    as: "comments",
    include: [{ model: Users, as: "author", attributes: ["id", "name"] }],
  },
];

export default {
  async create(req, res, next) {
    try {
      const { title, body, tags = [] } = req.body;

      const article = await Articles.create({
        title,
        body,
        authorId: req.userId,
      });

      if (tags.length) {
        const tagInstances = await Promise.all(
          tags.map((name) =>
            Tags.findOrCreate({ where: { name } }).then(([t]) => t),
          ),
        );
        await article.addTags(tagInstances);
      }

      const result = await Articles.findByPk(article.id, {
        include: [
          { model: Users, as: "author", attributes: ["id", "name"] },
          { model: Tags, as: "tags", through: { attributes: [] } },
        ],
      });

      res.status(201).json(result);
    } catch (e) {
      next(e);
    }
  },

  async list(req, res, next) {
    try {
      const { page = 1, limit = 10 } = req.query;
      const offset = (page - 1) * limit;

      const { rows: result, count } = await Articles.findAndCountAll({
        include: [
          { model: Users, as: "author", attributes: ["id", "name"] },
          { model: Tags, as: "tags", through: { attributes: [] } },
        ],
        limit: Number(limit),
        offset,
        distinct: true,
        order: [["createdAt", "DESC"]],
      });

      res.json({ result, count, page: Number(page), limit: Number(limit) });
    } catch (e) {
      next(e);
    }
  },

  async getOne(req, res, next) {
    try {
      const article = await Articles.findByPk(req.params.id, {
        include: FULL_INCLUDE,
        order: [[{ model: Comments, as: "comments" }, "createdAt", "DESC"]],
      });
      if (!article) throw createError(404, "Article not found");

      res.json(article);
    } catch (e) {
      next(e);
    }
  },

  async update(req, res, next) {
    try {
      const article = await Articles.findByPk(req.params.id);
      if (!article) throw createError(404, "Article not found");
      if (article.authorId !== req.userId) throw createError(403, "Forbidden");

      await article.update(_.pick(req.body, ["title", "body"]));

      res.json(article);
    } catch (e) {
      next(e);
    }
  },

  async remove(req, res, next) {
    try {
      const article = await Articles.findByPk(req.params.id);
      if (!article) throw createError(404, "Article not found");
      if (article.authorId !== req.userId) throw createError(403, "Forbidden");

      await article.destroy();

      res.json({ message: "Article deleted." });
    } catch (e) {
      next(e);
    }
  },

  async cover(req, res, next) {
    try {
      if (!req.file) throw createError(400, "No file uploaded");

      const article = await Articles.findByPk(req.params.id);
      if (!article) throw createError(404, "Article not found");
      if (article.authorId !== req.userId) throw createError(403, "Forbidden");

      await article.update({ cover: req.file.filename });

      res.json({
        message: "Cover updated.",
        cover: `${BACKEND_HOST}/media/${req.file.filename}`,
      });
    } catch (e) {
      next(e);
    }
  },

  async setTags(req, res, next) {
    try {
      const article = await Articles.findByPk(req.params.id);
      if (!article) throw createError(404, "Article not found");
      if (article.authorId !== req.userId) throw createError(403, "Forbidden");

      const tagInstances = await Promise.all(
        req.body.tags.map((name) =>
          Tags.findOrCreate({ where: { name } }).then(([t]) => t),
        ),
      );

      await article.setTags(tagInstances);

      const updated = await Articles.findByPk(article.id, {
        include: [{ model: Tags, as: "tags", through: { attributes: [] } }],
      });

      res.json(updated);
    } catch (e) {
      next(e);
    }
  },
};
