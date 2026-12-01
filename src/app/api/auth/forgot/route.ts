import { handleForgot } from "@/lib/auth/forgotPassword";

export async function POST(request: Request) {
  return handleForgot(request);
}
