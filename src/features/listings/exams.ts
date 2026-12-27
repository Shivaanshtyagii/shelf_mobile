import catalog from "./exams.json";

/** Exam, then subject, then its topics. The same catalogue as the website. */
export const exams: Record<string, Record<string, string[]>> = catalog;
