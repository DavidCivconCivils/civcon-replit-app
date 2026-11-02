// Data access for the whole app. Each area lives in server/repositories/; the
// classes form one chain so a method can use any method defined before it.
import type { IStorage } from "./repositories/types";
import { SettingsStorage } from "./repositories/settings";

export type { IStorage, QuickBooksTokenInput } from "./repositories/types";
export { NotInCompanyError, InUseError, EmergencyLimitError } from "./repositories/common";

export class DatabaseStorage extends SettingsStorage implements IStorage {}

export const storage = new DatabaseStorage();
