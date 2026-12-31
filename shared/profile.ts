import { z } from "zod";
import { reportDay, teams } from "./reports";

export const workOptions = ["", "Employed", "Self-employed", "Employed and self-employed", "Student", "Seeking work", "Not working", "Retired", "Other"] as const;
export const ownerOptions = ["","Yes","No"] as const;
export const households = [
  "Individual",
  "Part of a family",
  "Prefer not to say",
] as const;
export const profileInput = z
  .object({
    departments: z.array(z.enum(teams)).max(teams.length).optional(),
    fullName: z.string().trim().min(1).max(160),
    phone: z.string().trim().max(32).refine(value => !value ||
      (/^\+?[\d ()-]+$/.test(value) && /^\d{7,15}$/.test(value.replace(/\D/g, ""))),
      "Enter a valid cellphone number."),
    birthDate: z.union([
      z.literal(""),
      reportDay.refine(
        day =>
          day <=
          new Date().toLocaleDateString("sv-SE", {
            timeZone: "Africa/Johannesburg",
          }),
        "Choose a past or current birth date"
      ),
    ]),
    address: z.string().trim().max(350),
    suburb: z.string().trim().max(100).optional(),
    city: z.string().trim().max(100).optional(),
    province: z.string().trim().max(100).optional(),
    postalCode: z.string().trim().max(16).optional(),
    country: z.string().trim().max(80).optional(),
    occupation: z.string().trim().max(120).optional(),
    businessName: z.string().trim().max(140).optional(),
    employment: z.enum(workOptions).optional(),
    businessOwner: z.enum(ownerOptions).optional(),
    anniversary: z.union([z.literal(""), reportDay.refine(day =>
      day <= new Date().toLocaleDateString("sv-SE",{timeZone:"Africa/Johannesburg"}),"Choose a past or current anniversary date")]).optional(),
    household: z.enum(households),
    householdSize: z.number().int().positive().max(999).nullable(),
  })
  .transform(profile => ({
    ...profile,
    businessName: profile.businessOwner === "Yes" ? profile.businessName : profile.businessOwner === undefined ? undefined : "",
    householdSize:
      profile.household === "Part of a family" ? profile.householdSize : null,
  }));
export type Profile = z.infer<typeof profileInput>;
