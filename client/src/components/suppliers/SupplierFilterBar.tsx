import { Input } from "@/components/ui/input";
import { Search, X } from "lucide-react";
import { SUPPLIER_FILTERS } from "./supplierListUtils";

interface SupplierFilterBarProps {
  searchTerm: string;
  onSearchChange: (value: string) => void;
  activeFilters: string[];
  onFilterToggle: (filter: string) => void;
  onClearFilters: () => void;
}

export function SupplierFilterBar({
  searchTerm,
  onSearchChange,
  activeFilters,
  onFilterToggle,
  onClearFilters,
}: SupplierFilterBarProps) {
  return (
    <div className="md:space-y-4">
      {/* Search Bar - Sticky on mobile (44px height), normal on desktop */}
      <div className="sticky md:relative top-14 md:top-0 z-10 bg-muted md:bg-transparent px-4 md:px-0 py-2 md:py-0 md:shadow-none shadow-sm">
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
          <Input
            placeholder="Search by name, ID, or email..."
            className="h-11 md:h-12 pl-12 bg-card"
            value={searchTerm}
            onChange={(e) => onSearchChange(e.target.value)}
            data-testid="input-search-suppliers"
          />
        </div>
      </div>

      {/* Filter Chips - Horizontal snap-scroll on mobile (32px height), wrapped on desktop */}
      <div className="px-4 md:px-0 pb-2 md:pb-0">
        {/* Desktop: Wrapped layout */}
        <div className="hidden md:flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted-foreground font-medium">Filters:</span>
          {SUPPLIER_FILTERS.map(filter => (
            <button
              key={filter}
              onClick={() => onFilterToggle(filter)}
              className={`px-3 py-1.5 text-sm rounded-full transition-all min-h-[40px] ${
                activeFilters.includes(filter)
                  ? 'bg-blue-600 text-white'
                  : 'bg-card border border-border text-foreground hover:border-blue-600 hover:text-blue-600'
              }`}
              data-testid={`button-filter-${filter.toLowerCase().replace(' ', '-')}`}
            >
              {filter}
              {activeFilters.includes(filter) && (
                <X className="inline-block ml-1 h-3 w-3" />
              )}
            </button>
          ))}
          {activeFilters.length > 0 && (
            <button
              onClick={onClearFilters}
              className="text-sm text-blue-600 hover:text-blue-800 font-medium ml-2"
              data-testid="button-clear-filters"
            >
              Clear all
            </button>
          )}
        </div>

        {/* Mobile: Horizontal snap-scroll (no wrapping, 32px chip height) */}
        <div className="md:hidden">
          <div className="flex items-center gap-2 overflow-x-auto snap-x snap-mandatory scrollbar-hide pb-1" style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
            <span className="text-sm text-muted-foreground font-medium flex-shrink-0 snap-start">Filters:</span>
            {SUPPLIER_FILTERS.map(filter => (
              <button
                key={filter}
                onClick={() => onFilterToggle(filter)}
                className={`px-3 py-1.5 text-sm rounded-full transition-all h-8 flex-shrink-0 snap-start ${
                  activeFilters.includes(filter)
                    ? 'bg-blue-600 text-white'
                    : 'bg-card border border-border text-foreground active:border-blue-600 active:text-blue-600'
                }`}
                data-testid={`button-filter-${filter.toLowerCase().replace(' ', '-')}-mobile`}
              >
                {filter}
                {activeFilters.includes(filter) && (
                  <X className="inline-block ml-1 h-3 w-3" />
                )}
              </button>
            ))}
            {activeFilters.length > 0 && (
              <button
                onClick={onClearFilters}
                className="text-sm text-blue-600 font-medium flex-shrink-0 snap-start px-2"
                data-testid="button-clear-filters-mobile"
              >
                Clear all
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
