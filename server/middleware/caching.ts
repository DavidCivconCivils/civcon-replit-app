import { Request, Response, NextFunction } from 'express';
import { maybeCompanyId } from '../companyContext';

interface CacheOptions {
  maxAge: number; // in seconds
  key?: (req: Request) => string;
}

const cache = new Map<string, { data: any; timestamp: number; maxAge: number }>();

export function createCacheMiddleware(options: CacheOptions) {
  return (req: Request, res: Response, next: NextFunction) => {
    // Responses are company data, so each company has its own cache entries.
    const cacheKey = `company:${maybeCompanyId() ?? 'none'}|${options.key ? options.key(req) : req.originalUrl}`;
    const cached = cache.get(cacheKey);
    
    if (cached && Date.now() - cached.timestamp < cached.maxAge * 1000) {
      return res.json(cached.data);
    }
    
    const originalJson = res.json.bind(res);
    res.json = function(data: any) {
      cache.set(cacheKey, {
        data,
        timestamp: Date.now(),
        maxAge: options.maxAge
      });
      return originalJson(data);
    };
    
    next();
  };
}

export function invalidateCache(pattern?: string) {
  if (!pattern) {
    cache.clear();
    return;
  }
  for (const key of Array.from(cache.keys())) {
    if (key.includes(pattern)) {
      cache.delete(key);
    }
  }
}

setInterval(() => {
  const now = Date.now();
  for (const [key, value] of Array.from(cache.entries())) {
    if (now - value.timestamp >= value.maxAge * 1000) {
      cache.delete(key);
    }
  }
}, 5 * 60 * 1000);