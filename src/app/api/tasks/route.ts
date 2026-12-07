import { NextResponse } from "next/server";
import { getTaskSummaries } from "@/lib/tasks";

export function GET() {
  return NextResponse.json(getTaskSummaries());
}