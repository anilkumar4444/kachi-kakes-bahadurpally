const mongoose = require('mongoose');
const { env } = require('./env');

let connectionPromise = null;

async function connectDb() {
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  if (!connectionPromise) {
    mongoose.set('strictQuery', true);
    connectionPromise = mongoose.connect(env.mongo.uri, {
      serverSelectionTimeoutMS: 10000
    }).catch((err) => {
      connectionPromise = null;
      throw err;
    });
  }
  await connectionPromise;
  return mongoose.connection;
}

async function testConnection() {
  await connectDb();
  await mongoose.connection.db.admin().ping();
  return true;
}

module.exports = { mongoose, connectDb, testConnection };
