import * as z from "zod";

export const bookingSchema = z.object({
  firstName: z.string().min(2, "First name must be at least 2 characters"),
  lastName: z.string().min(2, "Last name must be at least 2 characters"),
  email: z.string().email("Please provide a valid email address"),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[\d\s\-().]+$/, "Contact number may only contain digits, +, spaces, or hyphens")
    .refine(
      (val) => {
        const digits = val.replace(/\D/g, "");
        return digits.length >= 10 && digits.length <= 15;
      },
      "Please provide a valid contact number (10–15 digits, e.g. 09171234567 or +639171234567)"
    ),
  gcashNumber: z.string().regex(/^(09|\+639)\d{9}$/, "Provide a valid 11-digit GCash number (e.g., 09171234567)"),
  specialRequests: z.string().optional(),
  requestAirportPickup: z.boolean().optional(),
  airportTerminal: z
    .enum(["NAIA Terminal 1", "NAIA Terminal 2", "NAIA Terminal 3", "NAIA Terminal 4"])
    .optional(),
  flightNumber: z.string().trim().max(40).optional(),
  pickupTime: z.string().trim().max(10).optional(),
});

export type BookingFormValues = z.infer<typeof bookingSchema>;
