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