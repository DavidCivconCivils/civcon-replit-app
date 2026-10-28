import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { MapPin, Truck, Edit2, Trash2 } from 'lucide-react';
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
      className="border rounded-lg p-4 space-y-3"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h4 className="font-medium">{address.name}</h4>
          <div className="flex gap-1">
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
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => onEdit(address)}
            aria-label={`Edit ${address.name}`}
          >
            <Edit2 className="h-4 w-4" />
          </Button>
          <Button
            size="sm"
            variant="outline"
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
              {address.siteContactPhone && <div>📞 {address.siteContactPhone}</div>}
              {(address as any).siteContactEmail && <div>📧 {(address as any).siteContactEmail}</div>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
