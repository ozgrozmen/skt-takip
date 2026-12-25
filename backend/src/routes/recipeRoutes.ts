import { asyncRoute } from '../middleware/asyncRoute';
import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth';
import { getRecipeSuggestionsForUser } from '../services/recipeService';
import { prisma } from '../config/prisma';

export const recipeRouter = Router();

recipeRouter.use(requireAuth);

recipeRouter.get('/suggestions', asyncRoute(async (req, res) => {
  const productId = req.query.productId as string | undefined;
  const result = await getRecipeSuggestionsForUser(req.user!.userId, {
    focusProductId: productId,
  });
  res.json(result);
}));

recipeRouter.post('/ai-suggest', asyncRoute(async (req, res) => {
  const schema = z.object({
    ingredients: z.array(z.string().min(1)).max(10).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Geçersiz malzeme listesi.' });
    return;
  }

  // Keep the old endpoint for installed clients, using the same catalog rules.
  const { suggestions } = await getRecipeSuggestionsForUser(req.user!.userId, {
    ingredientNames: parsed.data.ingredients,
  });
  res.json({ provider: 'CATALOG', recipes: suggestions });
}));

recipeRouter.get('/catalog', asyncRoute(async (_req, res) => {
  const recipes = await prisma.recipe.findMany({
    include: { ingredients: true },
    orderBy: { title: 'asc' },
  });
  res.json({ recipes });
}));
