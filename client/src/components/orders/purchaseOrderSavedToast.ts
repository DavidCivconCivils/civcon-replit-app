/** What to tell someone who has just saved a PO, including what happened in QuickBooks. */
export async function purchaseOrderSavedToast(response: Response) {
  const { quickbooksUpdate } = await response.json();
  if (quickbooksUpdate?.error) {
    return {
      title: "Saved, but QuickBooks wasn't updated",
      description: quickbooksUpdate.error as string,
      variant: "destructive" as const,
    };
  }
  return {
    title: "Success",
    description: quickbooksUpdate?.updated ? "Purchase order updated here and in QuickBooks" : "Purchase order updated successfully",
  };
}
