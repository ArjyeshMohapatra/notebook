import { NextResponse } from "next/server";
import {count} from "drizzle-orm";
import {db} from "@/libs/db";
import {users} from "@/libs/schema";

export async function GET() {
    try {
        const [{total}] = await db.select({total: count()}).from(users);
        return NextResponse.json({ ok: true, db: "test", userCount: total});
    } catch (err) {
        console.error("DB connection error:", err);
        return NextResponse.json({ ok: false, error: String(err) }, { status: 500 });
      }
}