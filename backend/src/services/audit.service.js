import prisma from "../config/prisma.js";

// Append one immutable audit row for a mutating admin action. Accepts an
// optional transaction client (`tx`) so money-touching actions write their
// audit row INSIDE the same transaction as the change itself — either both
// commit or neither does.
//
// `before`/`after` should be small plain objects snapshotting only the fields
// the action touched (not whole rows) so the log stays readable.
export const record = async (
  { adminId, action, targetType, targetId, before, after, reason },
  tx = prisma
) => {
  return tx.adminAuditLog.create({
    data: {
      adminId,
      action,
      targetType,
      targetId: targetId != null ? String(targetId) : null,
      before: before ?? undefined,
      after: after ?? undefined,
      reason: reason ?? null,
    },
  });
};

export const list = async ({ page = 1, limit = 20, adminId, targetType, action }) => {
  const where = {
    ...(adminId ? { adminId } : {}),
    ...(targetType ? { targetType } : {}),
    ...(action ? { action } : {}),
  };
  const skip = (page - 1) * limit;

  const [total, logs] = await Promise.all([
    prisma.adminAuditLog.count({ where }),
    prisma.adminAuditLog.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: "desc" },
      include: {
        admin: { select: { id: true, name: true, email: true } },
      },
    }),
  ]);

  return { total, page, limit, totalPages: Math.ceil(total / limit), logs };
};
