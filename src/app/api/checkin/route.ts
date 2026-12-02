import { handleCheckIn } from "@/lib/booking/checkIn";

export async function POST(request: Request) {
  return handleCheckIn(request);
}
