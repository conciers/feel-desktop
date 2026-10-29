import postgres from "npm:postgres@3.4.7";
import worker from "./worker.js";
import { createDatabase } from "./database.ts";
const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 2, idle_timeout: 20, connect_timeout: 10, connection: { search_path: "feel_private,public" } });
const DB = createDatabase(sql);
Deno.serve(async (request: Request) => {
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/(?:functions\/v1\/)?feel-api/, "") || "/";
  try {
    const config = await sql`select value from config where key='password_pepper'`;
    const rewritten = new Request("https://feel-music-api.grassyiris20.chatgpt.site"+path+url.search, request);
    return await worker.fetch(rewritten,{DB,PASSWORD_PEPPER:config[0]?.value},{waitUntil:(p:Promise<unknown>)=>EdgeRuntime.waitUntil(p)});
  } catch (e) {
    console.error("API infrastructure failure",e instanceof Error ? e.name : "Error");
    return Response.json({message:"Service temporarily unavailable"},{status:503});
  }
});
