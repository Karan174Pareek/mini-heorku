const fs = require('fs');
const path = require('path');
let mongoose;
try {
  mongoose = require('mongoose');
} catch (_) {
  mongoose = require(path.resolve(__dirname, '../../apps/api/node_modules/mongoose'));
}

const mongoUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/pushr';
const targetDir = process.argv[2] || path.resolve(__dirname, '../../backup/latest/mongo');

async function backup() {
  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });
  const db = mongoose.connection.db;

  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }

  const collections = ['apps', 'releases', 'users'];
  const summary = {};

  for (const collName of collections) {
    try {
      const coll = db.collection(collName);
      const docs = await coll.find({}).toArray();
      const filePath = path.join(targetDir, `${collName}.json`);
      fs.writeFileSync(filePath, JSON.stringify(docs, null, 2), 'utf8');
      summary[collName] = docs.length;
      console.log(`[Backup DB] Exported ${docs.length} documents from '${collName}' to ${filePath}`);
    } catch (err) {
      console.warn(`[Backup DB] Warning reading collection '${collName}': ${err.message}`);
      summary[collName] = 0;
    }
  }

  fs.writeFileSync(path.join(targetDir, 'meta.json'), JSON.stringify({
    timestamp: new Date().toISOString(),
    collections: summary,
  }, null, 2), 'utf8');

  await mongoose.disconnect();
  console.log('[Backup DB] MongoDB backup completed successfully.');
}

backup().catch((err) => {
  console.error('[Backup DB ERROR]', err);
  process.exit(1);
});
