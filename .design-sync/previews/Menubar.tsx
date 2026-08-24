import {
  Menubar,
  MenubarCheckboxItem,
  MenubarContent,
  MenubarItem,
  MenubarLabel,
  MenubarMenu,
  MenubarRadioGroup,
  MenubarRadioItem,
  MenubarSeparator,
  MenubarShortcut,
  MenubarSub,
  MenubarSubContent,
  MenubarSubTrigger,
  MenubarTrigger,
} from "civcon-ui";

export function ProcurementBar() {
  return (
    <Menubar defaultValue="orders">
      <MenubarMenu value="orders">
        <MenubarTrigger>Orders</MenubarTrigger>
        <MenubarContent align="start">
          <MenubarItem>
            New requisition
            <MenubarShortcut>Ctrl N</MenubarShortcut>
          </MenubarItem>
          <MenubarItem>Raise purchase order</MenubarItem>
          <MenubarSeparator />
          <MenubarSub>
            <MenubarSubTrigger>Export</MenubarSubTrigger>
            <MenubarSubContent>
              <MenubarItem>Open orders (CSV)</MenubarItem>
              <MenubarItem>Committed spend (CSV)</MenubarItem>
            </MenubarSubContent>
          </MenubarSub>
          <MenubarSeparator />
          <MenubarItem>Sync to QuickBooks</MenubarItem>
        </MenubarContent>
      </MenubarMenu>
      <MenubarMenu value="projects">
        <MenubarTrigger>Projects</MenubarTrigger>
        <MenubarContent align="start">
          <MenubarItem>A47 Blofield Bypass</MenubarItem>
          <MenubarItem>Norwich Northern Distributor</MenubarItem>
        </MenubarContent>
      </MenubarMenu>
      <MenubarMenu value="suppliers">
        <MenubarTrigger>Suppliers</MenubarTrigger>
        <MenubarContent align="start">
          <MenubarItem>All suppliers</MenubarItem>
          <MenubarItem>Add supplier</MenubarItem>
        </MenubarContent>
      </MenubarMenu>
      <MenubarMenu value="reports">
        <MenubarTrigger>Reports</MenubarTrigger>
        <MenubarContent align="start">
          <MenubarItem>Spend by project</MenubarItem>
          <MenubarItem>Delivery performance</MenubarItem>
        </MenubarContent>
      </MenubarMenu>
    </Menubar>
  );
}

export function ReportsView() {
  return (
    <Menubar defaultValue="view">
      <MenubarMenu value="reports">
        <MenubarTrigger>Reports</MenubarTrigger>
        <MenubarContent align="start">
          <MenubarItem>Spend by project</MenubarItem>
        </MenubarContent>
      </MenubarMenu>
      <MenubarMenu value="view">
        <MenubarTrigger>View</MenubarTrigger>
        <MenubarContent align="start">
          <MenubarLabel>Columns</MenubarLabel>
          <MenubarCheckboxItem checked>Committed spend</MenubarCheckboxItem>
          <MenubarCheckboxItem checked>Invoiced to date</MenubarCheckboxItem>
          <MenubarCheckboxItem>Depot</MenubarCheckboxItem>
          <MenubarSeparator />
          <MenubarLabel>Period</MenubarLabel>
          <MenubarRadioGroup value="quarter">
            <MenubarRadioItem value="month">This month</MenubarRadioItem>
            <MenubarRadioItem value="quarter">This quarter</MenubarRadioItem>
            <MenubarRadioItem value="year">Financial year</MenubarRadioItem>
          </MenubarRadioGroup>
        </MenubarContent>
      </MenubarMenu>
    </Menubar>
  );
}
