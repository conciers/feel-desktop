import fs from "node:fs/promises";
const source=await fs.readFile("worker/index.js","utf8");
await fs.writeFile("supabase/worker.js",source.replace('import { handleReleaseRequest } from "./releases.js";',"const handleReleaseRequest = async () => null;"));
console.log("Prepared Supabase API module; deploy with supabase/index.ts and database.ts.");
