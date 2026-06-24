# Mini-Blog Classwork — Auth + Forgot-Password + Email + File Upload + Sequelize Associations

## Overview
Build a **standalone** mini-project (a brand-new Express app — **do NOT extend `express-app`**)
that mirrors the **`express-app` architecture exactly**, and wires five concepts together
end-to-end on real data:

1. **JWT authentication** — register, e-mail activation, login (`Authorization: Bearer <token>`).
2. **Forgot / reset password** — request a reset link by e-mail, then set a new password using a
   one-time token (this is the **new** concept; everything else you have seen before).
3. **E-mail sending** — `nodemailer` + an `.ejs` template (activation e-mail **and** reset e-mail).
4. **File uploading** — `multer`: a user **avatar** and an article **cover image**.
5. **Sequelize associations** — both kinds together:
   - **One-to-many** (`hasMany` / `belongsTo`): `User → Articles`, `Article → Comments`.
   - **Many-to-many** (`belongsToMany`): `Articles ↔ Tags` through an `ArticleTags` join table.

> The app is a small "Mini-Blog": authenticated users write **Articles** (with a cover image),
> other users leave **Comments**, and each article is labelled with **Tags**. Every entity exists
> to exercise one of the five concepts above.

This is **classwork** — keep it small and focused. The goal is to wire each concept correctly,
**not** to build a large product.

---

## Stack (mandatory)

| Concern               | Library                                                  |
|-----------------------|----------------------------------------------------------|
| Runtime               | Node.js 20+ (ES Modules — `"type": "module"`)            |
| HTTP framework        | Express 5                                                |
| ORM                   | **Sequelize 6** (`dialect: 'mysql'`, `mysql2` driver)    |
| Tokens                | `jsonwebtoken`                                           |
| Password hashing      | `md5` (same helper style as `express-app/models/Users.js`) |
| E-mail                | `nodemailer` + `ejs` (rendered templates)                |
| File upload           | `multer` + `mime` + `uuid`                               |
| Validation            | `joi`                                                    |
| Errors                | `http-errors`                                            |
| Utilities             | `lodash`                                                 |
| Logging               | `morgan`                                                 |
| Env                   | `dotenv`                                                 |

> Hard constraints (same conventions as `express-app`):
> - **ES Modules** everywhere (`import` / `export`, `"type": "module"`).
> - **Class-based models** (`class X extends Model {}` + `X.init(...)`), shared connection from
>   `clients/db.sequelize.js`.
> - **Associations are declared after the models exist** — in the file that "owns" the
>   relationship (the through-table model for the M:N, the child model for the 1:N).
> - `tableName` is **snake_case**, `modelName` is **camelCase/lowercase**, `timestamps: true`.
> - **Joi** for validation via the same `validation(schema, 'body'|'query'|'params')` middleware.
> - **http-errors** for thrown errors; the same `errorHandler` shape.
> - Do **NOT** use raw `mysql2` queries, Knex, TypeORM, Prisma, `express-session`, or `passport`.
> - Do **NOT** store the JWT in a cookie — use the `Authorization` header (Bearer token), exactly
>   like `express-app/middlewares/authorization.js`.

---

## Project Structure (must match exactly)

