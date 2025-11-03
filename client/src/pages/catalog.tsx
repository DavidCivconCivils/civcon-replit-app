import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ResponsiveTable, ResponsiveTableHeader, ResponsiveTableBody, ResponsiveTableRow, ResponsiveTableCell, ResponsiveTableHeaderCell, MobileCardList, MobileCardItem } from "@/components/ui/responsive-table";
import { Search, Package } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { useDebounce } from "@/hooks/useDebounce";
import { useAutoRefresh } from "@/hooks/useAutoRefresh";
import { SupplierItem, Supplier } from "@shared/schema";

type CatalogItem = SupplierItem & { supplier: Supplier };

export default function Catalog() {
  const [, setLocation] = useLocation();
  const [searchTerm, setSearchTerm] = useState("");
  const debouncedSearchTerm = useDebounce(searchTerm, 300);

  // Fetch all catalog items with supplier info
  const { data: catalogItems = [], isLoading } = useQuery<CatalogItem[]>({
    queryKey: ['/api/catalog/items'],
    staleTime: 2 * 60 * 1000, // 2 minutes - balanced for live updates
    gcTime: 30 * 60 * 1000, // 30 minutes in memory
  });

  // Auto-refresh catalog every 2 minutes when tab is visible
  useAutoRefresh({ 
    queryKey: ['/api/catalog/items'], 
    interval: 2 * 60 * 1000, // 2 minutes - keeps data fresh without server stress
    staleTime: 2 * 60 * 1000 // Match query staleTime for consistent refresh behavior
  });

  // Filter items based on search term
  const filteredItems = catalogItems.filter(item => {
    if (!debouncedSearchTerm) return true;
    
    const searchLower = debouncedSearchTerm.toLowerCase();
    return (
      item.itemName.toLowerCase().includes(searchLower) ||
      (item.description && item.description.toLowerCase().includes(searchLower)) ||
      (item.keywords && item.keywords.toLowerCase().includes(searchLower)) ||
      item.supplier.name.toLowerCase().includes(searchLower) ||
      item.unit.toLowerCase().includes(searchLower)
    );
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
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
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-textLight" />
        <Input 
          placeholder="Search by product, supplier, keywords..." 
          className="pl-10"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
      </div>

      {/* Catalog Table */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between">
            <span>
              {filteredItems.length} {filteredItems.length === 1 ? "Product" : "Products"}
              {searchTerm && ` (filtered from ${catalogItems.length})`}
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex justify-center p-8">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-r-transparent"></div>
            </div>
          ) : filteredItems.length > 0 ? (
            <>
              {/* Desktop Table */}
              <div className="hidden sm:block border rounded-md overflow-hidden">
                <ResponsiveTable>
                  <ResponsiveTableHeader>
                    <ResponsiveTableRow>
                      <ResponsiveTableHeaderCell essential>Product Name</ResponsiveTableHeaderCell>
                      <ResponsiveTableHeaderCell essential>Supplier</ResponsiveTableHeaderCell>
                      <ResponsiveTableHeaderCell hideOnMobile>Description</ResponsiveTableHeaderCell>
                      <ResponsiveTableHeaderCell hideOnTablet>Keywords</ResponsiveTableHeaderCell>
                      <ResponsiveTableHeaderCell hideOnMobile>Unit</ResponsiveTableHeaderCell>
                      <ResponsiveTableHeaderCell essential>Price</ResponsiveTableHeaderCell>
                      <ResponsiveTableHeaderCell hideOnMobile>VAT Type</ResponsiveTableHeaderCell>
                    </ResponsiveTableRow>
                  </ResponsiveTableHeader>
                  <ResponsiveTableBody>
                    {filteredItems.map((item) => (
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
                        <ResponsiveTableCell hideOnTablet className="max-w-xs truncate text-neutral-textLight">{item.keywords || "—"}</ResponsiveTableCell>
                        <ResponsiveTableCell hideOnMobile>{item.unit}</ResponsiveTableCell>
                        <ResponsiveTableCell essential className="font-medium">{formatCurrency(parseFloat(item.unitPrice.toString()))}</ResponsiveTableCell>
                        <ResponsiveTableCell hideOnMobile>{item.vatType}</ResponsiveTableCell>
                      </ResponsiveTableRow>
                    ))}
                  </ResponsiveTableBody>
                </ResponsiveTable>
              </div>

              {/* Mobile Cards */}
              <div className="sm:hidden">
                <MobileCardList>
                  {filteredItems.map((item) => (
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
                            <p className="text-xs text-neutral-textLight mt-1">
                              {item.vatType}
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
                        
                        {item.keywords && (
                          <p className="text-xs text-neutral-textLight">
                            <span className="font-medium">Keywords:</span> {item.keywords}
                          </p>
                        )}
                      </div>
                    </MobileCardItem>
                  ))}
                </MobileCardList>
              </div>
            </>
          ) : (
            <div className="text-center p-8">
              <Package className="h-12 w-12 mx-auto text-neutral-textLight mb-4" />
              <p className="text-neutral-textLight">
                {searchTerm ? "No products found matching your search." : "No products in catalog yet."}
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
