// The "Ready for PO" queue: requisitions approved by the Financial Controller, across one
// company or all of the user's companies.

export const READY_FOR_PO_PAGE_SIZE = 50;

export type ReadyForPoRow = {
  id: number;
  companyId: number;
  companyName: string;
  requisitionNumber: string;
  projectName: string | null;
  supplierName: string | null;
  requestDate: string | null;
  deliveryDate: string | null;
  totalAmount: string;
  financialControllerNote: string | null;
  /** When the Financial Controller approved it (ISO). */
  since: string | null;
};

export type ReadyForPoPage = {
  requisitions: ReadyForPoRow[];
  totalCount: number;
  page: number;
  pageSize: number;
};
