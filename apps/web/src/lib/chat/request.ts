import { connectChatSocket } from "./socket";

export interface ChatResponse {
  status: string;
  roomId?: string;
  message?: string;
}

const TIMEOUT_MS = 10_000;

// One question to the chat server over its own short-lived connection (the
// Messages page opens its own). Always answers: a refused login, a server
// that is down or a lost reply come back as an error, so the button that
// started it can't stay on "Opening..." forever.
export function chatRequest(event: string, payload: object): Promise<ChatResponse> {
  return new Promise((resolve) => {
    const socket = connectChatSocket();
    const finish = (response: ChatResponse) => {
      clearTimeout(timer);
      socket.disconnect();
      resolve(response);
    };
    const timer = setTimeout(
      () => finish({ status: "error", message: "The chat server did not answer." }),
      TIMEOUT_MS,
    );
    socket.on("connect_error", (error) =>
      finish({
        status: "error",
        message:
          error.message === "Unauthorized"
            ? "Your session has expired. Please log in again."
            : "The chat server is unavailable.",
      }),
    );
    socket.emit(event, payload, finish);
  });
}
