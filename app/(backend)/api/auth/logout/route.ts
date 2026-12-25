import { NextResponse } from "next/server";
import { clearSession } from "@/libs/session";

export async function POST() {
  await clearSession();
  return NextResponse.json({ status: true });
}