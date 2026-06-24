import { DataTypes, Model } from "sequelize";
import md5 from "md5";
import db from "../clients/db.sequelize.js";

class Users extends Model {
  static hashPassword(password) {
    return md5(md5(password) + process.env.PASSWORD_SECRET);
  }
}

Users.init(
  {
    id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
    name: { type: DataTypes.STRING, allowNull: false },
    email: { type: DataTypes.STRING, allowNull: false, unique: true },
    password: { type: DataTypes.STRING, allowNull: false },
    status: { type: DataTypes.STRING, defaultValue: "pending" },
    avatar: { type: DataTypes.STRING },
    activationToken: { type: DataTypes.STRING },
    resetToken: { type: DataTypes.STRING },
    resetTokenExp: { type: DataTypes.DATE },
  },
  {
    sequelize: db,
    modelName: "users",
    tableName: "users",
    timestamps: true,
  },
);

export default Users;
