import { NextResponse } from "next/server";

import { startAttempt } from "@/lib/exam-server";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{
    token: string;
  }>;
};

export async function POST(_: Request, { params }: RouteContext) {
  try {
    const { token } = await params;
    const payload = await startAttempt(token);

    return NextResponse.json(payload);
  } catch (error) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : "Attempt could not be started." },
      { status: 500 },
    );
  }
}
