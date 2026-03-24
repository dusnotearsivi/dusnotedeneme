import { NextResponse } from "next/server";

import { getExamPageData } from "@/lib/exam-server";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{
    slug: string;
  }>;
};

export async function GET(_: Request, { params }: RouteContext) {
  const { slug } = await params;
  const payload = await getExamPageData(slug);

  if (!payload) {
    return NextResponse.json({ message: "Exam not found." }, { status: 404 });
  }

  return NextResponse.json(payload);
}
