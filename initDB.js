const mysql = require('mysql2/promise');

async function setup() {
  try {
    // Connect to MySQL server first to create the db if it doesn't exist
    const connection = await mysql.createConnection({
      host: 'localhost',
      port: 3306,
      user: 'root',
      password: 'mysql'
    });

    console.log("Connected to MySQL server.");

    // Create database
    await connection.query("CREATE DATABASE IF NOT EXISTS devplex;");
    console.log("Database 'devplex' created or already exists.");

    // Switch to database
    await connection.changeUser({ database: 'devplex' });

    // Create users table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS users (
          id INT AUTO_INCREMENT PRIMARY KEY,
          username VARCHAR(50) NOT NULL UNIQUE,
          email VARCHAR(100) NOT NULL UNIQUE,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log("Table 'users' created or already exists.");

    // Create generated_code table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS generated_code (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_id INT,
          prompt TEXT NOT NULL,
          code_type ENUM('react', 'html') NOT NULL,
          generated_result LONGTEXT NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
      );
    `);
    console.log("Table 'generated_code' created or already exists.");

    // Create conversations table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS conversations (
          id VARCHAR(36) PRIMARY KEY,
          title VARCHAR(255) NOT NULL DEFAULT 'New Chat',
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      );
    `);
    console.log("Table 'conversations' created or already exists.");

    // Create messages table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS messages (
          id INT AUTO_INCREMENT PRIMARY KEY,
          conversation_id VARCHAR(36) NOT NULL,
          role ENUM('user', 'assistant') NOT NULL,
          content LONGTEXT NOT NULL,
          timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
      );
    `);
    console.log("Table 'messages' created or already exists.");

    await connection.end();
    console.log("Database setup complete.");
  } catch (error) {
    console.error("Failed to setup database:", error);
  }
}

setup();
