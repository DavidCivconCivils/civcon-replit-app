import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
  navigationMenuTriggerStyle,
} from "civcon-ui";

export function ProcurementNav() {
  return (
    <div className="h-80">
      <NavigationMenu defaultValue="procurement">
        <NavigationMenuList>
          <NavigationMenuItem value="procurement">
            <NavigationMenuTrigger>Procurement</NavigationMenuTrigger>
            <NavigationMenuContent>
              <ul className="grid w-96 gap-3 p-4 md:grid-cols-2">
                <li>
                  <NavigationMenuLink className="block select-none space-y-1 rounded-md p-3 leading-none no-underline outline-none transition-colors hover:bg-accent hover:text-accent-foreground">
                    <div className="text-sm font-medium leading-none">
                      Requisitions
                    </div>
                    <p className="line-clamp-2 text-sm leading-snug text-muted-foreground">
                      Raise and track site requisitions awaiting approval.
                    </p>
                  </NavigationMenuLink>
                </li>
                <li>
                  <NavigationMenuLink className="block select-none space-y-1 rounded-md p-3 leading-none no-underline outline-none transition-colors hover:bg-accent hover:text-accent-foreground">
                    <div className="text-sm font-medium leading-none">
                      Purchase orders
                    </div>
                    <p className="line-clamp-2 text-sm leading-snug text-muted-foreground">
                      Issue orders to suppliers and monitor committed spend.
                    </p>
                  </NavigationMenuLink>
                </li>
                <li>
                  <NavigationMenuLink className="block select-none space-y-1 rounded-md p-3 leading-none no-underline outline-none transition-colors hover:bg-accent hover:text-accent-foreground">
                    <div className="text-sm font-medium leading-none">
                      Suppliers
                    </div>
                    <p className="line-clamp-2 text-sm leading-snug text-muted-foreground">
                      Approved supplier list, depots and payment terms.
                    </p>
                  </NavigationMenuLink>
                </li>
                <li>
                  <NavigationMenuLink className="block select-none space-y-1 rounded-md p-3 leading-none no-underline outline-none transition-colors hover:bg-accent hover:text-accent-foreground">
                    <div className="text-sm font-medium leading-none">
                      Deliveries
                    </div>
                    <p className="line-clamp-2 text-sm leading-snug text-muted-foreground">
                      Booked-in deliveries by depot and site manager.
                    </p>
                  </NavigationMenuLink>
                </li>
              </ul>
            </NavigationMenuContent>
          </NavigationMenuItem>
          <NavigationMenuItem value="projects">
            <NavigationMenuTrigger>Projects</NavigationMenuTrigger>
            <NavigationMenuContent>
              <ul className="w-64 p-4">
                <li className="text-sm">Ravenswood Viaduct</li>
              </ul>
            </NavigationMenuContent>
          </NavigationMenuItem>
          <NavigationMenuItem>
            <NavigationMenuLink className={navigationMenuTriggerStyle()}>
              Training matrix
            </NavigationMenuLink>
          </NavigationMenuItem>
        </NavigationMenuList>
      </NavigationMenu>
    </div>
  );
}

export function ProjectsNav() {
  return (
    <div className="h-72">
      <NavigationMenu defaultValue="projects">
        <NavigationMenuList>
          <NavigationMenuItem value="projects">
            <NavigationMenuTrigger>Active projects</NavigationMenuTrigger>
            <NavigationMenuContent>
              <ul className="w-72 p-2">
                <li>
                  <NavigationMenuLink className="flex select-none items-center justify-between rounded-md p-3 text-sm no-underline outline-none transition-colors hover:bg-accent hover:text-accent-foreground">
                    <span>Ravenswood Viaduct</span>
                    <span className="text-xs text-muted-foreground">
                      £412,880
                    </span>
                  </NavigationMenuLink>
                </li>
                <li>
                  <NavigationMenuLink className="flex select-none items-center justify-between rounded-md p-3 text-sm no-underline outline-none transition-colors hover:bg-accent hover:text-accent-foreground">
                    <span>A604 Culvert Renewal</span>
                    <span className="text-xs text-muted-foreground">
                      £188,240
                    </span>
                  </NavigationMenuLink>
                </li>
                <li>
                  <NavigationMenuLink className="flex select-none items-center justify-between rounded-md p-3 text-sm no-underline outline-none transition-colors hover:bg-accent hover:text-accent-foreground">
                    <span>Salford Quays Retaining Wall</span>
                    <span className="text-xs text-muted-foreground">
                      £94,610
                    </span>
                  </NavigationMenuLink>
                </li>
              </ul>
            </NavigationMenuContent>
          </NavigationMenuItem>
          <NavigationMenuItem>
            <NavigationMenuLink className={navigationMenuTriggerStyle()}>
              Reports
            </NavigationMenuLink>
          </NavigationMenuItem>
        </NavigationMenuList>
      </NavigationMenu>
    </div>
  );
}

export function LinksOnly() {
  return (
    <NavigationMenu>
      <NavigationMenuList>
        <NavigationMenuItem>
          <NavigationMenuLink className={navigationMenuTriggerStyle()}>
            Dashboard
          </NavigationMenuLink>
        </NavigationMenuItem>
        <NavigationMenuItem>
          <NavigationMenuLink className={navigationMenuTriggerStyle()}>
            Requisitions
          </NavigationMenuLink>
        </NavigationMenuItem>
        <NavigationMenuItem>
          <NavigationMenuLink className={navigationMenuTriggerStyle()}>
            Purchase orders
          </NavigationMenuLink>
        </NavigationMenuItem>
        <NavigationMenuItem>
          <NavigationMenuLink className={navigationMenuTriggerStyle()}>
            Suppliers
          </NavigationMenuLink>
        </NavigationMenuItem>
      </NavigationMenuList>
    </NavigationMenu>
  );
}
