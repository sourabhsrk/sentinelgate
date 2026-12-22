import "server-only";
import { WindowLimiter } from "./limiter";

/** One budget for both testers (Overview and Live tester), so together they can't drain the AI quota. */
export const testerBudget = new WindowLimiter(Number(process.env.TESTER_MAX_PER_MINUTE || 20), 60_000);
