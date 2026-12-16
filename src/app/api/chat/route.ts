import { chatResponse } from "@/backend/chatbot/handler";

export function POST(request: Request) {
  return chatResponse(request);
}
