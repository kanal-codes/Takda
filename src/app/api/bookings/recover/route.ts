import { handleRecover } from "@/lib/booking/recoverBookings";

export async function POST(request: Request) {
  return handleRecover(request);
}
