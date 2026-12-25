import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';

interface CartInput {
  name: string;
  brand?: string | null;
  barcode?: string | null;
  quantity?: number;
  sourceProductId?: string;
}

export function addCartItem(db: Pick<Prisma.TransactionClient, 'cartItem'>, userId: string, input: CartInput) {
  const barcode = input.barcode?.trim() || null;
  const quantity = input.quantity ?? 1;
  const data = {
    userId, barcode, quantity, name: input.name,
    brand: input.brand ?? null, sourceProductId: input.sourceProductId,
  };
  if (!barcode) return db.cartItem.create({ data });

  return db.cartItem.upsert({
    where: { userId_barcode: { userId, barcode } },
    create: data,
    update: {
      quantity: { increment: quantity },
      checked: false,
      sourceProductId: input.sourceProductId,
    },
  });
}

export function finishProduct(userId: string, id: string) {
  return prisma.$transaction(async tx => {
    // Only the first concurrent request can claim an active product.
    const claimed = await tx.product.updateMany({
      where: { userId, id, status: 'ACTIVE' },
      data: { status: 'CONSUMED', finishedAt: new Date(), localNotificationId: null },
    });
    if (!claimed.count) return null;
    const product = await tx.product.findUniqueOrThrow({ where: { id, userId } });
    return addCartItem(tx, userId, {
      name: product.name, brand: product.brand, barcode: product.barcode, sourceProductId: id,
    });
  });
}
