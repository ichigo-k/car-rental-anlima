import { z } from "zod";
import { PHOTO_PLACEHOLDER } from "./vehicle-photos";
import { DEFAULT_PICKUP_POINTS, pickupPointsInput } from "./reservation";
import {
  driverRateIssue,
  VEHICLE_CATEGORIES,
  vehicleImageInput,
  vehiclePricingInput,
} from "./vehicle-options";
export function trustedOrigin(req: Request) {
  return (
    req.headers.get("origin") === new URL(process.env.BETTER_AUTH_URL!).origin
  );
}
export const vehicleInput = z
  .object({
    name: z.string().min(3).max(120),
    slug: z
      .string()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      .max(120),
    category: z.enum(VEHICLE_CATEGORIES),
    seats: z.number().int().min(2).max(15),
    dailyRate: z.number().int().min(100).max(100000000),
    // No longer used for pricing: the deposit is a percentage of the rental.
    deposit: z.number().int().min(0).max(100000000).default(0),
    // Optional: photos are usually uploaded after the car is created.
    image: vehicleImageInput.default(PHOTO_PLACEHOLDER),
    description: z.string().min(10).max(2000),
    pickupPoints: pickupPointsInput.default(DEFAULT_PICKUP_POINTS),
  })
  .merge(vehiclePricingInput)
  .superRefine((v, ctx) => {
    const issue = driverRateIssue(v);
    if (issue) ctx.addIssue({ code: "custom", message: issue });
  });
