import crypto from 'crypto';

interface CachedPDF {
  buffer: Buffer;
  timestamp: number;
  dataHash: string;
}

class PDFCacheService {
  private cache: Map<string, CachedPDF> = new Map();
  private readonly MAX_CACHE_AGE = 30 * 60 * 1000; // 30 minutes
  private readonly MAX_CACHE_SIZE = 100; // Maximum number of cached PDFs

  generateCacheKey(poId: number, dataHash: string): string {
    return `pdf_po_${poId}_${dataHash}`;
  }

  generateDataHash(data: any): string {
    const jsonString = JSON.stringify(data);
    return crypto.createHash('md5').update(jsonString).digest('hex');
  }

  get(poId: number, dataHash: string): Buffer | null {
    const key = this.generateCacheKey(poId, dataHash);
    const cached = this.cache.get(key);

    if (!cached) {
      return null;
    }

    const age = Date.now() - cached.timestamp;
    if (age > this.MAX_CACHE_AGE) {
      this.cache.delete(key);
      return null;
    }

    console.log(`[PDF CACHE] HIT for PO ${poId} (age: ${Math.round(age / 1000)}s)`);
    return cached.buffer;
  }

  set(poId: number, dataHash: string, buffer: Buffer): void {
    this.cleanup();

    const key = this.generateCacheKey(poId, dataHash);
    this.cache.set(key, {
      buffer,
      timestamp: Date.now(),
      dataHash
    });

    console.log(`[PDF CACHE] STORED for PO ${poId} (total cached: ${this.cache.size})`);
  }

  invalidate(poId: number): void {
    let deleted = 0;
    for (const [key] of this.cache) {
      if (key.startsWith(`pdf_po_${poId}_`)) {
        this.cache.delete(key);
        deleted++;
      }
    }
    if (deleted > 0) {
      console.log(`[PDF CACHE] INVALIDATED ${deleted} entries for PO ${poId}`);
    }
  }

  invalidateAll(): void {
    const size = this.cache.size;
    this.cache.clear();
    console.log(`[PDF CACHE] CLEARED all ${size} entries`);
  }

  private cleanup(): void {
    const now = Date.now();
    
    for (const [key, value] of this.cache) {
      const age = now - value.timestamp;
      if (age > this.MAX_CACHE_AGE) {
        this.cache.delete(key);
      }
    }

    if (this.cache.size > this.MAX_CACHE_SIZE) {
      const sortedEntries = Array.from(this.cache.entries())
        .sort((a, b) => a[1].timestamp - b[1].timestamp);
      
      const toDelete = sortedEntries.slice(0, sortedEntries.length - this.MAX_CACHE_SIZE);
      toDelete.forEach(([key]) => this.cache.delete(key));
      
      console.log(`[PDF CACHE] CLEANUP: removed ${toDelete.length} old entries`);
    }
  }

  getCacheStats(): { size: number; keys: string[] } {
    return {
      size: this.cache.size,
      keys: Array.from(this.cache.keys())
    };
  }
}

export const pdfCacheService = new PDFCacheService();
