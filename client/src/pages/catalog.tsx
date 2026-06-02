import { useState, useRef, useEffect, useCallback } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ResponsiveTable, ResponsiveTableHeader, ResponsiveTableBody, ResponsiveTableRow, ResponsiveTableCell, ResponsiveTableHeaderCell, MobileCardList, MobileCardItem } from "@/components/ui/responsive-table";
import { Search, Package, Loader2 } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { useDebounce } from "@/hooks/useDebounce";
import { SupplierItem, Supplier } from "@shared/schema";

type CatalogItem = SupplierItem & { supplier: Supplier };

interface CatalogResponse {
  data: CatalogItem[];
  meta: {
    total: number;
    hasMore: boolean;
    nextOffset: number | null;
  };
}

function SkeletonRow() {
  return (
    <ResponsiveTableRow className="animate-pulse">
      <ResponsiveTableCell essential>
        <div className="h-4 bg-gray-200 rounded w-32"></div>
      </ResponsiveTableCell>
      <ResponsiveTableCell essential>
        <div className="h-6 bg-gray-200 rounded w-24"></div>
      </ResponsiveTableCell>
      <ResponsiveTableCell hideOnMobile>
        <div className="h-4 bg-gray-200 rounded w-48"></div>
      </ResponsiveTableCell>
      <ResponsiveTableCell hideOnMobile>
        <div className="h-4 bg-gray-200 rounded w-12"></div>
      </ResponsiveTableCell>
      <ResponsiveTableCell essential>
        <div className="h-4 bg-gray-200 rounded w-16"></div>
      </ResponsiveTableCell>
    </ResponsiveTableRow>
  );
}

function SkeletonCard() {
  return (
    <div className="p-4 border rounded-lg animate-pulse">
      <div className="space-y-3">
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <div className="h-5 bg-gray-200 rounded w-40"></div>
            <div className="h-4 bg-gray-200 rounded w-16 mt-2"></div>
          </div>
          <div className="h-5 bg-gray-200 rounded w-20"></div>
        </div>
        <div className="h-6 bg-gray-200 rounded w-24"></div>
        <div className="h-4 bg-gray-200 rounded w-full"></div>
      </div>
    </div>
  );
}

