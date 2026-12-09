import { DataTypes, Model, Optional } from "sequelize";
import sequelize from "../config/database";

interface FriendLinkAttributes {
  id: string;
  name: string;
  url: string;
  desc: string;
  email: string;
  avatar: string;
  category: string;
  sort: number;
  isVisible: boolean;
  lastCheckedAt: Date | null;
  isOnline: boolean | null;
  offlineSince: Date | null;
}

interface FriendLinkCreationAttributes extends Optional<FriendLinkAttributes, "id" | "desc" | "email" | "avatar" | "category" | "sort" | "isVisible" | "lastCheckedAt" | "isOnline" | "offlineSince"> {}

class FriendLink
  extends Model<FriendLinkAttributes, FriendLinkCreationAttributes>
  implements FriendLinkAttributes
{
  declare id: string;
  declare name: string;
  declare url: string;
  declare desc: string;
  declare email: string;
  declare avatar: string;
  declare category: string;
  declare sort: number;
  declare isVisible: boolean;
  declare lastCheckedAt: Date | null;
  declare isOnline: boolean | null;
  declare offlineSince: Date | null;
  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;
}

FriendLink.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    name: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    url: {
      type: DataTypes.STRING(500),
      allowNull: false,
    },
    desc: {
      type: DataTypes.STRING(255),
      allowNull: false,
      defaultValue: "",
    },
    email: {
      type: DataTypes.STRING(255),
      allowNull: false,
      defaultValue: "",
    },
    avatar: {
      type: DataTypes.STRING(512),
      allowNull: false,
      defaultValue: "",
    },
    category: {
      type: DataTypes.STRING(50),
      allowNull: false,
      defaultValue: "",
    },
    sort: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    isVisible: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    lastCheckedAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    isOnline: {
      type: DataTypes.BOOLEAN,
      allowNull: true,
    },
    offlineSince: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    sequelize,
    tableName: "friend_links",
  }
);

export default FriendLink;
