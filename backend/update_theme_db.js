const db = require('./src/config/db');

async function main() {
  try {
    const [res] = await db.query("UPDATE event SET theme_color = '#5eadb6' WHERE theme_color = '#6B0B0C' OR theme_color IS NULL");
    console.log('Database updated successfully. Rows affected:', res.affectedRows);
  } catch (err) {
    console.error('Error updating DB:', err.message);
  } finally {
    process.exit(0);
  }
}

main();
