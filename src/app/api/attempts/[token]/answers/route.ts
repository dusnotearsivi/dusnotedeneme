import { NextResponse } from "next/server";

import { saveAttemptAnswer } from "@/lib/exam-server";
import type { OptionKey } from "@/lib/types";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{
    token: string;
  }>;
};

export async function POST(request: Request, { params }: RouteContext) {
  try {
    const { token } = await params;
    const body = (await request.json()) as {
      questionKey?: string;
      selectedOption?: OptionKey | null;
    };

    if (!body.questionKey) {
      return NextResponse.json({ message: "Question key is required." }, { status: 400 });
    }

    const selectedOption =
      body.selectedOption && ["A", "B", "C", "D", "E"].includes(body.selectedOption)
        ? body.selectedOption
        : null;

    const payload = await saveAttemptAnswer(token, body.questionKey, selectedOption);
    return NextResponse.json(payload);
  } catch (error) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : "Answer could not be saved." },
      { status: 500 },
    );
  }
}