```
mini-blog-app/
├── app.js
├── migrate.js                      # model.sync({ alter: true }) for every model, in FK-safe order
├── .env.example
├── package.json
│
├── clients/
│   └── db.sequelize.js             # Sequelize instance (copy express-app conventions)
│
├── models/
│   ├── Users.js                    # auth + avatar + reset fields; hashPassword helper
│   ├── Articles.js                 # belongsTo Users (author); hasMany Comments
│   ├── Comments.js                 # belongsTo Users + belongsTo Articles (declares the 1:N here)
│   ├── Tags.js
│   ├── ArticleTags.js              # through table; declares belongsToMany on BOTH sides
│   └── index.js                    # re-export every model (importing wires associations)
│
├── services/
│   └── email.js                    # nodemailer transporter + ejs render (copy express-app)
│
├── controllers/
│   ├── users.js                    # register, activate, login, forgot, reset, avatar, profile
│   ├── articles.js                 # CRUD + cover upload + tag attach + includes
│   └── comments.js                 # create/list comments under an article
│
├── routes/
│   ├── index.js
│   ├── users.js
│   ├── articles.js
│   └── comments.js
│
├── middlewares/
│   ├── authorization.js            # reads Authorization header, verifies JWT (copy express-app)
│   ├── upload.js                   # multer disk storage → ./public/media (copy express-app)
│   ├── validation.js               # copy express-app verbatim
│   ├── errorHandler.js             # copy express-app verbatim
│   └── schemas/
│       ├── users.schema.js
│       ├── articles.schema.js
│       └── comments.schema.js
│
├── views/
│   └── email/
│       ├── activate.ejs            # activation link
│       └── reset.ejs               # password-reset link
│
└── public/
    └── media/                      # uploaded avatars + cover images land here
```

---

## Environment variables — `.env.example`

```env
PORT=3002
NODE_ENV=development

# Used by jsonwebtoken to sign the login token
TOKEN_SECRET=

# Used inside Users.hashPassword (md5 salt) — same idea as express-app
PASSWORD_SECRET=

# Public base URL, used to build activation/reset links in e-mails
BACKEND_HOST=http://localhost:3002

# Reset token lifetime in minutes (default 30)
RESET_TOKEN_TTL_MIN=30

MY_SQL_HOST=127.0.0.1
MY_SQL_PORT=3306
MY_SQL_USER=root
MY_SQL_PASSWORD=
MY_SQL_DATABASE=mini_blog
```

`.env` must **never** be committed; `.env.example` must be.

---

## The Models

### `models/Users.js`

Start from `express-app/models/Users.js` and **add the fields needed for reset + avatar**:

```js
import { DataTypes, Model } from 'sequelize';
import md5 from 'md5';
import db from '../clients/db.sequelize.js';

const { PASSWORD_SECRET } = process.env;

class Users extends Model {
  static hashPassword(password) {
    return md5(md5(password) + PASSWORD_SECRET);
  }
}

Users.init({
  id:              { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
  name:            { type: DataTypes.STRING, allowNull: false },
  email:           { type: DataTypes.STRING, allowNull: false, unique: true },
  password:        { type: DataTypes.STRING, allowNull: false },
  status:          { type: DataTypes.STRING, defaultValue: 'pending' }, // pending | active
  avatar:          { type: DataTypes.STRING },                          // filename in /public/media
  activationToken: { type: DataTypes.STRING },
  resetToken:      { type: DataTypes.STRING },                          // forgot-password token
  resetTokenExp:   { type: DataTypes.DATE },                            // when the reset token dies
}, {
  sequelize: db,
  modelName: 'users',
  tableName: 'users',
  timestamps: true,
});

export default Users;
```

### `models/Articles.js` — the **1:N parent** (author side)

```js
import { DataTypes, Model } from 'sequelize';
import db from '../clients/db.sequelize.js';

class Articles extends Model {}

Articles.init({
  id:      { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
  title:   { type: DataTypes.STRING, allowNull: false },
  body:    { type: DataTypes.TEXT,   allowNull: false },
  cover:   { type: DataTypes.STRING },           // uploaded cover-image filename
  // authorId (FK) is added by the association declared in Comments.js / below
}, {
  sequelize: db,
  modelName: 'articles',
  tableName: 'articles',
  timestamps: true,
});

export default Articles;
```

### `models/Comments.js` — declares the **1:N associations**

Both one-to-many relationships are declared here (after importing the parents):

