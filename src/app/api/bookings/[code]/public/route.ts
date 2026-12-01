import { handlePublicStatus } from "@/lib/booking/manageBooking";

export async function GET(request: Request, ctx: RouteContext<"/api/bookings/[code]/public">) {
  const { code } = await ctx.params;
  return handlePublicStatus(request, code);
}
