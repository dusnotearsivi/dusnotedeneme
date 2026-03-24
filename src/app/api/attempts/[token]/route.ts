import { NextResponse } from "next/server";

import { getAttemptState } from "@/lib/exam-server";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{
    token: string;
  }>;
};

export async function GET(_: Request, { params }: RouteContext) {
  try {
    const { token } = await params;
    const payload = await getAttemptState(token);

    if (!payload) {
      return NextResponse.json({ message: "Attempt not found." }, { status: 404 });
    }

    return NextResponse.json(payload);
  } catch (error) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : "Attempt request failed." },
      { status: 500 },
    );
  }
}
