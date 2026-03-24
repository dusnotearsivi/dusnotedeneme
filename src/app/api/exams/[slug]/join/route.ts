import { NextResponse } from "next/server";

import { joinExamSession } from "@/lib/exam-server";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{
    slug: string;
  }>;
};

export async function POST(request: Request, { params }: RouteContext) {
  try {
    const { slug } = await params;
    const body = (await request.json()) as {
      fullName?: string;
      email?: string;
      school?: string | null;
    };

    const fullName = body.fullName?.trim() ?? "";
    const email = body.email?.trim().toLowerCase() ?? "";

    if (fullName.length < 3 || !email.includes("@")) {
      return NextResponse.json(
        { message: "Valid full name and email are required." },
        { status: 400 },
      );
    }

    const payload = await joinExamSession(slug, {
      fullName,
      email,
      school: body.school ?? null,
    });

    return NextResponse.json(payload);
  } catch (error) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : "Join request failed." },
      { status: 500 },
    );
  }
}
