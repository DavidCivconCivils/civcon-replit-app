import { z } from "zod";
import { USER_ROLES } from "@shared/schema";

// Matches the login form's minimum, so every password set here can sign in.
export const MIN_PASSWORD_LENGTH = 8;

// Password is required when creating a user and optional when editing.
export function makeUserFormSchema(isEditing: boolean) {
  return z.object({
    email: z.string().email({ message: "Please enter a valid email address" }),
    firstName: z.string().min(1, { message: "First name is required" }),
    lastName: z.string().min(1, { message: "Last name is required" }),
    role: z.enum(USER_ROLES, {
      required_error: "Please select a role",
    }),
    isActive: z.boolean(),
    emergencyLimit: z.number({ required_error: "Enter a number from 0 to 100", invalid_type_error: "Enter a number from 0 to 100" })
      .int("Enter a whole number").min(0, "Enter a number from 0 to 100").max(100, "Enter a number from 0 to 100"),
    password: z.string().optional(),
    confirmPassword: z.string().optional(),
    // Companies this user can sign in to and work in
    companyIds: z.array(z.number()).min(1, { message: "Give the user access to at least one company" }),
  }).superRefine((data, ctx) => {
    const password = data.password ?? "";
    if (!password) {
      if (!isEditing) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["password"], message: "Password is required" });
      }
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["password"],
        message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters`,
      });
    }
    if (password !== data.confirmPassword) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["confirmPassword"], message: "Passwords don't match" });
    }
  });
}

export type UserFormValues = z.infer<ReturnType<typeof makeUserFormSchema>>;
