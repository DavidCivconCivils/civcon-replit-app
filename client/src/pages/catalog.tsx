import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { CatalogDetail } from "@/components/catalog/CatalogDetail";
import { CatalogGroupRow } from "@/components/catalog/CatalogGroupRow";
import { CatalogItem, groupCatalogItems } from "@/components/catalog/catalogGroups";
import { Search, Package, Loader2 } from "lucide-react";
import { useDebounce } from "@/hooks/useDebounce";
import { apiRequest } from "@/lib/queryClient";

interface CatalogResponse {
  data: CatalogItem[];
  meta: {
    total: number;
    hasMore: boolean;
    nextOffset: number | null;
  };
}

function SkeletonGroup() {
  return (
    <div className="animate-pulse space-y-2 px-3 py-3">
      <div className="h-4 w-48 rounded bg-muted" />
      <div className="flex gap-2">
        <div className="h-11 w-28 rounded-lg bg-muted" />
        <div className="h-11 w-28 rounded-lg bg-muted" />
      </div>
    </div>
  );
}

export default function Catalog() {
  const [searchTerm, setSearchTerm] = useState("");
  const debouncedSearchTerm = useDebounce(searchTerm, 300);
  const observerRef = useRef<IntersectionObserver | null>(null);
  const loadMoreRef = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<{ groupKey: string; itemId: number } | null>(null);

  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
    isError,
  } = useInfiniteQuery<CatalogResponse>({
    queryKey: ['/api/catalog/items', debouncedSearchTerm],
    queryFn: async ({ pageParam = 0 }) => {
      const params = new URLSearchParams({
        limit: '25',
        offset: String(pageParam),
      });
      if (debouncedSearchTerm) {
        params.set('search', debouncedSearchTerm);
      }
      const response = await apiRequest('GET', `/api/catalog/items?${params.toString()}`);
      return response.json();
    },
    getNextPageParam: (lastPage) => lastPage.meta.nextOffset,
    initialPageParam: 0,
    staleTime: 2 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
  });

  const handleIntersection = useCallback(
    (entries: IntersectionObserverEntry[]) => {
      const [entry] = entries;
      if (entry.isIntersecting && hasNextPage && !isFetchingNextPage) {
        fetchNextPage();
      }
    },
    [fetchNextPage, hasNextPage, isFetchingNextPage]
  );

  useEffect(() => {
    if (observerRef.current) {
      observerRef.current.disconnect();
    }

    observerRef.current = new IntersectionObserver(handleIntersection, {
      root: null,
      rootMargin: '200px',
      threshold: 0,
    });

    if (loadMoreRef.current) {
      observerRef.current.observe(loadMoreRef.current);
    }

    return () => {
      if (observerRef.current) {
        observerRef.current.disconnect();
      }
    };
  }, [handleIntersection]);

  // De-duplicate by id (offset paging can repeat a row across pages), then group by product.
  const allItems = useMemo<CatalogItem[]>(
    () => Array.from(new Map((data?.pages.flatMap((page) => page.data) || []).map((item) => [item.id, item])).values()),
    [data],
  );
  const groups = useMemo(() => groupCatalogItems(allItems), [allItems]);
  const totalItems = data?.pages[0]?.meta.total || 0;

  // Fall back to the first product's cheapest offer when nothing (or something no longer listed) is selected.
  const activeGroup = groups.find((g) => g.key === selected?.groupKey) ?? groups[0];
  const activeItem = activeGroup?.offers.find((o) => o.id === selected?.itemId) ?? activeGroup?.offers[0];

  return (
    <div className="space-y-4">
      {/* Banner with title and search */}
      <div className="relative overflow-hidden rounded-2xl bg-slate-900 p-4 text-white sm:p-5">
        <div className="pointer-events-none absolute -bottom-20 -left-10 h-52 w-52 rounded-full bg-blue-600/50 blur-3xl" />
        <div className="pointer-events-none absolute -right-5 -top-10 h-40 w-40 rounded-full bg-violet-500/35 blur-3xl" />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/15">
              <Package className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight sm:text-2xl">Product Catalog</h1>
              <p className="text-sm text-slate-300">Browse all products from all suppliers</p>
            </div>
          </div>
          <div className="relative w-full sm:max-w-md">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-300" />
            <Input
              placeholder="Search by product, supplier..."
              aria-label="Search catalog"
              className="border-white/20 bg-white/10 pl-10 text-white placeholder:text-slate-300"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              data-testid="input-catalog-search"
            />
          </div>
        </div>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section className="glass-panel min-w-0 p-2 sm:p-3">
          <div className="px-2 py-2 text-sm text-muted-foreground">
            {isLoading ? (
              "Loading..."
            ) : (
              <>
                <b className="text-foreground">
                  {allItems.length} of {totalItems} {totalItems === 1 ? "Product" : "Products"}
                </b>
                {debouncedSearchTerm && " (filtered)"} · grouped by product
              </>
            )}
          </div>

          {isLoading ? (
            <div className="divide-y divide-border">
              {[...Array(5)].map((_, i) => <SkeletonGroup key={i} />)}
            </div>
          ) : isError ? (
            <div className="p-8 text-center">
              <Package className="mx-auto mb-4 h-12 w-12 text-red-400" />
              <p className="text-red-500">Failed to load catalog items. Please try again.</p>
            </div>
          ) : groups.length > 0 ? (
            <>
              <div className="divide-y divide-border">
                {groups.map((group) => {
                  const isSelected = group.key === activeGroup?.key;
                  return (
                    <div key={group.key}>
                      <CatalogGroupRow
                        group={group}
                        selected={isSelected}
                        selectedItemId={activeItem?.id ?? null}
                        onSelect={(groupKey, itemId) => setSelected({ groupKey, itemId })}
                      />
                      {/* Below lg there is no side panel, so the details open under the product. */}
                      {isSelected && activeItem && (
                        <div className="mx-3 mb-3 rounded-xl border border-border bg-background/60 p-3 lg:hidden">
                          <CatalogDetail item={activeItem} />
                        </div>
                      )}
                    </div>
                  );
                })}
                {isFetchingNextPage && [...Array(2)].map((_, i) => <SkeletonGroup key={`skeleton-${i}`} />)}
              </div>

              {/* Infinite scroll trigger */}
              <div ref={loadMoreRef} className="h-4" />

              {isFetchingNextPage && (
                <div className="flex justify-center py-4">
                  <Loader2 className="h-6 w-6 animate-spin text-primary" />
                </div>
              )}

              {!hasNextPage && (
                <div className="py-4 text-center text-sm text-muted-foreground">
                  Showing all {totalItems} products
                </div>
              )}
            </>
          ) : (
            <div className="p-8 text-center">
              <Package className="mx-auto mb-4 h-12 w-12 text-muted-foreground" />
              <p className="text-muted-foreground">
                {debouncedSearchTerm ? "No products found matching your search." : "No products in catalog yet."}
              </p>
            </div>
          )}
        </section>

        {/* Side panel (large screens) */}
        <aside className="glass-panel sticky top-24 hidden min-w-0 p-4 lg:block">
          {activeItem ? (
            <CatalogDetail item={activeItem} />
          ) : (
            <p className="text-sm text-muted-foreground">Select a product to see its details.</p>
          )}
        </aside>
      </div>
    </div>
  );
}
