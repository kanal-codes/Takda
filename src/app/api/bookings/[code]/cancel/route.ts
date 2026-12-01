import { handleCancel } from "@/lib/booking/manageBooking";

export async function POST(request: Request, ctx: RouteContext<"/api/bookings/[code]/cancel">) {
  const { code } = await ctx.params;
  return handleCancel(request, code);
}
