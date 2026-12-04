import { DataTypes, Model, Optional } from "sequelize";
import sequelize from "../config/database";

export interface AiRecordAttributes {
  id: string;
  type: string;
  action: string;
  postId: string | null;
  title: string;
  prompt: string;
  result: string;
  provider: string;
  model: string;
  status: string;
  createdAt?: Date;
  updatedAt?: Date;
}

interface AiRecordCreationAttributes
  extends Optional<AiRecordAttributes, "id" | "postId" | "status"> {}

class AiRecord
  extends Model<AiRecordAttributes, AiRecordCreationAttributes>
  implements AiRecordAttributes
{
  declare id: string;
  declare type: string;
  declare action: string;
  declare postId: string | null;
  declare title: string;
  declare prompt: string;
  declare result: string;
  declare provider: string;
  declare model: string;
  declare status: string;
  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;
}

AiRecord.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    type: {
      type: DataTypes.STRING(40),
      allowNull: false,
      defaultValue: "chat",
    },
    action: {
      type: DataTypes.STRING(40),
      allowNull: false,
      defaultValue: "",
    },
    postId: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    title: {
      type: DataTypes.STRING(300),
      allowNull: false,
      defaultValue: "",
    },
    prompt: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    result: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    provider: {
      type: DataTypes.STRING(40),
      allowNull: false,
      defaultValue: "openai",
    },
    model: {
      type: DataTypes.STRING(200),
      allowNull: false,
      defaultValue: "",
    },
    status: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: "success",
    },
  },
  {
    sequelize,
    tableName: "ai_records",
  }
);

export default AiRecord;
