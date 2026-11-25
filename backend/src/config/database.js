const mongoose = require('mongoose');
const { initializeAuthSecurity } = require('../services/authSecurity');
const { logErrorDetails } = require('../utils/requestDiagnostics');

const readPositiveInteger = (name, fallback) => {
  const value = Number(process.env[name]);
  return Number.isInteger(value) && value > 0 ? value : fallback;
};

const readNonNegativeInteger = (name, fallback) => {
  const value = Number(process.env[name]);
  return Number.isInteger(value) && value >= 0 ? value : fallback;
};

const connectDB = async () => {
  try {
    if (process.env.NODE_ENV === 'production' && !process.env.MONGODB_URI) throw new Error('MONGODB_URI es obligatoria en produccion.');
    const mongoURI = process.env.MONGODB_URI || 'mongodb://localhost:27017/sistema_gestion';
    mongoose.set('strictQuery', true);
    mongoose.set('autoIndex', process.env.NODE_ENV !== 'production');
    mongoose.set('autoCreate', process.env.NODE_ENV !== 'production');

    const conn = await mongoose.connect(mongoURI, {
      serverSelectionTimeoutMS: readPositiveInteger('MONGODB_SERVER_SELECTION_TIMEOUT_MS', 10000),
      connectTimeoutMS: readPositiveInteger('MONGODB_CONNECT_TIMEOUT_MS', 10000),
      socketTimeoutMS: readPositiveInteger('MONGODB_SOCKET_TIMEOUT_MS', 45000),
      maxPoolSize: readPositiveInteger('MONGODB_MAX_POOL_SIZE', 5),
      minPoolSize: readNonNegativeInteger('MONGODB_MIN_POOL_SIZE', 0),
      retryWrites: true
    });
    await require('../services/employeeIdentityMigration').migrateEmployeeIdentities();
    await initializeAuthSecurity();
    await require('../services/sessions').initializeSessions();
    await require('../middleware/uploadBudget').initialize();
    console.log(` MongoDB Connected: ${conn.connection.host}`);
    console.log(` Database: ${conn.connection.name}`);

    conn.connection.on('disconnected', () => {
      console.error('MongoDB disconnected. The application will retry database operations when the connection returns.');
    });
    conn.connection.on('error', error => {
      console.error('MongoDB connection error:', error.message);
    });

    return conn;
  } catch (error) {
    logErrorDetails('MongoDB connection error', error);
    throw error;
  }
};

module.exports = { connectDB };