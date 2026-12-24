const dns = require('dns');
const mongoose = require('mongoose');
const { env } = require('./env');

let connectionPromise = null;

async function connectWithDnsFallback() {
  mongoose.set('strictQuery', true);
  try {
    return await mongoose.connect(env.mongo.uri, {
      serverSelectionTimeoutMS: 12000
    });
  } catch (err) {
    // On some Windows networks, default DNS refuses mongodb+srv SRV lookups
    if (String(err.message || '').includes('querySrv') && env.mongo.uri.startsWith('mongodb+srv://')) {
      dns.setServers(['8.8.8.8', '1.1.1.1']);
      return await mongoose.connect(env.mongo.uri, {
        serverSelectionTimeoutMS: 12000
      });
    }
    throw err;
  }
}

async function connectDb() {
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  if (!connectionPromise) {
    connectionPromise = connectWithDnsFallback().catch((err) => {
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