export default function Catalog() {
  const [, setLocation] = useLocation();
  const [searchTerm, setSearchTerm] = useState("");
  const debouncedSearchTerm = useDebounce(searchTerm, 300);
  const observerRef = useRef<IntersectionObserver | null>(null);
  const loadMoreRef = useRef<HTMLDivElement>(null);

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
      const response = await fetch(`/api/catalog/items?${params.toString()}`, {
        credentials: 'include'
      });
      if (!response.ok) throw new Error('Failed to fetch catalog items');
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

  const allItems = data?.pages.flatMap(page => page.data) || [];
  const totalItems = data?.pages[0]?.meta.total || 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-primary/10">
            <Package className="h-5 w-5 text-primary" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-neutral-text">
              Product Catalog
            </h1>
            <p className="text-neutral-textLight">
              Browse all products from all suppliers
            </p>
          </div>
        </div>
      </div>

      {/* Search */}
      <div className="relative w-full sm:max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-textLight" />
        <Input 
          placeholder="Search by product, supplier..." 
          className="pl-10"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          data-testid="input-catalog-search"
        />
      </div>

      {/* Catalog Table */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between">
            <span>
              {isLoading ? (
                <span className="text-neutral-textLight">Loading...</span>
              ) : (
                <>
                  {allItems.length} of {totalItems} {totalItems === 1 ? "Product" : "Products"}
                  {debouncedSearchTerm && " (filtered)"}
                </>
              )}
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <>
              {/* Desktop Skeleton */}
              <div className="hidden sm:block border rounded-md overflow-hidden">
                <ResponsiveTable>
                  <ResponsiveTableHeader>
                    <ResponsiveTableRow>
                      <ResponsiveTableHeaderCell essential>Product Name</ResponsiveTableHeaderCell>
                      <ResponsiveTableHeaderCell essential>Supplier</ResponsiveTableHeaderCell>
                      <ResponsiveTableHeaderCell hideOnMobile>Description</ResponsiveTableHeaderCell>
                      <ResponsiveTableHeaderCell hideOnMobile>Unit</ResponsiveTableHeaderCell>
                      <ResponsiveTableHeaderCell essential>Price</ResponsiveTableHeaderCell>
                    </ResponsiveTableRow>
                  </ResponsiveTableHeader>
                  <ResponsiveTableBody>
                    {[...Array(5)].map((_, i) => (
                      <SkeletonRow key={i} />
                    ))}
                  </ResponsiveTableBody>
                </ResponsiveTable>
              </div>
              {/* Mobile Skeleton */}
              <div className="sm:hidden space-y-3">
                {[...Array(3)].map((_, i) => (
                  <SkeletonCard key={i} />
                ))}
              </div>
            </>
          ) : isError ? (
            <div className="text-center p-8">
              <Package className="h-12 w-12 mx-auto text-red-400 mb-4" />
              <p className="text-red-500">Failed to load catalog items. Please try again.</p>
            </div>
          ) : allItems.length > 0 ? (
            <>
              {/* Desktop Table */}
              <div className="hidden sm:block border rounded-md overflow-hidden">
                <ResponsiveTable>
                  <ResponsiveTableHeader>
                    <ResponsiveTableRow>
                      <ResponsiveTableHeaderCell essential>Product Name</ResponsiveTableHeaderCell>
                      <ResponsiveTableHeaderCell essential>Supplier</ResponsiveTableHeaderCell>
                      <ResponsiveTableHeaderCell hideOnMobile>Description</ResponsiveTableHeaderCell>
                      <ResponsiveTableHeaderCell hideOnMobile>Unit</ResponsiveTableHeaderCell>
                      <ResponsiveTableHeaderCell essential>Price</ResponsiveTableHeaderCell>
                    </ResponsiveTableRow>
                  </ResponsiveTableHeader>
                  <ResponsiveTableBody>
                    {allItems.map((item) => (
                      <ResponsiveTableRow 
                        key={item.id}
                        className="cursor-pointer hover:bg-neutral-hover"
                        onClick={() => setLocation(`/supplier-items?supplier=${item.supplierId}`)}
                        data-testid={`row-catalog-item-${item.id}`}
                      >
                        <ResponsiveTableCell essential className="font-medium">{item.itemName}</ResponsiveTableCell>
                        <ResponsiveTableCell essential>
                          <span className="inline-flex items-center px-2 py-1 rounded-md bg-primary/10 text-primary text-sm font-medium">
                            {item.supplier.name}
                          </span>
                        </ResponsiveTableCell>
                        <ResponsiveTableCell hideOnMobile className="max-w-xs truncate">{item.description || "—"}</ResponsiveTableCell>
                        <ResponsiveTableCell hideOnMobile>{item.unit}</ResponsiveTableCell>
                        <ResponsiveTableCell essential className="font-medium">{formatCurrency(parseFloat(item.unitPrice.toString()))}</ResponsiveTableCell>
                      </ResponsiveTableRow>
                    ))}
                    {isFetchingNextPage && (
                      <>
                        {[...Array(3)].map((_, i) => (
                          <SkeletonRow key={`skeleton-${i}`} />
                        ))}
                      </>
                    )}
                  </ResponsiveTableBody>
                </ResponsiveTable>
              </div>

              {/* Mobile Cards */}
              <div className="sm:hidden">
                <MobileCardList>
                  {allItems.map((item) => (
                    <MobileCardItem
                      key={item.id}
                      onClick={() => setLocation(`/supplier-items?supplier=${item.supplierId}`)}
                      data-testid={`card-catalog-item-${item.id}`}
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <h3 className="font-semibold text-neutral-text" data-testid={`text-product-name-${item.id}`}>
                              {item.itemName}
                            </h3>
                            <p className="text-sm text-neutral-textLight mt-1">
                              {item.unit}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="font-semibold text-neutral-text" data-testid={`text-price-${item.id}`}>
                              {formatCurrency(parseFloat(item.unitPrice.toString()))}
                            </p>
                          </div>
                        </div>
                        
                        <div className="flex items-center">
                          <span className="inline-flex items-center px-2 py-1 rounded-md bg-primary/10 text-primary text-xs font-medium">
                            {item.supplier.name}
                          </span>
                        </div>

                        {item.description && (
                          <p className="text-sm text-neutral-textLight line-clamp-2">
                            {item.description}
                          </p>
                        )}
                      </div>
                    </MobileCardItem>
                  ))}
                  {isFetchingNextPage && (
                    <>
                      {[...Array(2)].map((_, i) => (
                        <SkeletonCard key={`skeleton-mobile-${i}`} />
                      ))}
                    </>
                  )}
                </MobileCardList>
              </div>

              {/* Infinite scroll trigger */}
              <div ref={loadMoreRef} className="h-4" />
              
              {/* Loading more indicator */}
              {isFetchingNextPage && (
                <div className="flex justify-center py-4">
                  <Loader2 className="h-6 w-6 animate-spin text-primary" />
                </div>
              )}
              
              {/* End of list indicator */}
              {!hasNextPage && allItems.length > 0 && (
                <div className="text-center py-4 text-sm text-neutral-textLight">
                  Showing all {totalItems} products
                </div>
              )}
            </>
          ) : (
            <div className="text-center p-8">
              <Package className="h-12 w-12 mx-auto text-neutral-textLight mb-4" />
              <p className="text-neutral-textLight">
                {debouncedSearchTerm ? "No products found matching your search." : "No products in catalog yet."}
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
