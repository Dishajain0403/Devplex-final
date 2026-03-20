import mysql from 'mysql2/promise';

async function testConnection() {
  try {
    const connection = await mysql.createConnection({
      host: 'localhost',
      port: 3306,
      user: 'root',
      password: 'mysql',
      database: 'devplex',
    });
    console.log('Successfully connected to database with password "mysql"!');
    await connection.end();
  } catch (err: any) {
    console.error('Connection failed with password "mysql":', err.message);
    
    // Try without password
    try {
      const conn2 = await mysql.createConnection({
        host: 'localhost',
        port: 3306,
        user: 'root',
        password: '',
        database: 'devplex',
      });
      console.log('Successfully connected to database with empty password!');
      await conn2.end();
    } catch (err2: any) {
      console.error('Connection failed with empty password:', err2.message);
    }
  }
}

testConnection();
