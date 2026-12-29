import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    { success: false, error: "Online payments are disabled. Cash on Delivery (COD) only." },
    { status: 410 }
  );
}
