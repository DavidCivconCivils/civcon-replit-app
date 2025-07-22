import { Request, Response, NextFunction } from 'express';

interface CacheOptions {
  maxAge: number; // in seconds
  key?: (req: Request) => string;
}

const cache = new Map<string, { data: any; timestamp: number; maxAge: number }>();

export function createCacheMiddleware(options: CacheOptions) {
  return (req: Request, res: Response, next: NextFunction) => {
    const cacheKey = options.key ? options.key(req) : req.originalUrl;
    const cached = cache.get(cacheKey);
    
    if (cached && Date.now() - cached.timestamp < cached.maxAge * 1000) {
      return res.json(cached.data);
    }
    
    // Override res.json to cache the response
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

// Cleanup expired cache entries periodically
setInterval(() => {
  const now = Date.now();
  for (const [key, value] of cache.entries()) {
    if (now - value.timestamp >= value.maxAge * 1000) {
      cache.delete(key);
    }
  }
}, 5 * 60 * 1000); // Run every 5 minutes