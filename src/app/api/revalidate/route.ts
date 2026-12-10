import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  const { secret } = await request.json();
  const expected = process.env.REVALIDATE_SECRET || "kanle-revalidate";
  if (secret !== expected) {
    return NextResponse.json({ message: "Invalid secret" }, { status: 401 });
  }
  revalidatePath("/", "layout");
  revalidatePath("/archives", "layout");
  // 详情页是动态路由：触发后由下次访问按需重新生成
  revalidatePath("/articles/[id]", "page");
  revalidatePath("/moments/[id]", "page");
  return NextResponse.json({ revalidated: true, now: Date.now() });
}
