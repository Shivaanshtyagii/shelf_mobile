import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { api } from "@/lib/api";
import { ApiError, message } from "@/lib/errors";
import { scanFile } from "@/lib/moderation";
import { pickPhotos } from "@/lib/pick-files";
import { useSignedIn } from "@/lib/session";
import { uploadFile } from "@/lib/uploads";
import { useDebounced } from "@/lib/use-debounced";
import { Button } from "@/ui/controls";
import { showToast } from "@/ui/feedback";
import { Choices, Field } from "@/ui/field";
import { Failure, Loading, Page } from "@/ui/page";
import { Text } from "@/ui/text";
import { space } from "@/ui/theme";
import { useCollege, useOfferings, useRefreshCollege } from "./college-data";
import { MembersOnly } from "./members-only";
import { profileForm, profileProblem, profileRequest, type Profile } from "./profile-form";
import { useMember, type Member } from "./session";

export function EditProfile() {
  return <MembersOnly title="Your profile" reason="Sign in to edit how other students see you."><Editor /></MembersOnly>;
}

function Editor() {
  const member = useMember();
  const profile = useQuery({
    // A background refresh must not replace what is being typed.
    queryKey: ["profile"], enabled: useSignedIn(), staleTime: 0, gcTime: 0, refetchOnWindowFocus: false, refetchOnReconnect: false,
    queryFn: ({ signal }) => api<Profile>("/account/profile", { signal }),
  });
  return (
    <Page title="Edit profile">
      <Loading query={member} title="Your account didn’t load" />
      {member.data && <PublicName member={member.data} />}
      <Loading query={profile} title="Your profile didn’t load" />
      {profile.data && <Details key={profile.data.profileVersion} profile={profile.data} reload={() => void profile.refetch()} />}
    </Page>
  );
}

function PublicName({ member }: { member: Member }) {
  const client = useQueryClient();
  const [name, setName] = useState(member.displayName);
  const save = useMutation({
    mutationFn: () => api<Member>("/auth/me", { method: "PUT", body: { displayName: name.trim() } }),
    onSuccess: updated => {
      client.setQueryData(["member"], updated);
      for (const queryKey of [["members"], ["note"], ["comments"]]) void client.invalidateQueries({ queryKey });
      showToast("Name saved.");
    },
  });
  const photo = useMutation({
    mutationFn: async () => {
      const [file] = await pickPhotos(1);
      if (!file) return false;
      const signal = await scanFile(file);
      const assetId = await uploadFile(file, { signal });
      await api("/account/profile/photo", { method: "PUT", body: { assetId, clientFlagHint: signal.clientFlagHint } });
      return true;
    },
    onSuccess: sent => { if (sent) showToast("Photo sent. It appears once it’s been checked."); },
    onError: error => showToast(message(error)),
  });
  return (
    <View style={styles.group}>
      <Field label="Public name" value={name} onChangeText={setName} maxLength={80} autoCapitalize="words" hint="Shown on your notes, comments and messages" />
      <Failure error={save.error} />
      <Button title="Save name" quiet busy={save.isPending} disabled={!name.trim() || name.trim() === member.displayName} onPress={() => save.mutate()} />
      {member.verified
        ? <Button title="Change photo" quiet busy={photo.isPending} onPress={() => photo.mutate()} />
        : <Text variant="meta">Verify your email to add a photo.</Text>}
    </View>
  );
}

