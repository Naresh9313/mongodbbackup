import { MongoClient } from "mongodb";
import fs from "fs";
import path from "path";

const uri = "mongodb://localhost:27017";
const backupRoot = "./mongo_backup_for_restore"; 
async function backupAllDatabases() {
  const client = new MongoClient(uri);

  try {
    await client.connect();
    console.log("✅ Connected to MongoDB");

    const adminDb = client.db().admin();
    const { databases } = await adminDb.listDatabases();

    if (!fs.existsSync(backupRoot)) fs.mkdirSync(backupRoot);

    for (const { name: dbName } of databases) {
      if (["admin", "config", "local"].includes(dbName)) continue; // skip system DBs

      console.log(`📦 Backing up database: ${dbName}`);
      const db = client.db(dbName);
      const collections = await db.listCollections().toArray();

      const dbFolder = path.join(backupRoot, dbName);
      if (!fs.existsSync(dbFolder)) fs.mkdirSync(dbFolder);

      for (const { name: collName } of collections) {
        const coll = db.collection(collName);
        const docs = await coll.find({}).toArray();

        // Use Extended JSON (so ObjectId, Date, etc. are preserved)
        const extJson = JSON.stringify(docs, (key, value) => {
          if (value && value._bsontype === "ObjectID") {
            return { $oid: value.toString() };
          }
          if (value instanceof Date) {
            return { $date: value.toISOString() };
          }
          return value;
        }, 2);

        const filePath = path.join(dbFolder, `${collName}.json`);
        fs.writeFileSync(filePath, extJson);
        console.log(`  ✅ Exported ${collName} (${docs.length} docs)`);
      }
    }

    console.log("🎉 All databases backed up successfully!");
  } catch (err) {
    console.error("❌ Error during backup:", err);
  } finally {
    await client.close();
  }
}

backupAllDatabases();