```js
import { DataTypes, Model } from 'sequelize';
import db from '../clients/db.sequelize.js';

import Users from './Users.js';
import Articles from './Articles.js';

class Comments extends Model {}

Comments.init({
  id:   { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
  body: { type: DataTypes.STRING, allowNull: false },
}, {
  sequelize: db,
  modelName: 'comments',
  tableName: 'comments',
  timestamps: true,
});

// 1:N — a user writes many articles
Users.hasMany(Articles,   { as: 'articles', foreignKey: 'authorId' });
Articles.belongsTo(Users, { as: 'author',   foreignKey: 'authorId' });

// 1:N — an article has many comments
Articles.hasMany(Comments,   { as: 'comments', foreignKey: 'articleId' });
Comments.belongsTo(Articles, { as: 'article',  foreignKey: 'articleId' });

// 1:N — a user writes many comments
Users.hasMany(Comments,   { as: 'comments', foreignKey: 'userId' });
Comments.belongsTo(Users, { as: 'author',   foreignKey: 'userId' });

export default Comments;
```

### `models/Tags.js`

```js
import { DataTypes, Model } from 'sequelize';
import db from '../clients/db.sequelize.js';

class Tags extends Model {}

Tags.init({
  id:   { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
  name: { type: DataTypes.STRING, allowNull: false, unique: true },
}, {
  sequelize: db,
  modelName: 'tags',
  tableName: 'tags',
  timestamps: true,
});

export default Tags;
```

### `models/ArticleTags.js` — declares the **M:N association**

```js
import { DataTypes, Model } from 'sequelize';
import db from '../clients/db.sequelize.js';

import Articles from './Articles.js';
import Tags from './Tags.js';

class ArticleTags extends Model {}

ArticleTags.init({
  id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
}, {
  sequelize: db,
  modelName: 'articleTags',
  tableName: 'article_tags',
  timestamps: true,
});

// M:N — articles ↔ tags through article_tags
Articles.belongsToMany(Tags, {
  through: ArticleTags,
  as: 'tags',
  foreignKey: 'articleId',
  otherKey: 'tagId',
});
Tags.belongsToMany(Articles, {
  through: ArticleTags,
  as: 'articles',
  foreignKey: 'tagId',
  otherKey: 'articleId',
});

export default ArticleTags;
```

### `models/index.js`

```js
export { default as Users }       from './Users.js';
export { default as Articles }    from './Articles.js';
export { default as Comments }    from './Comments.js';      // wires the 1:N
export { default as Tags }        from './Tags.js';
export { default as ArticleTags } from './ArticleTags.js';   // wires the M:N
```

### `migrate.js` — sync order matters

Parents before children/join tables, so the foreign keys resolve:

```js
import { Users, Articles, Tags, Comments, ArticleTags } from './models/index.js';

;(async () => {
  const models = [Users, Articles, Tags, Comments, ArticleTags]; // FK-safe order
  for (const model of models) {
    console.log('model -> ', model.name);
    await model.sync({ alter: true });
  }
  console.log('Migration finished successfully.');
})();
```

---

## E-mail service — `services/email.js`

Reuse the `express-app/services/email.js` pattern (Ethereal test transporter, `ejs.renderFile`).
You will call it from **two** flows: account activation and password reset. Two templates live
under `views/email/`:

```ejs
<!-- views/email/activate.ejs -->
<h2>Welcome, <%= data.name %>!</h2>
<p>Activate your account:</p>
<a href="<%= data.link %>">Activate</a>
```

```ejs
<!-- views/email/reset.ejs -->
<h2>Password reset</h2>
<p>You (or someone) asked to reset your password. This link expires in <%= data.ttl %> minutes:</p>
<a href="<%= data.link %>">Reset my password</a>
<p>If you didn't request this, ignore this e-mail.</p>
```

