import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { MapPin, Truck, Edit2, Trash2, Phone, Mail } from 'lucide-react';
import type { ProjectDeliveryAddress } from '@shared/schema';

interface DeliveryAddressCardProps {
  address: ProjectDeliveryAddress;
  onEdit: (address: ProjectDeliveryAddress) => void;
  onDelete: (id: number) => void;
  isDeleting: boolean;
}

export function DeliveryAddressCard({ address, onEdit, onDelete, isDeleting }: DeliveryAddressCardProps) {
  return (
    <div
      className="min-w-0 space-y-3 rounded-xl border p-3 [overflow-wrap:anywhere] sm:p-4"
    >
      <div className="flex flex-wrap items-start gap-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
          <h4 className="min-w-0 font-medium">{address.name}</h4>
          <div className="flex flex-wrap gap-1">
            {address.isCollection && (
              <Badge variant="secondary">
                <Truck className="h-3 w-3 mr-1" />
                Collection
              </Badge>
            )}
            {address.isDefault && (
              <Badge variant="default">Default</Badge>
            )}
          </div>
        </div>
        <div className="ml-auto flex shrink-0 gap-1.5">
          <Button
            size="icon"
            variant="outline"
            className="h-8 w-8"
            onClick={() => onEdit(address)}
            aria-label={`Edit ${address.name}`}
          >
            <Edit2 className="h-4 w-4" />
          </Button>
          <Button
            size="icon"
            variant="outline"
            className="h-8 w-8"
            onClick={() => onDelete(address.id)}
            disabled={isDeleting}
            aria-label={`Delete ${address.name}`}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="space-y-2">
        {(address as any).description && (
          <div className="text-sm text-muted-foreground">
            <div className="font-medium">Description:</div>
            <div>{(address as any).description}</div>
          </div>
        )}

        {!address.isCollection && (
          <>
            {address.address && (
              <div className="text-sm text-muted-foreground">
                <div className="font-medium">Address:</div>
                <div>{address.address}</div>
              </div>
            )}
                    
            {address.what3words && (
              <div className="flex items-center gap-2 text-sm">
                <MapPin className="h-4 w-4" />
                <span className="font-mono">{address.what3words}</span>
              </div>
            )}

            {(address as any).deliveryInstructions && (
              <div className="text-sm text-muted-foreground">
                <div className="font-medium">Delivery Instructions:</div>
                <div>{(address as any).deliveryInstructions}</div>
              </div>
            )}
          </>
        )}

        {(address.siteContactName || address.siteContactPhone || (address as any).siteContactEmail) && (
          <div className="text-sm">
            <div className="font-medium">Site Contact:</div>
            <div className="text-muted-foreground space-y-1">
              {address.siteContactName && <div>{address.siteContactName}</div>}
              {address.siteContactPhone && (
                <div className="flex items-center gap-1.5"><Phone className="h-3.5 w-3.5 shrink-0" />{address.siteContactPhone}</div>
              )}
              {(address as any).siteContactEmail && (
                <div className="flex items-center gap-1.5"><Mail className="h-3.5 w-3.5 shrink-0" />{(address as any).siteContactEmail}</div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
