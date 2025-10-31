import { MongoClient, ObjectId } from "mongodb";
import fs from "fs";
import path from "path";

const uri = "mongodb://localhost:27017"; // your MongoDB connection URI
const backupRoot = "./mongo_backup_for_restore"; // must match backup folder

async function restoreAllDatabases() {
  const client = new MongoClient(uri);

  try {
    await client.connect();
    console.log("✅ Connected to MongoDB for restore");

    const dbFolders = fs.readdirSync(backupRoot);

    for (const dbName of dbFolders) {
      const dbPath = path.join(backupRoot, dbName);
      if (!fs.statSync(dbPath).isDirectory()) continue;

      console.log(`♻️ Restoring database: ${dbName}`);
      const db = client.db(dbName);
      const files = fs.readdirSync(dbPath);

      for (const file of files) {
        if (!file.endsWith(".json")) continue;

        const collName = file.replace(".json", "");
        const jsonData = JSON.parse(fs.readFileSync(path.join(dbPath, file), "utf-8"));

        // Convert $oid and $date back to real BSON types
        const docs = jsonData.map(doc => JSON.parse(
          JSON.stringify(doc)
            .replace(/\{"\$oid":"(.*?)"\}/g, (_, id) => `"${id}"`)
            .replace(/\{"\$date":"(.*?)"\}/g, (_, date) => `"${date}"`)
        ));

        // Drop old collection and reinsert
        await db.collection(collName).deleteMany({});
        if (docs.length) await db.collection(collName).insertMany(docs);

        console.log(`  ✅ Restored ${collName} (${docs.length} docs)`);
      }
    }

    console.log("🎉 All databases restored successfully!");
  } catch (err) {
    console.error("❌ Error during restore:", err);
  } finally {
    await client.close();
  }
}

restoreAllDatabases();