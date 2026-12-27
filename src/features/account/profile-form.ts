export type Profile = {
  fullName: string | null; contactEmail: string | null; mobileNumber: string | null; about: string | null;
  collegeName: string | null; collegeCode: string | null; course: string | null; specialisation: string | null;
  semester: number | null; studyYear: number | null; graduationYear: number | null; profileVersion: number;
};
export type ProfileForm = Record<Exclude<keyof Profile, "profileVersion">, string>;

export function profileForm(profile: Profile): ProfileForm {
  const { profileVersion: _version, ...fields } = profile;
  return Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, value === null || value === undefined ? "" : String(value)])) as ProfileForm;
}

const ranges = { semester: [1, 99], studyYear: [1, 99], graduationYear: [1900, 2200] } as const;
const numberNames = { semester: "semester", studyYear: "year of study", graduationYear: "graduation year" };

/** The first thing to fix, by the server's rules. */
export function profileProblem(form: ProfileForm) {
  if (form.contactEmail.trim() && !/^\S+@\S+\.\S+$/.test(form.contactEmail.trim())) return "Check the contact email.";
  if (form.mobileNumber.trim() && !/^\+[1-9]\d{6,14}$/.test(form.mobileNumber.replace(/[\s-]/g, ""))) return "Write the mobile number with +, the country code and digits.";
  for (const key of Object.keys(ranges) as (keyof typeof ranges)[]) {
    const text = form[key].trim();
    if (text && !(/^\d+$/.test(text) && Number(text) >= ranges[key][0] && Number(text) <= ranges[key][1])) return `Check the ${numberNames[key]}.`;
  }
}

/** The body for PUT /account/profile. The version stops this from overwriting a change made elsewhere. */
export function profileRequest(form: ProfileForm, profileVersion: number): Profile {
  const text = (value: string) => value.trim() || null;
  const number = (value: string) => value.trim() ? Number(value) : null;
  return {
    fullName: text(form.fullName), contactEmail: text(form.contactEmail), mobileNumber: text(form.mobileNumber.replace(/[\s-]/g, "")), about: text(form.about),
    collegeName: text(form.collegeName), collegeCode: text(form.collegeCode), course: text(form.course), specialisation: text(form.specialisation),
    semester: number(form.semester), studyYear: number(form.studyYear), graduationYear: number(form.graduationYear), profileVersion,
  };
}
