import assert from 'node:assert/strict';
import test from 'node:test';
import type { Prisma } from '@prisma/client';
import { prisma } from '../src/config/prisma';
import { addCartItem, finishProduct } from '../src/services/cartService';
import { getRecipeSuggestionsForUser } from '../src/services/recipeService';
import { checkAndDispatchExpiryNotifications } from '../src/services/notificationService';

function fakeCart() {
  const rows = new Map<string, { quantity: number; checked: boolean }>();
  const cartItem = {
    upsert({ where, create, update }: Prisma.CartItemUpsertArgs) {
      const key = JSON.stringify(where.userId_barcode);
      const row = rows.get(key);
      if (row) {
        row.quantity += (update.quantity as Prisma.IntFieldUpdateOperationsInput).increment!;
        row.checked = Boolean(update.checked);
      } else {
        rows.set(key, { quantity: create.quantity ?? 1, checked: false });
      }
      return rows.get(key);
    },
  };
  return { rows, db: { cartItem } as unknown as Pick<Prisma.TransactionClient, 'cartItem'> };
}

test('same barcode increments quantity, unchecks the item and stays scoped to its owner', async () => {
  const { db, rows } = fakeCart();
  const input = { name: 'Süt', barcode: '00123' };
  const item = await addCartItem(db, 'a', input);
  item.checked = true;
  await addCartItem(db, 'a', { ...input, barcode: ' 00123 ' });
  assert.equal(rows.size, 1);
  assert.equal(item.quantity, 2);
  assert.equal(item.checked, false);
  await addCartItem(db, 'b', input);
  assert.equal(rows.size, 2);
  assert.equal(item.quantity, 2);
});

test('finish claims one active product once and excludes it from recipes and notifications', async t => {
  const { db, rows } = fakeCart();
  const product = {
    id: 'p', userId: 'u', name: 'Süt', barcode: '00123', category: 'Süt',
    status: 'ACTIVE', expiryDate: new Date(), finishedAt: null, localNotificationId: 'local',
  };
  const select = (status: string) => product.status === status ? [product] : [];
  const tx = {
    ...db,
    product: {
      updateMany({ where, data }: Prisma.ProductUpdateManyArgs) {
        if (where?.id !== product.id || where.userId !== product.userId || where.status !== product.status) {
          return { count: 0 };
        }
        Object.assign(product, data);
        return { count: 1 };
      },
      findUniqueOrThrow: () => product,
    },
  };
  function stub(target: object, key: string, implementation: Function) {
    const original = Reflect.get(target, key);
    Reflect.set(target, key, implementation);
    t.after(() => { Reflect.set(target, key, original); });
  }
  stub(prisma, '$transaction', (fn: (client: typeof tx) => unknown) => fn(tx));
  stub(prisma.user, 'findUnique', () => ({ alertDaysBefore: 2 }));
  stub(prisma.product, 'findMany', ({ where }: {where: {status: string}}) => select(where.status));
  stub(prisma.recipe, 'findMany', () => [{
    id: 'recipe', category: 'Tatlı', ingredients: [{ name: 'Süt' }, { name: 'Muz' }],
  }]);
  stub(prisma.user, 'findMany', ({ include }: {include: {products: {where: {status: string}}}}) => {
    assert.equal(include.products.where.status, 'ACTIVE');
    return [{ id: 'u', products: select(include.products.where.status) }];
  });

  assert.equal((await getRecipeSuggestionsForUser('u')).suggestions.length, 1);
  assert.equal(await finishProduct('other', 'p'), null);
  await finishProduct('u', 'p');
  assert.equal(await finishProduct('u', 'p'), null);
  assert.equal([...rows.values()][0].quantity, 1);
  assert.equal(product.status, 'CONSUMED');
  assert.ok(product.finishedAt);
  assert.equal(product.localNotificationId, null);
  assert.deepEqual((await getRecipeSuggestionsForUser('u')).suggestions, []);
  assert.equal((await checkAndDispatchExpiryNotifications('u')).notificationsCreated, 0);
});
