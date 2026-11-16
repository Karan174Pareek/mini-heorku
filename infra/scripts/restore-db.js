const fs = require('fs');
const path = require('path');
let mongoose;
try {
  mongoose = require('mongoose');
} catch (_) {
  mongoose = require(path.resolve(__dirname, '../../apps/api/node_modules/mongoose'));
}

const mongoUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/pushr';
const sourceDir = process.argv[2] || path.resolve(__dirname, '../../backup/latest/mongo');

async function restore() {
  if (!fs.existsSync(sourceDir)) {
    throw new Error(`Backup source directory '${sourceDir}' does not exist`);
  }

  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });
  const db = mongoose.connection.db;

  const { ObjectId } = mongoose.Types;
  const collections = ['apps', 'releases', 'users'];

  for (const collName of collections) {
    const filePath = path.join(sourceDir, `${collName}.json`);
    if (!fs.existsSync(filePath)) {
      console.log(`[Restore DB] Skipping '${collName}': ${filePath} not found`);
      continue;
    }

    const raw = fs.readFileSync(filePath, 'utf8');
    const docs = JSON.parse(raw);
    if (!Array.isArray(docs) || docs.length === 0) {
      console.log(`[Restore DB] Collection '${collName}' has 0 records in backup.`);
      continue;
    }

    const coll = db.collection(collName);
    let upsertedCount = 0;

    for (const doc of docs) {
      let filter;
      if (collName === 'apps' && doc.slug) {
        filter = { slug: doc.slug };
      } else if (collName === 'users' && doc.email) {
        filter = { email: doc.email };
      } else if (doc._id && ObjectId.isValid(doc._id)) {
        filter = { _id: new ObjectId(doc._id) };
      } else {
        filter = { _id: doc._id };
      }

      if (doc._id && typeof doc._id === 'string' && ObjectId.isValid(doc._id)) {
        doc._id = new ObjectId(doc._id);
      }
      if (doc.ownerId && typeof doc.ownerId === 'string' && ObjectId.isValid(doc.ownerId)) {
        doc.ownerId = new ObjectId(doc.ownerId);
      }
      if (doc.currentRelease && typeof doc.currentRelease === 'string' && ObjectId.isValid(doc.currentRelease)) {
        doc.currentRelease = new ObjectId(doc.currentRelease);
      }

      await coll.replaceOne(filter, doc, { upsert: true });
      upsertedCount++;
    }

    console.log(`[Restore DB] Restored/upserted ${upsertedCount} documents in '${collName}'`);
  }

  await mongoose.disconnect();
  console.log('[Restore DB] MongoDB restore completed successfully.');
}

restore().catch((err) => {
  console.error('[Restore DB ERROR]', err);
  process.exit(1);
});
