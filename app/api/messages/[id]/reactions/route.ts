import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { ALLOWED_REACTIONS, isAllowedReaction } from "@/lib/reactions";

async function assertAccess(messageId: string, userId: string) {
  const message = await prisma.message.findUnique({
    where: { id: messageId },
    select: { conversationId: true },
  });
  if (!message) return false;
  const participant = await prisma.conversationParticipant.findUnique({
    where: { conversationId_userId: { conversationId: message.conversationId, userId } },
  });
  return !!participant;
}

const schema = z.object({
  emoji: z.string().refine(isAllowedReaction, {
    message: `Reactions are limited to: ${ALLOWED_REACTIONS.join(" ")}`,
  }),
});

// Toggles a single reaction per user per message: posting the same emoji
// again removes it, posting a different one replaces it.
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const userId = await getSessionUserId();
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const { id: messageId } = await params;
  if (!(await assertAccess(messageId, userId))) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await request.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid emoji" }, { status: 400 });
  }
  const { emoji } = parsed.data;

  const existing = await prisma.reaction.findFirst({ where: { messageId, userId } });

  if (existing && existing.emoji === emoji) {
    await prisma.reaction.delete({ where: { id: existing.id } });
  } else if (existing) {
    await prisma.reaction.update({ where: { id: existing.id }, data: { emoji } });
  } else {
    await prisma.reaction.create({ data: { messageId, userId, emoji } });
  }

  const reactions = await prisma.reaction.findMany({
    where: { messageId },
    include: { user: true },
  });

  return Response.json({
    reactions: reactions.map((r) => ({ emoji: r.emoji, userId: r.userId, userName: r.user.displayName })),
  });
}
