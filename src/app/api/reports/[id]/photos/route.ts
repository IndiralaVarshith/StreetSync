import { handle, json, requireUser } from "@/lib/api";
import { photoEntries } from "@/lib/photos";

export const GET = handle(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  await requireUser(); // also enforced by the proxy; kept as defence in depth
  const { id } = await params;
  return json({ photos: await photoEntries({ reportId: id }) });
});
