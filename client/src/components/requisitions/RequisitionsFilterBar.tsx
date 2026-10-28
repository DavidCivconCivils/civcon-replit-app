import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Search, XCircle, Filter } from "lucide-react";
import { STATUS_TABS, StatusCounts, StatusTab, WORKS_TYPE_LABELS, renderCountBadge } from "./requisitionsListConfig";

interface RequisitionsFilterBarProps {
  visibleTabs: StatusTab[];
  statusCounts: StatusCounts;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  searchTerm: string;
  setSearchTerm: (term: string) => void;
  worksTypeFilter: string;
  setWorksTypeFilter: (value: string) => void;
}

export function RequisitionsFilterBar({
  visibleTabs,
  statusCounts,
  activeTab,
  setActiveTab,
  searchTerm,
  setSearchTerm,
  worksTypeFilter,
  setWorksTypeFilter,
}: RequisitionsFilterBarProps) {
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  return (
    <>
      {/* Desktop Filters */}
      <div className="hidden md:block bg-card rounded-xl shadow-sm border border-border p-5">
        <div className="flex flex-wrap justify-between items-center gap-x-6 gap-y-3">
          <TabsList className="bg-muted/80 p-1 rounded-lg gap-1 h-auto flex-wrap">
            {visibleTabs.map((tab) => (
              <TabsTrigger
                key={tab.value}
                value={tab.value}
                data-testid={`tab-${tab.value.replace(/_/g, '-')}`}
                className="data-[state=active]:bg-card data-[state=active]:shadow-sm px-4 py-2 rounded-md font-medium"
              >
                {tab.label}
                {renderCountBadge(tab, statusCounts, `ml-2 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full text-xs font-semibold px-1.5 ${tab.activeBadge}`)}
              </TabsTrigger>
            ))}
          </TabsList>

          <div className="flex items-center gap-3">
            <div className="relative w-72">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search REQ number, project, supplier or requester..."
                aria-label="Search requisitions"
                className="pl-10 bg-muted border-border focus:bg-card focus:border-blue-300 rounded-lg"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                data-testid="input-search-requisitions"
              />
            </div>
            <select
              aria-label="Filter by works type"
              value={worksTypeFilter}
              onChange={(e) => setWorksTypeFilter(e.target.value)}
              className="h-10 rounded-lg border border-border bg-muted px-3 text-sm text-foreground focus:bg-card focus:border-blue-300 focus:outline-none"
            >
              <option value="all">All Works Types</option>
              <option value="normal_works">Normal Works</option>
              <option value="ce">CE</option>
            </select>
          </div>
        </div>
      </div>

      {/* Mobile Filters - Button with Sheet */}
      <div className="md:hidden bg-card rounded-xl shadow-sm border border-border p-4">
        <div className="flex items-center justify-between gap-3">
          <Sheet open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen}>
            <SheetTrigger asChild>
              <Button
                variant="outline"
                className="flex items-center gap-2 border-border bg-muted hover:bg-muted"
                data-testid="button-mobile-filters"
              >
                <Filter className="h-4 w-4 text-muted-foreground" />
                <span className="font-medium">Filters</span>
                {(activeTab !== 'all' || worksTypeFilter !== 'all') && (
                  <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-blue-600 text-xs font-semibold text-white px-1.5">
                    {(activeTab !== 'all' ? 1 : 0) + (worksTypeFilter !== 'all' ? 1 : 0)}
                  </span>
                )}
              </Button>
            </SheetTrigger>
            <SheetContent side="bottom" className="h-[80vh] overflow-y-auto">
              <SheetHeader>
                <SheetTitle>Filter Requisitions</SheetTitle>
              </SheetHeader>
              <div className="mt-6 space-y-6">
                <div>
                  <Label className="text-sm font-semibold text-foreground mb-3 block">Status</Label>
                  <div className="space-y-2">
                    {visibleTabs.map((tab) => {
                      const active = activeTab === tab.value;
                      return (
                        <Button
                          key={tab.value}
                          variant={active ? 'default' : 'outline'}
                          className={`w-full justify-between h-12 ${active ? 'bg-blue-600 hover:bg-blue-700' : 'border-border hover:bg-muted'}`}
                          onClick={() => { setActiveTab(tab.value); setMobileFiltersOpen(false); }}
                          data-testid={`button-filter-${tab.value.replace(/_/g, '-')}`}
                        >
                          <span className="font-medium">{tab.label}</span>
                          {renderCountBadge(tab, statusCounts, `inline-flex h-6 min-w-[24px] items-center justify-center rounded-full text-xs font-semibold px-2 ${active ? 'bg-white/20 text-white' : tab.activeBadge}`)}
                        </Button>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <Label htmlFor="mobile-works-type" className="text-sm font-semibold text-foreground mb-3 block">Works Type</Label>
                  <select
                    id="mobile-works-type"
                    value={worksTypeFilter}
                    onChange={(e) => setWorksTypeFilter(e.target.value)}
                    className="h-12 w-full rounded-lg border border-border bg-muted px-3 text-sm text-foreground focus:bg-card focus:border-blue-300 focus:outline-none"
                  >
                    <option value="all">All Works Types</option>
                    <option value="normal_works">Normal Works</option>
                    <option value="ce">CE</option>
                  </select>
                </div>
              </div>
            </SheetContent>
          </Sheet>

          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search REQ#..."
              aria-label="Search requisitions"
              className="pl-10 bg-muted border-border focus:bg-card focus:border-blue-300 rounded-lg"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              data-testid="input-search-mobile"
            />
          </div>
        </div>
      </div>
    </>
  );
}

function FilterChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted px-2.5 py-1 text-xs font-medium text-foreground">
      {label}
      <button
        type="button"
        onClick={onRemove}
        className="rounded-full p-0.5 hover:bg-foreground/10"
        aria-label={`Remove ${label} filter`}
      >
        <XCircle className="h-3 w-3" />
      </button>
    </span>
  );
}

interface ActiveFilterChipsProps {
  activeTab: string;
  searchTerm: string;
  projectFilter: string | null;
  projectFilterName?: string;
  worksTypeFilter: string;
  onClearTab: () => void;
  onClearSearch: () => void;
  onClearProject: () => void;
  onClearWorksType: () => void;
  onClearAll: () => void;
}

export function ActiveFilterChips({
  activeTab,
  searchTerm,
  projectFilter,
  projectFilterName,
  worksTypeFilter,
  onClearTab,
  onClearSearch,
  onClearProject,
  onClearWorksType,
  onClearAll,
}: ActiveFilterChipsProps) {
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2" data-testid="active-filter-chips">
      <span className="text-xs font-medium text-muted-foreground">Filters:</span>
      {activeTab !== "all" && (
        <FilterChip
          label={STATUS_TABS.find((t) => t.value === activeTab)?.label ?? activeTab}
          onRemove={onClearTab}
        />
      )}
      {searchTerm && (
        <FilterChip label={`Search: "${searchTerm}"`} onRemove={onClearSearch} />
      )}
      {projectFilter && (
        <FilterChip
          label={`Project: ${projectFilterName ?? projectFilter}`}
          onRemove={onClearProject}
        />
      )}
      {worksTypeFilter !== "all" && (
        <FilterChip
          label={`Works: ${WORKS_TYPE_LABELS[worksTypeFilter] ?? worksTypeFilter}`}
          onRemove={onClearWorksType}
        />
      )}
      <Button
        variant="ghost"
        size="sm"
        onClick={onClearAll}
        className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
        data-testid="button-clear-all-filters"
      >
        Clear all
      </Button>
    </div>
  );
}
