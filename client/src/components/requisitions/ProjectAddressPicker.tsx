import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { ProjectDeliveryAddress } from "@shared/schema";
import { Input } from "@/components/ui/input";
import { usePermissions } from "@/hooks/usePermissions";
import { buildProjectAddress } from "./requisitionFormSchema";
import { AddProjectAddressDialog } from "./AddProjectAddressDialog";

export interface PickedAddress {
  // undefined for the main project address and for one-off typed addresses
  locationId?: number;
  address: string;
  instructions?: string;
}

interface ProjectAddressPickerProps {
  project: any;
  address: string;
  locationId?: number | null;
  onSelect: (picked: PickedAddress) => void;
}

const optionClass = "w-full text-left px-4 py-3 text-sm cursor-pointer hover:bg-muted border-b border-border last:border-b-0";

// Searchable list of a project's delivery addresses, with "add new" for ones not saved yet.
export function ProjectAddressPicker({ project, address, locationId, onSelect }: ProjectAddressPickerProps) {
  const { can } = usePermissions();
  const canAdd = can("projects.manage_delivery");
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [newName, setNewName] = useState<string | null>(null);

  const { data: locations = [] } = useQuery<ProjectDeliveryAddress[]>({
    queryKey: [`/api/projects/${project?.id}/delivery-addresses`],
    enabled: !!project?.id,
  });

  const mainAddress = project ? buildProjectAddress(project) : "";
  const options = [
    ...(mainAddress ? [{ key: "main", name: "Main Project Address", locationId: undefined as number | undefined, address: mainAddress, instructions: "" as string | undefined }] : []),
    ...locations
      .filter(l => l.isActive !== false && !l.isCollection)
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
      .map(l => ({ key: String(l.id), name: l.name, locationId: l.id as number | undefined, address: buildProjectAddress(l), instructions: l.deliveryInstructions || undefined })),
  ];

  const selected = locationId && locationId > 0
    ? options.find(o => o.locationId === locationId)
    : options.find(o => o.key === "main" && o.address === address);

  const term = search.trim().toLowerCase();
  const matches = options.filter(o => !term || `${o.name} ${o.address}`.toLowerCase().includes(term));
  const nameTaken = options.some(o => o.name.toLowerCase() === term);

  const close = () => {
    setOpen(false);
    setSearch("");
  };

  return (
    <div className="relative">
      <Input
        value={open ? search : selected?.name ?? (address ? "Custom address" : "")}
        placeholder="Type to search addresses or add new..."
        aria-label="Delivery address"
        autoComplete="off"
        disabled={!project}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onChange={(e) => { setSearch(e.target.value); setOpen(true); }}
        onBlur={close}
        onKeyDown={(e) => {
          if (e.key === "Escape") close();
          if (e.key === "Enter") e.preventDefault();
        }}
      />
      {open && (
        // preventDefault keeps focus on the input, so blur doesn't close the list mid-click
        <div
          className="absolute left-0 right-0 top-full z-50 mt-1 max-h-72 overflow-y-auto rounded-lg border border-border bg-card shadow-xl"
          onMouseDown={(e) => e.preventDefault()}
        >
          {matches.map(option => (
            <button
              type="button"
              key={option.key}
              className={optionClass}
              onClick={() => {
                onSelect({ locationId: option.locationId, address: option.address, instructions: option.instructions });
                close();
              }}
            >
              <div className="font-medium text-foreground">{option.name}</div>
              <div className="text-xs text-muted-foreground mt-1">{option.address}</div>
            </button>
          ))}
          {matches.length === 0 && (
            <div className="px-4 py-3 text-sm text-muted-foreground text-center">No matching address on this project</div>
          )}
          {canAdd && !nameTaken && (
            <button
              type="button"
              className={`${optionClass} flex items-center font-medium text-primary`}
              onClick={() => { setNewName(search.trim()); close(); }}
            >
              <Plus className="mr-2 h-4 w-4" />
              {term ? `Add "${search.trim()}" to project` : "Add new address to project"}
            </button>
          )}
          {!canAdd && term && !nameTaken && (
            <button
              type="button"
              className={`${optionClass} flex items-center font-medium text-primary`}
              onClick={() => { onSelect({ address: search.trim() }); close(); }}
            >
              <Plus className="mr-2 h-4 w-4" />
              Use "{search.trim()}" for this requisition only
            </button>
          )}
        </div>
      )}
      {address && <p className="mt-1 text-sm text-muted-foreground">{address}</p>}

      {newName !== null && project && (
        <AddProjectAddressDialog
          projectId={project.id}
          initialName={newName}
          onClose={() => setNewName(null)}
          onAdded={(added) => {
            onSelect({ locationId: added.id, address: buildProjectAddress(added), instructions: added.deliveryInstructions || undefined });
            setNewName(null);
          }}
        />
      )}
    </div>
  );
}
