import type { RequestHandler } from 'express';

// Express 4 does not forward rejected promises to error middleware.
export function asyncRoute(handler: RequestHandler<Record<string, string>>): RequestHandler<Record<string, string>> {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}
