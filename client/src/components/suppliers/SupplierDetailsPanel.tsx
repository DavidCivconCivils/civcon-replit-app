import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { X, Edit, Archive, ArchiveRestore, GitMerge, Trash2, Mail, Phone, MapPin, Package, Building2, Calendar, User, Clock, MoreVertical, Tag } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useToast } from '@/hooks/use-toast';
import { queryClient } from '@/lib/queryClient';
import { SupplierDepotManager } from './SupplierDepotManager';
import type { Supplier } from '@shared/schema';

interface SupplierDetailsPanelProps {
  supplier: Supplier & {
    createdBy?: { firstName: string; lastName: string; email: string } | null;
  };
  isOpen: boolean;
  onClose: () => void;
  onEdit?: () => void;
  onArchive?: () => void;
  onMerge?: () => void;
  onDelete?: () => void;
}

export function SupplierDetailsPanel({
  supplier,
  isOpen,
  onClose,
  onEdit,
  onArchive,
  onMerge,
  onDelete,
}: SupplierDetailsPanelProps) {
  const isArchived = supplier.status === 'inactive';
  const { toast } = useToast();

  // Format date for display
  const formatDate = (date: Date | string | null | undefined) => {
    if (!date) return '-';
    const d = new Date(date);
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  };

  // Format relative time
  const formatRelativeTime = (date: Date | string | null | undefined) => {
    if (!date) return '';
    const d = new Date(date);
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    
    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays} days ago`;
    if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`;
    if (diffDays < 365) return `${Math.floor(diffDays / 30)} months ago`;
    return `${Math.floor(diffDays / 365)} years ago`;
  };

  return (
    <>
      {/* Backdrop */}
      <div
        className={`fixed inset-0 bg-black/40 z-40 transition-opacity duration-200 ${
          isOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Panel */}
      <div
        className={`fixed top-0 right-0 h-full w-full sm:w-[480px] bg-card shadow-2xl z-50 overflow-y-auto transition-transform duration-200 ease-out ${
          isOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="supplier-details-title"
      >
        {/* Header */}
        <div className="sticky top-0 bg-card border-b border-border px-6 py-4 flex items-center justify-between z-10">
          <h2 id="supplier-details-title" className="text-lg font-semibold text-foreground">
            Supplier Details
          </h2>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="h-8 w-8 rounded-lg hover:bg-muted"
            aria-label="Close supplier details"
            data-testid="button-close-details-panel"
          >
            <X className="h-5 w-5" />
          </Button>
        </div>

        {/* Content */}
        <div className="px-6 py-6 space-y-6">
          {/* Supplier Name and ID */}
          <div>
            <h3 className="text-xl font-semibold text-foreground mb-1 line-clamp-2">{supplier.name}</h3>
            <p className="text-sm text-muted-foreground">ID {supplier.id}</p>
          </div>

          {/* Action Buttons - Priority Plus Pattern */}
          <div className="flex items-center gap-2" role="toolbar" aria-label="Supplier actions">
            {/* Primary Action - Full width on mobile, auto on desktop */}
            {onEdit && (
              <Button
                onClick={onEdit}
                className="flex-1 md:flex-initial h-11"
                data-testid="button-edit-supplier-panel"
                aria-label={`Edit supplier ${supplier.name}`}
              >
                <Edit className="h-4 w-4 mr-2" />
                Edit Supplier
              </Button>
            )}

            {/* Overflow Menu - Only show if there are secondary actions */}
            {(onArchive || onMerge || onDelete) && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-11 w-11 flex-shrink-0"
                    aria-label="More actions"
                    data-testid="button-more-actions-panel"
                  >
                    <MoreVertical className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  {onArchive && (
                    <DropdownMenuItem
                      onSelect={onArchive}
                      data-testid="menu-item-archive-supplier-panel"
                      className="cursor-pointer"
                    >
                      {isArchived ? <ArchiveRestore className="h-4 w-4 mr-2" /> : <Archive className="h-4 w-4 mr-2" />}
                      {isArchived ? "Restore Supplier" : "Archive Supplier"}
                    </DropdownMenuItem>
                  )}
                  {onMerge && (
                    <DropdownMenuItem
                      onSelect={onMerge}
                      data-testid="menu-item-merge-supplier-panel"
                      className="cursor-pointer"
                    >
                      <GitMerge className="h-4 w-4 mr-2" />
                      Merge with Another
                    </DropdownMenuItem>
                  )}
                  {onDelete && (
                    <DropdownMenuItem
                      onSelect={onDelete}
                      data-testid="menu-item-delete-supplier-panel"
                      className="cursor-pointer text-destructive focus:text-destructive"
                    >
                      <Trash2 className="h-4 w-4 mr-2" />
                      Delete Supplier
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>

          {/* Capabilities / Categories */}
          {supplier.categories && supplier.categories.length > 0 && (
            <>
              <div className="space-y-3">
                <h4 className="text-sm font-semibold text-foreground uppercase tracking-wide flex items-center gap-2">
                  <Tag className="h-4 w-4" />
                  Capabilities
                </h4>
                <div className="flex flex-wrap gap-2">
                  {supplier.categories.map((category) => (
                    <Badge 
                      key={category} 
                      variant="secondary" 
                      className="px-3 py-1.5 text-sm bg-muted text-foreground rounded-full"
                      data-testid={`badge-category-${category.replace(/\s+/g, '-').toLowerCase()}`}
                    >
                      {category}
                    </Badge>
                  ))}
                </div>
              </div>
              <Separator />
            </>
          )}

          {/* Contact & Head Office */}
          <div className="space-y-4">
            <h4 className="text-sm font-semibold text-foreground uppercase tracking-wide">
              Contact & Head Office
            </h4>

            {/* Email */}
            <div className="flex items-start gap-3">
              <div className="mt-0.5">
                <Mail className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-xs text-muted-foreground mb-1">Email</div>
                <a
                  href={`mailto:${supplier.email}`}
                  className="text-sm text-blue-600 hover:underline break-all"
                  data-testid="link-supplier-email-panel"
                >
                  {supplier.email}
                </a>
              </div>
            </div>

            {/* Phone */}
            {supplier.phone && (
              <div className="flex items-start gap-3">
                <div className="mt-0.5">
                  <Phone className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
                </div>
                <div className="flex-1">
                  <div className="text-xs text-muted-foreground mb-1">Phone</div>
                  <a
                    href={`tel:${supplier.phone}`}
                    className="text-sm text-foreground hover:text-blue-600"
                  >
                    {supplier.phone}
                  </a>
                </div>
              </div>
            )}

            {/* Address */}
            {supplier.address && (
              <div className="flex items-start gap-3">
                <div className="mt-0.5">
                  <MapPin className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
                </div>
                <div className="flex-1">
                  <div className="text-xs text-muted-foreground mb-1">Address</div>
                  <p className="text-sm text-foreground whitespace-pre-line">{supplier.address}</p>
                </div>
              </div>
            )}

            {/* Contact Person */}
            {supplier.contactPerson && (
              <div className="flex items-start gap-3">
                <div className="mt-0.5">
                  <User className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
                </div>
                <div className="flex-1">
                  <div className="text-xs text-muted-foreground mb-1">Contact Person</div>
                  <p className="text-sm text-foreground">{supplier.contactPerson}</p>
                </div>
              </div>
            )}

            {/* Account Number */}
            {supplier.accountNumber && (
              <div className="flex items-start gap-3">
                <div className="mt-0.5">
                  <Building2 className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
                </div>
                <div className="flex-1">
                  <div className="text-xs text-muted-foreground mb-1">Account Number</div>
                  <p className="text-sm text-foreground font-mono">{supplier.accountNumber}</p>
                </div>
              </div>
            )}

            {/* Status */}
            <div className="flex items-start gap-3">
              <div className="mt-0.5">
                <Package className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
              </div>
              <div className="flex-1">
                <div className="text-xs text-muted-foreground mb-1">Status</div>
                {(() => {
                  const status = supplier.status || 'active';
                  const statusConfig = {
                    active: { variant: 'default' as const, label: 'Active' },
                    inactive: { variant: 'secondary' as const, label: 'Archived' },
                    pending: { variant: 'outline' as const, label: 'Added recently' },
                  };
                  const config = statusConfig[status as keyof typeof statusConfig] || statusConfig.active;
                  
                  return (
                    <Badge variant={config.variant} className="text-xs px-2 py-1">
                      {config.label}
                    </Badge>
                  );
                })()}
              </div>
            </div>
          </div>

          <Separator />

          {/* Supplier Depots */}
          <SupplierDepotManager supplierId={supplier.id} supplierName={supplier.name} />

          <Separator />

          {/* Audit Trail */}
          <div className="space-y-4">
            <h4 className="text-sm font-semibold text-foreground uppercase tracking-wide">
              Audit Trail
            </h4>

            {/* Date Added */}
            <div className="flex items-start gap-3">
              <div className="mt-0.5">
                <Calendar className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
              </div>
              <div className="flex-1">
                <div className="text-xs text-muted-foreground mb-1">Date Added</div>
                <p className="text-sm text-foreground">
                  {formatDate(supplier.createdAt)}
                  <span className="text-xs text-muted-foreground ml-2">
                    ({formatRelativeTime(supplier.createdAt)})
                  </span>
                </p>
              </div>
            </div>

            {/* Added By */}
            {supplier.createdBy && (
              <div className="flex items-start gap-3">
                <div className="mt-0.5">
                  <User className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
                </div>
                <div className="flex-1">
                  <div className="text-xs text-muted-foreground mb-1">Added By</div>
                  <p className="text-sm text-foreground">
                    {supplier.createdBy.firstName} {supplier.createdBy.lastName}
                  </p>
                  <p className="text-xs text-muted-foreground">{supplier.createdBy.email}</p>
                </div>
              </div>
            )}

            {/* Last Updated */}
            {supplier.updatedAt && (
              <div className="flex items-start gap-3">
                <div className="mt-0.5">
                  <Clock className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
                </div>
                <div className="flex-1">
                  <div className="text-xs text-muted-foreground mb-1">Last Updated</div>
                  <p className="text-sm text-foreground">
                    {formatDate(supplier.updatedAt)}
                    <span className="text-xs text-muted-foreground ml-2">
                      ({formatRelativeTime(supplier.updatedAt)})
                    </span>
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
