import { NextResponse } from "next/server";
import { getPublicModels } from "@/lib/models";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json(getPublicModels());
}