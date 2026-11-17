import { COMMON_VARIANTS } from "@shared/certificationConstants";
import type { AddCertificationFormData } from "./addCertificationShared";

export function AddCertificationDetailsFields({ formData, errors, handleChange }: {
  formData: AddCertificationFormData;
  errors: Record<string, string>;
  handleChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => void;
}) {
  return (
    <>
      {formData.scheme && formData.category && (
        <div>
          <label className="block text-sm font-semibold text-foreground dark:text-muted-foreground mb-2">
            Variant/Restriction <span className="text-muted-foreground text-xs">(Optional)</span>
          </label>
          <input
            type="text"
            name="variant"
            value={formData.variant}
            onChange={handleChange}
            placeholder="e.g., All Sizes, Up to 5 Tonnes, Wheeled Only"
            className="w-full px-4 py-3 border-2 border-border dark:border-border rounded-xl focus:outline-none focus:border-blue-500 bg-white dark:bg-muted text-foreground dark:text-white"
            data-testid="input-variant"
          />
          <p className="text-xs text-muted-foreground dark:text-muted-foreground mt-1">
            Common: {COMMON_VARIANTS.slice(0, 3).join(", ")}
          </p>
        </div>
      )}

      {/* Certificate Number */}
      <div>
        <label className="block text-sm font-semibold text-foreground dark:text-muted-foreground mb-2">
          Certificate Number
        </label>
        <input
          type="text"
          name="certificateNumber"
          value={formData.certificateNumber}
          onChange={handleChange}
          placeholder="Enter certificate number"
          className="w-full px-4 py-3 border-2 border-border dark:border-border rounded-xl focus:outline-none focus:border-blue-500 bg-white dark:bg-muted text-foreground dark:text-white"
          data-testid="input-certificate-number"
        />
      </div>

      {/* Validity Period */}
      <div>
        <label className="block text-sm font-semibold text-foreground dark:text-muted-foreground mb-2">
          Validity Period (Months)
        </label>
        <input
          type="number"
          name="validityPeriodMonths"
          value={formData.validityPeriodMonths}
          onChange={handleChange}
          placeholder="e.g., 12, 36, 60"
          className="w-full px-4 py-3 border-2 border-border dark:border-border rounded-xl focus:outline-none focus:border-blue-500 bg-white dark:bg-muted text-foreground dark:text-white"
          data-testid="input-validity-months"
        />
        <p className="text-xs text-muted-foreground dark:text-muted-foreground mt-1">
          Will auto-calculate expiry date from issue date
        </p>
      </div>

      {/* Issue Date */}
      <div>
        <label className="block text-sm font-semibold text-foreground dark:text-muted-foreground mb-2">
          Issue Date <span className="text-red-500">*</span>
        </label>
        <input
          type="date"
          name="issueDate"
          value={formData.issueDate}
          onChange={handleChange}
          className={`w-full px-4 py-3 border-2 rounded-xl focus:outline-none bg-white dark:bg-muted text-foreground dark:text-white ${
            errors.issueDate 
              ? 'border-red-300 focus:border-red-500' 
              : 'border-border dark:border-border focus:border-blue-500'
          }`}
          data-testid="input-issue-date"
        />
        {errors.issueDate && (
          <p className="text-red-600 dark:text-red-400 text-sm mt-1">{errors.issueDate}</p>
        )}
      </div>

      {/* Expiry Date */}
      <div>
        <label className="block text-sm font-semibold text-foreground dark:text-muted-foreground mb-2">
          Expiry Date <span className="text-red-500">*</span>
        </label>
        <input
          type="date"
          name="expiryDate"
          value={formData.expiryDate}
          onChange={handleChange}
          className={`w-full px-4 py-3 border-2 rounded-xl focus:outline-none bg-white dark:bg-muted text-foreground dark:text-white ${
            errors.expiryDate 
              ? 'border-red-300 focus:border-red-500' 
              : 'border-border dark:border-border focus:border-blue-500'
          }`}
          data-testid="input-expiry-date"
        />
        {errors.expiryDate && (
          <p className="text-red-600 dark:text-red-400 text-sm mt-1">{errors.expiryDate}</p>
        )}
      </div>

      {/* Status */}
      <div>
        <label className="block text-sm font-semibold text-foreground dark:text-muted-foreground mb-2">
          Status
        </label>
        <select
          name="status"
          value={formData.status}
          onChange={handleChange}
          className="w-full px-4 py-3 border-2 border-border dark:border-border rounded-xl focus:outline-none focus:border-blue-500 bg-white dark:bg-muted text-foreground dark:text-white"
          data-testid="select-status"
        >
          <option value="valid">Active (valid / expiring / expired follows the expiry date)</option>
          <option value="pending">Pending</option>
          <option value="revoked">Revoked</option>
          <option value="suspended">Suspended</option>
        </select>
      </div>

      {/* Document URL */}
      <div>
        <label className="block text-sm font-semibold text-foreground dark:text-muted-foreground mb-2">
          Document URL
        </label>
        <input
          type="url"
          name="documentUrl"
          value={formData.documentUrl}
          onChange={handleChange}
          placeholder="https://..."
          className="w-full px-4 py-3 border-2 border-border dark:border-border rounded-xl focus:outline-none focus:border-blue-500 bg-white dark:bg-muted text-foreground dark:text-white"
          data-testid="input-document-url"
        />
      </div>

      {/* Notes */}
      <div>
        <label className="block text-sm font-semibold text-foreground dark:text-muted-foreground mb-2">
          Notes
        </label>
        <textarea
          name="notes"
          value={formData.notes}
          onChange={handleChange}
          rows={3}
          placeholder="Add any additional notes..."
          className="w-full px-4 py-3 border-2 border-border dark:border-border rounded-xl focus:outline-none focus:border-blue-500 bg-white dark:bg-muted text-foreground dark:text-white"
          data-testid="input-notes"
        />
      </div>
    </>
  );
}
