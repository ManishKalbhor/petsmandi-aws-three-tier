// ==================================================
// DESIGN PATTERN: SINGLETON
// --------------------------------------------------
// Only ONE DatabaseConnection object exists in the whole application.
// - The constructor stops a second instance from being created.
// - DatabaseConnection.getInstance() always returns the same object.
// - connect() caches the connection promise, so calling it many times
//   (server start, tests, scripts) opens only one MongoDB connection.
// ==================================================
const mongoose = require('mongoose');

class DatabaseConnection {
  // The single shared instance (class-level / static field).
  static instance = null;

  constructor() {
    if (DatabaseConnection.instance) {
      return DatabaseConnection.instance;
    }

    this.connectionPromise = null;
    DatabaseConnection.instance = this;
  }

  // Global access point to the single instance.
  static getInstance() {
    if (!DatabaseConnection.instance) {
      DatabaseConnection.instance = new DatabaseConnection();
    }

    return DatabaseConnection.instance;
  }

  connect() {
    if (!this.connectionPromise) {
      if (!process.env.MONGO_URI) {
        return Promise.reject(
          new Error('MONGO_URI is not configured in environment variables')
        );
      }

      this.connectionPromise = mongoose.connect(
        process.env.MONGO_URI,
        {
          serverSelectionTimeoutMS: 10000
        }
      )
        .then((conn) => {
          console.log(`MongoDB Connected: ${conn.connection.host}`);
          return conn;
        })
        .catch((error) => {
          this.connectionPromise = null;
          console.error(`MongoDB connection error: ${error.message}`);
          throw error;
        });
    }

    return this.connectionPromise;
  }
}

// Exported as a function so existing code (`connectDB()`) keeps working.
module.exports = () => DatabaseConnection.getInstance().connect();
module.exports.DatabaseConnection = DatabaseConnection;
