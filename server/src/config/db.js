import mongoose from 'mongoose';
import { MongoClient } from 'mongodb';
import './env.js';

const uri = process.env.MONGODB_URI;
if (!uri) {
  throw new Error('MONGODB_URI is not defined');
}

export const client = new MongoClient(uri);
export const db = client.db();

export const connectDB = async () => {
  await client.connect();
  await mongoose.connect(uri);
  console.log(`MongoDB connected: ${mongoose.connection.host}`);
};

export const disconnectDB = async () => {
  await mongoose.disconnect();
  await client.close();
};
