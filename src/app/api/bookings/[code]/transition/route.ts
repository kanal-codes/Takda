import { handleTransition } from "@/lib/booking/transitionBooking";

export async function POST(request: Request, ctx: RouteContext<"/api/bookings/[code]/transition">) {
  const { code } = await ctx.params;
  return handleTransition(request, code);
}
