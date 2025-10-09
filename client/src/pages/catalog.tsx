import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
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
            <div className="border rounded-md overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product Name</TableHead>
                    <TableHead>Supplier</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead>Keywords</TableHead>
                    <TableHead>Unit</TableHead>
                    <TableHead>Price</TableHead>
                    <TableHead>VAT Type</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredItems.map((item) => (
                    <TableRow 
                      key={item.id}
                      className="cursor-pointer hover:bg-neutral-hover"
                      onClick={() => setLocation(`/supplier-items?supplier=${item.supplierId}`)}
                    >
                      <TableCell className="font-medium">{item.itemName}</TableCell>
                      <TableCell>
                        <span className="inline-flex items-center px-2 py-1 rounded-md bg-primary/10 text-primary text-sm font-medium">
                          {item.supplier.name}
                        </span>
                      </TableCell>
                      <TableCell className="max-w-xs truncate">{item.description || "—"}</TableCell>
                      <TableCell className="max-w-xs truncate text-neutral-textLight">{item.keywords || "—"}</TableCell>
                      <TableCell>{item.unit}</TableCell>
                      <TableCell>{formatCurrency(parseFloat(item.unitPrice.toString()))}</TableCell>
                      <TableCell>{item.vatType}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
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
