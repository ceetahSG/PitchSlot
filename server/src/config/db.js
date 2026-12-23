import mongoose from "mongoose";
import { MongoClient } from "mongodb";
import "./env.js";

const uri = process.env.MONGODB_URI;
if (!uri) {
  throw new Error("MONGODB_URI is not defined");
}

const DB_NAME = "PitchSlot";

export const client = new MongoClient(uri);
export const db = client.db(DB_NAME);

let connectionPromise;

export const connectDB = () => {
  if (!connectionPromise) {
    connectionPromise = (async () => {
      await client.connect();
      await mongoose.connect(uri, { dbName: DB_NAME });
      console.log(`MongoDB connected: ${mongoose.connection.host}`);
    })().catch((error) => {
      connectionPromise = undefined;
      throw error;
    });
  }

  return connectionPromise;
};

export const disconnectDB = async () => {
  await mongoose.disconnect();
  await client.close();
  connectionPromise = undefined;
};
