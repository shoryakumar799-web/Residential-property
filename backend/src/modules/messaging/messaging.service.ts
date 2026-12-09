import { audit, type AuditCtx } from '../../lib/audit';
import { E } from '../../lib/errors';
import { notify } from '../../lib/notify';
import { pageArgs, pageMeta, type Pagination } from '../../lib/pagination';
import { prisma } from '../../lib/prisma';
import { canManage, contactUserId } from '../../lib/scope';
import type { AuthUser } from '../../middleware/auth';

async function participantConversation(user: AuthUser, id: string) {
  const c = await prisma.conversation.findUnique({ where: { id }, include: { property: { select: { id: true, title: true } } } });
  // 404 (not 403) so conversation ids cannot be probed.
  if (!c || (c.buyerId !== user.id && c.sellerId !== user.id)) throw E.notFound('Conversation not found');
  return c;
}

export async function startConversation(user: AuthUser, propertyId: string, body: string, ctx: AuditCtx) {
  const p = await prisma.property.findFirst({ where: { id: propertyId, status: 'PUBLISHED', owner: { status: 'ACTIVE' } } });
  if (!p) throw E.notFound('Property not found or no longer available');
  if (canManage(user, p)) throw E.unprocessable('You cannot message yourself about your own listing');
  const sellerId = contactUserId(p);
  return prisma.$transaction(async (tx) => {
    const conv = await tx.conversation.upsert({
      where: { propertyId_buyerId: { propertyId, buyerId: user.id } },
      create: { propertyId, buyerId: user.id, sellerId },
      update: {},
    });
    const msg = await tx.message.create({ data: { conversationId: conv.id, senderId: user.id, body } });
    await tx.conversation.update({ where: { id: conv.id }, data: { lastMessageAt: msg.createdAt } });
    await audit(tx, ctx, 'CONVERSATION_MESSAGE_SENT', 'Conversation', conv.id);
    await notify(tx, conv.sellerId, 'MESSAGE_RECEIVED', 'New message', `${user.name} sent a message about "${p.title}".`, { conversationId: conv.id });
    return { conversation: conv, message: msg };
  });
}

export async function sendMessage(user: AuthUser, conversationId: string, body: string) {
  const c = await participantConversation(user, conversationId);
  const to = c.buyerId === user.id ? c.sellerId : c.buyerId;
  return prisma.$transaction(async (tx) => {
    const msg = await tx.message.create({ data: { conversationId, senderId: user.id, body } });
    await tx.conversation.update({ where: { id: conversationId }, data: { lastMessageAt: msg.createdAt } });
    await notify(tx, to, 'MESSAGE_RECEIVED', 'New message', `${user.name} sent a message about "${c.property.title}".`, { conversationId });
    return msg;
  });
}

export async function listConversations(user: AuthUser, p: Pagination) {
  const where = { OR: [{ buyerId: user.id }, { sellerId: user.id }] };
  const [total, rows] = await Promise.all([
    prisma.conversation.count({ where }),
    prisma.conversation.findMany({
      where, orderBy: { lastMessageAt: 'desc' }, ...pageArgs(p),
      include: {
        property: { select: { id: true, title: true } },
        buyer: { select: { id: true, name: true } },
        seller: { select: { id: true, name: true } },
        messages: { orderBy: { createdAt: 'desc' }, take: 1, select: { body: true, senderId: true, createdAt: true } },
        _count: { select: { messages: { where: { readAt: null, senderId: { not: user.id } } } } },
      },
    }),
  ]);
  return {
    items: rows.map(({ messages, _count, ...c }) => ({ ...c, lastMessage: messages[0] ?? null, unreadCount: _count.messages })),
    meta: pageMeta(p, total),
  };
}

export async function listMessages(user: AuthUser, conversationId: string, p: Pagination) {
  await participantConversation(user, conversationId);
  const where = { conversationId };
  const [total, rows] = await Promise.all([
    prisma.message.count({ where }),
    prisma.message.findMany({ where, orderBy: { createdAt: 'desc' }, ...pageArgs(p), select: { id: true, senderId: true, body: true, readAt: true, createdAt: true } }),
  ]);
  return { items: rows, meta: pageMeta(p, total) };
}

export async function markRead(user: AuthUser, conversationId: string) {
  await participantConversation(user, conversationId);
  const r = await prisma.message.updateMany({ where: { conversationId, senderId: { not: user.id }, readAt: null }, data: { readAt: new Date() } });
  return { marked: r.count };
}