> Use an [Ethereal](https://ethereal.email) test account (same as `express-app`). On send, log the
> `nodemailer.getTestMessageUrl(info)` so you can open the e-mail in the browser and click the link.

---

## File upload — `middlewares/upload.js`

Copy `express-app/middlewares/upload.js` (multer disk storage → `./public/media`, UUIDv7 filename,
`image/*` only, 20 MB limit). Use `upload.single('file')` for both:

- `POST /users/avatar` — sets `users.avatar = req.file.filename`.
- `POST /articles/:id/cover` — sets `articles.cover = req.file.filename` (author-only).

Store **only the filename** in the DB; the public URL is `${BACKEND_HOST}/media/<filename>`.

---

## API Endpoints

### A. Auth + Forgot-password (`routes/users.js`)

| Method | Path                          | Auth | Body / Effect                                                     |
|--------|-------------------------------|:----:|-------------------------------------------------------------------|
| POST   | `/users/register`             |  —   | `{ name, email, password }` → create `pending`, e-mail activation |
| GET    | `/users/activate/:token`      |  —   | activate by `activationToken`                                     |
| POST   | `/users/login`                |  —   | `{ email, password }` → 401 if not `active`; returns Bearer token |
| POST   | `/users/forgot-password`      |  —   | `{ email }` → generate `resetToken` + `resetTokenExp`, e-mail link |
| POST   | `/users/reset-password/:token`|  —   | `{ password }` → validate token + expiry, set new password        |
| GET    | `/users/profile`              |  ✓   | current user (never return `password`/tokens)                      |
| POST   | `/users/avatar`               |  ✓   | `multipart/form-data` `file` → save avatar                         |

#### Forgot-password contract (the new concept)

`POST /users/forgot-password`:
1. Look up the user by `email`.
2. **Always respond `200` with the same generic message** (e.g. `"If that e-mail exists, a reset
   link was sent"`) — do **not** reveal whether the e-mail is registered (anti-enumeration).
3. If the user exists: set `resetToken = uuidv4()` and
   `resetTokenExp = now + RESET_TOKEN_TTL_MIN minutes`, then send the `reset` e-mail with the link
   `${BACKEND_HOST}/users/reset-password/${resetToken}` and `ttl = RESET_TOKEN_TTL_MIN`.

`POST /users/reset-password/:token`:
1. Find the user by `resetToken`.
2. Reject (`400 { errors: { token: 'Invalid or expired token' } }`) if no user **or**
   `moment().isAfter(resetTokenExp)`.
3. Set `password = Users.hashPassword(password)`, then **clear** `resetToken` and `resetTokenExp`
   (a reset token is single-use).
4. Respond `{ message: 'Password updated, please log in' }`.

> The reset token must be **one-time** (cleared after use) and **time-limited**. Logging in with
> the old password after a successful reset must fail; the new password must work.

### B. Articles — 1:N includes + M:N tags + cover upload (`routes/articles.js`)

| Method | Path                       | Auth | Description                                                       |
|--------|----------------------------|:----:|-------------------------------------------------------------------|
| POST   | `/articles`                |  ✓   | `{ title, body, tags?: string[] }` → author = current user        |
| GET    | `/articles`                |  —   | list (paginated), include `author` (name only) + `tags`           |
| GET    | `/articles/:id`            |  —   | one article **with** `author`, `tags`, and `comments` (+ comment author) |
| PUT    | `/articles/:id`            |  ✓   | author-only edit `{ title, body }`                                |
| DELETE | `/articles/:id`            |  ✓   | author-only delete                                                |
| POST   | `/articles/:id/cover`      |  ✓   | author-only `multipart` `file` → set cover                        |
| POST   | `/articles/:id/tags`       |  ✓   | `{ tags: string[] }` → upsert tags, `article.setTags(...)`        |

- On create with `tags`, **find-or-create** each tag by name, then `article.addTags([...])`.
- `GET /articles/:id` must use Sequelize `include` (eager load) to return:

```js
const article = await Articles.findByPk(id, {
  include: [
    { model: Users, as: 'author', attributes: ['id', 'name', 'avatar'] },
    { model: Tags,  as: 'tags',   through: { attributes: [] } },           // hide join row
    {
      model: Comments, as: 'comments',
      include: { model: Users, as: 'author', attributes: ['id', 'name'] },
    },
  ],
  order: [[{ model: Comments, as: 'comments' }, 'createdAt', 'DESC']],
});
```

### C. Comments — 1:N child (`routes/comments.js`, mounted under articles)

| Method | Path                          | Auth | Description                                   |
|--------|-------------------------------|:----:|-----------------------------------------------|
| POST   | `/articles/:id/comments`      |  ✓   | `{ body }` → comment by current user          |
| GET    | `/articles/:id/comments`      |  —   | list comments for the article (with author)   |

`POST` must 404 if the article doesn't exist, then create with `articleId` + `userId` set from the
route param and `req.userId`.

---

## Validation (Joi) — `middlewares/schemas/`

Mirror `express-app/middlewares/schemas/users.schema.js`. Examples:

```js
// users.schema.js
import Joi from 'joi';
export default {
  register: Joi.object({
    name:     Joi.string().min(2).max(50).required(),
    email:    Joi.string().email().required(),
    password: Joi.string().min(4).max(32).required(),
  }),
  login: Joi.object({
    email:    Joi.string().email().required(),
    password: Joi.string().min(4).max(32).required(),
  }),
  forgot: Joi.object({ email: Joi.string().email().required() }),
  reset:  Joi.object({ password: Joi.string().min(4).max(32).required() }),
};
```

```js
// articles.schema.js
import Joi from 'joi';
export default {
  create: Joi.object({
    title: Joi.string().min(3).max(120).required(),
    body:  Joi.string().min(1).required(),
    tags:  Joi.array().items(Joi.string().min(1).max(30)).max(10).default([]),
  }),
  update: Joi.object({
    title: Joi.string().min(3).max(120).required(),
    body:  Joi.string().min(1).required(),
  }),
  tags:   Joi.object({ tags: Joi.array().items(Joi.string().min(1).max(30)).min(1).required() }),
  list:   Joi.object({
    page:  Joi.number().integer().min(1).max(1000).default(1),
    limit: Joi.number().integer().min(5).max(50).default(10),
  }),
  idParam: Joi.object({ id: Joi.number().integer().positive().required() }),
};
```

Use the existing `validation(schema, 'body'|'query'|'params')` helper exactly as `express-app`'s
`routes/users.js` does.

---

## Business rules

1. **Login requires `status === 'active'`** — registering only creates a `pending` user; the
   activation e-mail link flips it to `active` (reuse the `express-app` activation flow).
2. **Author-only mutations** — `PUT/DELETE /articles/:id`, `POST /articles/:id/cover` and
   `POST /articles/:id/tags` must verify `article.authorId === req.userId`; otherwise `403`.
3. **Forgot-password never leaks account existence** (same generic 200 response, see contract).
4. **Reset token is single-use + time-limited** (clear after use; reject when expired).
5. **Never return secrets** — strip `password`, `activationToken`, `resetToken`, `resetTokenExp`
   from every JSON response (use `attributes` / `lodash` `_.omit`).
6. **Pagination** on `GET /articles` — `?page` (default 1), `?limit` (default 10, max 50). Return
   `{ result, count, page, limit }`.
7. **Tags are unique by name** — `findOrCreate` so the same tag is reused across articles (this is
   what makes the join table meaningful).

---

## Testing checklist

### Auth + activation
- [ ] `POST /users/register` creates a `pending` user and sends an activation e-mail (Ethereal preview URL logged).
- [ ] Login before activation → `401`.
- [ ] `GET /users/activate/:token` flips status to `active`; login then returns a Bearer token.

### Forgot / reset password (the new concept)
- [ ] `POST /users/forgot-password` with a **registered** e-mail sends a reset e-mail and sets `resetToken` + `resetTokenExp`.
- [ ] `POST /users/forgot-password` with an **unknown** e-mail returns the **same** generic 200 (no leak) and sends nothing.
- [ ] `POST /users/reset-password/:token` with a valid token sets the new password and **clears** the token.
- [ ] Reusing the same reset token a second time → `400`.
- [ ] An **expired** token (set `resetTokenExp` in the past) → `400`.
- [ ] After reset, the **old** password fails to log in and the **new** password works.

### File upload
- [ ] `POST /users/avatar` (auth, `multipart` `file`) stores a file in `public/media` and saves the filename on the user.
- [ ] `POST /articles/:id/cover` (author-only) sets the cover; a non-author gets `403`.
- [ ] A non-image upload is rejected by the multer `fileFilter`.

### Sequelize associations
- [ ] `GET /articles/:id` returns nested `author`, `tags`, and `comments` (each comment with its author) via `include`.
- [ ] Creating an article with `tags: ['node','sql','node']` produces **unique** tag rows (find-or-create) and links them in `article_tags`.
- [ ] `POST /articles/:id/tags` replaces/extends the tag set without creating duplicate `tags` rows.
- [ ] `POST /articles/:id/comments` creates a comment linked to both the article and the current user.
- [ ] `migrate.js` creates `users`, `articles`, `tags`, `comments`, `article_tags` with the right FK columns (`authorId`, `articleId`, `userId`, `tagId`).

### Hygiene
- [ ] No response ever contains `password`, `activationToken`, `resetToken`, or `resetTokenExp`.
- [ ] All protected routes are gated by the `authorization` middleware.
- [ ] All input is validated with Joi; `422` on validation error, `403` on ownership, `404` on missing resource.

---

## Submission

1. A zip / pull request of the new `mini-blog-app/` project (NOT a fork of `express-app`).
2. A `README.md` with:
   - How to run: `npm i`, `npm run build` (migrate), `npm run dev`.
   - The two Ethereal **preview URLs** (activation + reset) as screenshots or pasted links.
   - A 3–5 line note explaining **why the forgot-password response is identical for known and
     unknown e-mails** (account-enumeration prevention) and **why the reset token is one-time +
     time-limited**.
   - One screenshot of a `GET /articles/:id` JSON response showing the nested `author` / `tags` /
     `comments` (proving the associations + includes work).
3. A Postman / Insomnia collection (or a `curl` script) that walks register → activate → login →
   create article (+ tags) → upload cover → comment → forgot-password → reset-password → login with
   the new password.
4. `.env.example` checked in. **Never** check in `.env`.

---

## Evaluation criteria

| Area                                                                                  | Weight |
|---------------------------------------------------------------------------------------|:------:|
| Auth (register/activate/login, Bearer token, `active` gate)                           | 15%    |
| **Forgot/reset password** (e-mail link, one-time + expiring token, no enumeration leak)| 25%    |
| E-mail sending (nodemailer + ejs templates for both flows, preview URLs)              | 10%    |
| File upload (avatar + author-only cover, image-only filter, filename stored)          | 15%    |
| Sequelize associations — 1:N (`author`, `comments`) **and** M:N (`tags` via through)  | 20%    |
| Validation & errors (Joi on body/query/params; 422/403/404 correctly)                 | 10%    |
| Architectural compliance (ESM, class-based models, `db.sequelize.js`, association placement, no raw SQL/cookies) | 5% |

---

## Hints

- Generate tokens with `uuidv4()`; compute expiry with `moment().add(Number(RESET_TOKEN_TTL_MIN), 'minutes').toDate()` and check it with `moment().isAfter(user.resetTokenExp)`.
- Hide the join row in M:N includes with `through: { attributes: [] }`; restrict columns with `attributes: ['id','name']`.
- `findOrCreate` returns `[instance, created]` — destructure it: `const [tag] = await Tags.findOrCreate({ where: { name } });`.
- To order nested comments, use the nested-model order form: `order: [[{ model: Comments, as: 'comments' }, 'createdAt', 'DESC']]`.
- Avatar/cover uploads use `multipart/form-data` — in `curl`: `-F "file=@./pic.png"` with the `Authorization: Bearer <token>` header.
- Keep the reset flow boring and correct: **find by token → check expiry → set password → clear token**. Most bugs come from forgetting to clear the token (allowing reuse).

---

**Good luck! The point of this classwork is to wire five everyday backend concepts together on one
small app — and to get the forgot-password flow right: a single-use, time-limited token delivered
by e-mail that never reveals whether an account exists.** 🔐📨🖼️