function Details({ profile, reload }: { profile: Profile; reload: () => void }) {
  const client = useQueryClient();
  const refreshCollege = useRefreshCollege();
  const [form, setForm] = useState(() => profileForm(profile));
  const [tried, setTried] = useState(false);
  const locked = useCollege().data?.status === "VERIFIED";
  const offerings = useOfferings(form.collegeCode).data ?? [];
  const problem = profileProblem(form);
  const set = (changes: Partial<typeof form>) => setForm(current => ({ ...current, ...changes }));
  const save = useMutation({
    mutationFn: () => api<Profile>("/account/profile", { method: "PUT", body: profileRequest(form, profile.profileVersion) }),
    onSuccess: updated => {
      client.setQueryData(["profile"], updated);
      refreshCollege();
      showToast("Profile saved.");
    },
  });
  const degrees = [...new Set(offerings.map(row => row.degree))];
  const branches = [...new Set(offerings.filter(row => !form.course || row.degree === form.course).map(row => row.branch))];

  return (
    <View style={styles.group}>
      <Text variant="heading" accessibilityRole="header">About you</Text>
      <Text variant="meta">Your contact email, bio and studies appear on your public profile when you fill them in.</Text>
      <Field label="Full name" value={form.fullName} onChangeText={fullName => set({ fullName })} maxLength={160} autoCapitalize="words" autoComplete="name" />
      <Field label="Contact email" value={form.contactEmail} onChangeText={contactEmail => set({ contactEmail })} maxLength={254} keyboardType="email-address" autoComplete="email" />
      <Field label="Mobile number" placeholder="+919876543210" value={form.mobileNumber} onChangeText={mobileNumber => set({ mobileNumber })} maxLength={20} keyboardType="phone-pad" autoComplete="tel" />
      <Field prose multiline label="About" value={form.about} onChangeText={about => set({ about })} maxLength={2000} />
      <Text variant="heading" accessibilityRole="header">Your studies</Text>
      {locked
        ? <Text>{form.collegeName}. Reset your verification to change college.</Text>
        : <CollegePicker name={form.collegeName} code={form.collegeCode} onChange={(collegeName, collegeCode) => set({ collegeName, collegeCode, course: "", specialisation: "" })} />}
      <Field label="Course" value={form.course} onChangeText={course => set({ course })} maxLength={120} autoCapitalize="words" />
      <Choices title="Courses at your college" options={degrees} value={form.course} onChange={course => set({ course, specialisation: "" })} />
      <Field label="Branch or specialisation" value={form.specialisation} onChangeText={specialisation => set({ specialisation })} maxLength={160} autoCapitalize="words" />
      <Choices title="Branches" options={branches} value={form.specialisation} onChange={specialisation => set({ specialisation })} />
      <Field label="Semester" value={form.semester} onChangeText={semester => set({ semester })} maxLength={2} keyboardType="number-pad" />
      <Field label="Year of study" value={form.studyYear} onChangeText={studyYear => set({ studyYear })} maxLength={2} keyboardType="number-pad" />
      <Field label="Graduation year" value={form.graduationYear} onChangeText={graduationYear => set({ graduationYear })} maxLength={4} keyboardType="number-pad" />
      <Failure error={tried && problem ? new ApiError(400, problem) : save.error} />
      {save.error instanceof ApiError && save.error.status === 409 && <Button title="Load the newer version" quiet onPress={reload} />}
      <Button title="Save profile" busy={save.isPending} onPress={() => { setTried(true); if (!problem) save.mutate(); }} />
    </View>
  );
}

type Institution = { code: string; name: string; district: string | null; state: string | null };

function CollegePicker({ name, code, onChange }: { name: string; code: string; onChange: (name: string, code: string) => void }) {
  const term = useDebounced(name.trim());
  // Typing clears the code, and choosing from the list sets it. Only a listed college can be verified.
  const search = useQuery({
    queryKey: ["institutions", term], enabled: !code && term.length >= 2 && term === name.trim(),
    queryFn: ({ signal }) => api<Institution[]>("/institutions/catalog?q=" + encodeURIComponent(term), { signal }),
  });
  return (
    <View>
      <Field label="College" value={name} onChangeText={value => onChange(value, "")} maxLength={200} autoCapitalize="words" hint={code ? undefined : "Type two letters, then choose yours from the list"} />
      {!code && search.data?.slice(0, 8).map(row => (
        <Pressable key={row.code} accessibilityRole="button" onPress={() => onChange(row.name, row.code)} style={styles.college}>
          <Text variant="label">{row.name}</Text>
          <Text variant="meta">{[row.district, row.state].filter(Boolean).join(", ")}</Text>
        </Pressable>
      ))}
      {!code && search.data?.length === 0 && <Text variant="meta">No college with that name. You can still save it as typed.</Text>}
      <Failure error={search.error} />
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: space.lg },
  college: { minHeight: 48, justifyContent: "center", paddingVertical: space.sm },
});
