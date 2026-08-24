import { Avatar, AvatarFallback, AvatarImage } from "civcon-ui";

export function Fallback() {
  return (
    <Avatar>
      <AvatarImage src="" alt="Sarah Whitfield" />
      <AvatarFallback>SW</AvatarFallback>
    </Avatar>
  );
}

export function Sizes() {
  return (
    <div className="flex items-center gap-4">
      <Avatar className="h-8 w-8">
        <AvatarFallback className="text-xs">SW</AvatarFallback>
      </Avatar>
      <Avatar>
        <AvatarFallback>DK</AvatarFallback>
      </Avatar>
      <Avatar className="h-12 w-12">
        <AvatarFallback>MO</AvatarFallback>
      </Avatar>
      <Avatar className="h-16 w-16">
        <AvatarFallback className="text-xl">RP</AvatarFallback>
      </Avatar>
    </div>
  );
}

export function BrandedFallback() {
  return (
    <div className="flex items-center gap-4">
      <Avatar className="h-10 w-10">
        <AvatarFallback className="bg-primary text-primary-foreground">
          SW
        </AvatarFallback>
      </Avatar>
      <Avatar className="h-10 w-10">
        <AvatarFallback className="bg-secondary text-secondary-foreground">
          DK
        </AvatarFallback>
      </Avatar>
      <Avatar className="h-10 w-10">
        <AvatarFallback className="bg-muted text-muted-foreground">
          MO
        </AvatarFallback>
      </Avatar>
    </div>
  );
}

export function ApproverList() {
  return (
    <div className="max-w-sm space-y-4">
      <div className="flex items-center gap-3">
        <Avatar className="h-10 w-10">
          <AvatarFallback className="bg-primary text-primary-foreground">
            SW
          </AvatarFallback>
        </Avatar>
        <div className="text-sm">
          <p className="font-medium">Sarah Whitfield</p>
          <p className="text-muted-foreground">Financial Controller</p>
        </div>
      </div>
      <div className="flex items-center gap-3">
        <Avatar className="h-10 w-10">
          <AvatarFallback>DK</AvatarFallback>
        </Avatar>
        <div className="text-sm">
          <p className="font-medium">Daniel Okafor</p>
          <p className="text-muted-foreground">Site Manager, Ravenswood</p>
        </div>
      </div>
      <div className="flex items-center gap-3">
        <Avatar className="h-10 w-10">
          <AvatarFallback>MO</AvatarFallback>
        </Avatar>
        <div className="text-sm">
          <p className="font-medium">Megan Ellis</p>
          <p className="text-muted-foreground">Procurement Lead</p>
        </div>
      </div>
    </div>
  );
}

export function StackedTeam() {
  return (
    <div className="flex items-center">
      <Avatar className="h-10 w-10 border-2 border-background">
        <AvatarFallback className="bg-primary text-primary-foreground text-xs">
          SW
        </AvatarFallback>
      </Avatar>
      <Avatar className="-ml-2 h-10 w-10 border-2 border-background ring-2 ring-background">
        <AvatarFallback className="text-xs">DK</AvatarFallback>
      </Avatar>
      <Avatar className="-ml-2 h-10 w-10 border-2 border-background ring-2 ring-background">
        <AvatarFallback className="text-xs">MO</AvatarFallback>
      </Avatar>
      <Avatar className="-ml-2 h-10 w-10 border-2 border-background ring-2 ring-background">
        <AvatarFallback className="bg-muted text-muted-foreground text-xs">
          +4
        </AvatarFallback>
      </Avatar>
    </div>
  );
}
