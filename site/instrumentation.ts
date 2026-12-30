// Next.js calls this for an error that nothing caught, once it is in the host's log.
import type { Instrumentation } from "next";

export const onRequestError: Instrumentation.onRequestError = async (error, { method }, { routePath }) => {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { sendError } = await import("./lib/console-errors");
    await sendError(error, { route: routePath, method });
  }
};
