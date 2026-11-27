import { handleCreateBooking } from "@/lib/booking/createBooking";

export async function POST(request: Request) {
  return handleCreateBooking(request);
}
