// Both versions of the app offer the same functions. The build keeps only one of them.
export const { getHealth, startVisit, stopVisit, finishVisit, feedbackVoice, forgetVisit, sendLine } =
  import.meta.env.MODE === "online" ? await import("./online.ts") : await import("./api.ts");
