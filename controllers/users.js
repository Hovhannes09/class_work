import createError from "http-errors";
import jwt from "jsonwebtoken";
import { v4 as uuidv4 } from "uuid";
import moment from "moment";
import _ from "lodash";

import { Users } from "../models/index.js";
import sendEmail from "../services/email.js";

const { TOKEN_SECRET, BACKEND_HOST, RESET_TOKEN_TTL_MIN = 30 } = process.env;

const HIDDEN_FIELDS = [
  "password",
  "activationToken",
  "resetToken",
  "resetTokenExp",
];

export default {
  async register(req, res, next) {
    try {
      const { name, email, password } = req.body;

      const existing = await Users.findOne({ where: { email } });
      if (existing) throw createError(409, "Email already in use");

      const activationToken = uuidv4();

      const user = await Users.create({
        name,
        email,
        password: Users.hashPassword(password),
        status: "pending",
        activationToken,
      });

      const link = `${BACKEND_HOST}/users/activate/${activationToken}`;
      await sendEmail({
        to: email,
        subject: "Activate your account",
        template: "activate",
        data: { name, link },
      });

      res.status(201).json({
        message: "Registered! Check your email to activate your account.",
      });
    } catch (e) {
      next(e);
    }
  },

  async activate(req, res, next) {
    try {
      const { token } = req.params;

      const user = await Users.findOne({ where: { activationToken: token } });
      if (!user) throw createError(400, "Invalid activation token");

      await user.update({ status: "active", activationToken: null });

      res.json({ message: "Account activated! You can now log in." });
    } catch (e) {
      next(e);
    }
  },

  async login(req, res, next) {
    try {
      const { email, password } = req.body;

      const user = await Users.findOne({ where: { email } });
      if (!user || user.password !== Users.hashPassword(password)) {
        throw createError(401, "Invalid email or password");
      }
      if (user.status !== "active") {
        throw createError(401, "Account is not activated. Check your email.");
      }

      const token = jwt.sign({ userId: user.id }, TOKEN_SECRET, {
        expiresIn: "7d",
      });

      res.json({ token });
    } catch (e) {
      next(e);
    }
  },

  async forgotPassword(req, res, next) {
    try {
      const { email } = req.body;

      const genericResponse = {
        message: "If that email exists, a reset link was sent.",
      };

      const user = await Users.findOne({ where: { email } });
      if (!user) return res.json(genericResponse);

      const resetToken = uuidv4();
      const resetTokenExp = moment()
        .add(Number(RESET_TOKEN_TTL_MIN), "minutes")
        .toDate();

      await user.update({ resetToken, resetTokenExp });

      const link = `${BACKEND_HOST}/users/reset-password/${resetToken}`;
      await sendEmail({
        to: email,
        subject: "Reset your password",
        template: "reset",
        data: { name: user.name, link, ttl: RESET_TOKEN_TTL_MIN },
      });

      res.json(genericResponse);
    } catch (e) {
      next(e);
    }
  },

  async resetPassword(req, res, next) {
    try {
      const { token } = req.params;
      const { password } = req.body;

      const user = await Users.findOne({ where: { resetToken: token } });

      if (!user || moment().isAfter(user.resetTokenExp)) {
        throw createError(400, {
          errors: { token: "Invalid or expired token" },
        });
      }

      await user.update({
        password: Users.hashPassword(password),
        resetToken: null,
        resetTokenExp: null,
      });

      res.json({ message: "Password updated, please log in." });
    } catch (e) {
      next(e);
    }
  },

  async profile(req, res, next) {
    try {
      const user = await Users.findByPk(req.userId, {
        attributes: { exclude: HIDDEN_FIELDS },
      });
      if (!user) throw createError(404, "User not found");

      res.json(user);
    } catch (e) {
      next(e);
    }
  },

  async avatar(req, res, next) {
    try {
      if (!req.file) throw createError(400, "No file uploaded");

      const user = await Users.findByPk(req.userId);
      if (!user) throw createError(404, "User not found");

      await user.update({ avatar: req.file.filename });

      res.json({
        message: "Avatar updated.",
        avatar: `${BACKEND_HOST}/media/${req.file.filename}`,
      });
    } catch (e) {
      next(e);
    }
  },
};
