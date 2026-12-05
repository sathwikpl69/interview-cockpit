// Candidate details. Students and experienced people share one record; unused fields stay empty.
export type CandidateFields = {
  name: string;
  kind: "student" | "experienced";
  // student
  usn?: string;
  college?: string;
  branch?: string;
  semester?: string;
  cgpa?: string; // tie-breaker only, never scored
  // experienced
  company?: string;
  currentRole?: string;
  yearsExperience?: string;
  noticePeriod?: string;
  // both
  github?: string;
  linkedin?: string;
  resumeUrl?: string;
};

export const STUDENT_FIELDS: [keyof CandidateFields, string][] = [
  ["usn", "USN"], ["college", "College"], ["branch", "Branch"], ["semester", "Semester"], ["cgpa", "CGPA (tie-breaker only)"],
  ["github", "GitHub / project link"], ["resumeUrl", "Resume link"],
];

export const EXPERIENCED_FIELDS: [keyof CandidateFields, string][] = [
  ["company", "Current company"], ["currentRole", "Current role"], ["yearsExperience", "Years of experience"],
  ["noticePeriod", "Notice period"], ["github", "GitHub"], ["linkedin", "LinkedIn"], ["resumeUrl", "Resume link"],
];
