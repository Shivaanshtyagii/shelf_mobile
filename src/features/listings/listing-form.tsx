import { useMutation } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { MembersOnly } from "@/features/account/members-only";
import { useCollege, useOfferings } from "@/features/account/college-data";
import { ApiError, message } from "@/lib/errors";
import { fileSize } from "@/lib/format";
import { keysOf } from "@/lib/keys-of";
import { pickDocument, pickPhotos } from "@/lib/pick-files";
import { limits, type Attachment, type Receipt } from "@/lib/uploads";
import { Button, Chip, IconButton } from "@/ui/controls";
import { Notice, showToast } from "@/ui/feedback";
import { Choices, Field } from "@/ui/field";
import { Failure, Loading, Page } from "@/ui/page";
import { Text } from "@/ui/text";
import { colors, radius, space } from "@/ui/theme";
import { useCapabilities, useMarketplaceCatalog, useOwnListing, useRefreshListings } from "./data";
import { addTopic, draftFrom, isPaid, isSemesterPaper, maxTopics, type Draft } from "./draft";
import { exams } from "./exams";
import { ItemPicker } from "./item-picker";
import { itemConditions, materialTypes, saleTypes, scopeLabels, type Listing, type Scope } from "./model";
import { saveListing, type SaveProgress } from "./save";

const maxPhotos = 12;

/** Share something new, or edit an existing listing when there is an id. */
export function ListingEditor({ id }: { id?: string }) {
  return (
    <MembersOnly title="Share your notes" reason="Sign in to publish notes and see how they do.">
      {id ? <ExistingListing id={id} /> : <ListingForm />}
    </MembersOnly>
  );
}

function ExistingListing({ id }: { id: string }) {
  const router = useRouter();
  const listing = useOwnListing(id);
  // Wait for the current revision. A copy from an earlier visit would be refused when it is saved.
  if (!listing.data || !listing.isFetchedAfterMount) return <Page><Loading query={{ ...listing, isPending: true }} title="This listing didn’t open" /></Page>;
  if (!["APPROVED", "DRAFT", "REJECTED"].includes(listing.data.status ?? "")) {
    return <Page><Notice title="This can’t be edited right now" action="My listings" onAction={() => router.replace("/listings")}>It’s still being checked, or it was closed.</Notice></Page>;
  }
  // Mounted once per listing, so a background refresh never replaces what is being typed.
  return <ListingForm key={id} original={listing.data} />;
}

function ListingForm({ original }: { original?: Listing }) {
  const router = useRouter();
  const refresh = useRefreshListings();
  const capabilities = useCapabilities();
  const college = useCollege();
  const [draft, setDraft] = useState<Draft>(() => draftFrom(original));
  const [files, setFiles] = useState<Attachment[]>([]);
  const [removed, setRemoved] = useState(false);
  const [progress, setProgress] = useState<SaveProgress>();
  const [receipts] = useState(() => new Map<string, Receipt>());
  const running = useRef<AbortController>(null);
  useEffect(() => () => running.current?.abort(), []);

  const published = original?.status === "APPROVED";
  const physical = draft.scope === "CAMPUS_MARKETPLACE";
  const campus = draft.scope === "CAMPUS_MATERIALS";
  const verified = college.data?.status === "VERIFIED";
  const locked = draft.scope !== "EXPLORE" && !verified;
  const storage = capabilities.data?.assets !== false;
  const kept = Boolean(original?.assetId) && !removed && files.length === 0;
  const set = (changes: Partial<Draft>) => setDraft(current => ({ ...current, ...changes }));

  const save = useMutation({
    mutationFn: (publish: boolean) => {
      running.current = new AbortController();
      return saveListing({ draft, original, files, removed, publish }, receipts, { signal: running.current.signal, onProgress: setProgress });
    },
    onSuccess: (saved, publish) => {
      showToast(saved.status === "PENDING" ? "Sent. We’re checking it before it goes live." : publish ? "Published." : "Draft saved.");
      router.replace(`/listings?show=${saved.status === "DRAFT" ? "drafts" : "published"}`);
    },
    onSettled: () => {
      setProgress(undefined);
      refresh(original?.id);
    },
  });
  const pick = useMutation({
    mutationFn: async () => {
      if (physical) return pickPhotos(maxPhotos);
      const file = await pickDocument(["application/pdf"], limits.document);
      return file ? [file] : [];
    },
    onSuccess: chosen => { if (chosen.length) setFiles(chosen); },
    onError: error => showToast(message(error)),
  });
  const busy = save.isPending;

  function moveTo(scope: Scope) {
    if (physical !== (scope === "CAMPUS_MARKETPLACE")) { setFiles([]); setRemoved(true); }
    set({ scope, ...(scope === "EXPLORE" && isSemesterPaper(draft.materialType) && { materialType: "" }) });
  }

  return (
    <Page title={published ? "Edit listing" : original ? "Edit draft" : "Share notes"}>
      <View style={styles.form} pointerEvents={busy ? "none" : "auto"}>
        {!published && <Choices title="Where to share" required options={keysOf(scopeLabels)} labels={scopeLabels} value={draft.scope} onChange={scope => scope && moveTo(scope)} />}
        {locked && (
          college.isError ? <Failure error={college.error} /> : college.data && (
            <View style={styles.group}>
              <Text>{college.data.code ? "Verify your college to share on campus." : "Add your college to your profile first."}</Text>
              <Button title={college.data.code ? "Verify college" : "Edit profile"} quiet onPress={() => router.push(college.data.code ? "/college" : "/profile")} />
            </View>
          )
        )}
        <Field prose label={physical ? "What are you offering?" : "Title"} value={draft.title} onChangeText={title => set({ title })} maxLength={120} />
        {physical ? <ItemFields draft={draft} set={set} enabled={verified} /> : <NoteFields draft={draft} set={set} campus={campus} collegeCode={college.data?.code} />}
        {!physical && (
          <Choices title="Price" required options={["free", "sell"]} labels={{ free: "Free", sell: "Set a price" }} value={draft.selling ? "sell" : "free"} onChange={value => set({ selling: value === "sell" })} />
        )}
        {isPaid(draft) && (
          <Field label="Price in ₹" value={draft.price} onChangeText={price => set({ price })} keyboardType="decimal-pad" maxLength={10}
            hint={physical ? undefined : "Buying isn’t available yet, so readers get a preview."} />
        )}
        <Field prose multiline label="Description" value={draft.description} onChangeText={description => set({ description })} maxLength={2000} />

        <View style={styles.group}>
          <Text variant="heading" accessibilityRole="header">{physical ? "Photos" : "PDF"}</Text>
          {files.map(file => (
            <View key={file.uri} style={styles.file}>
              <View style={styles.fileText}><Text variant="label" numberOfLines={1}>{file.name}</Text><Text variant="meta">{fileSize(file.size)}</Text></View>
              <IconButton name="close" label={`Remove ${file.name}`} color={colors.muted} onPress={() => setFiles(files.filter(other => other !== file))} />
            </View>
          ))}
          {kept && (
            <View style={styles.file}>
              <Text style={styles.fileText}>{physical ? "Keeping the current photos" : "Keeping the current PDF"}</Text>
              {!published && <IconButton name="close" label="Remove the current file" color={colors.muted} onPress={() => setRemoved(true)} />}
            </View>
          )}
          {storage
            ? <Button title={files.length || kept ? "Choose something else" : physical ? "Choose photos" : "Choose a PDF"} quiet busy={pick.isPending} onPress={() => pick.mutate()} />
            : <Text>Uploads are unavailable right now. You can save the details as a draft.</Text>}
          <Text variant="meta">{physical ? "Up to 12 JPEG or PNG photos, 8 MB each. A person checks photos before they appear." : "One PDF, up to 256 MB. It’s checked before it goes live."}</Text>
        </View>
      </View>

      {progress && (
        <View style={styles.group} accessibilityLiveRegion="polite">
          <Text variant="label">{progress.label}{progress.fraction !== undefined ? `, ${Math.floor(progress.fraction * 100)}%` : ""}</Text>
          {progress.detail && <Text variant="meta">{progress.detail}</Text>}
          <View style={styles.track}><View style={[styles.bar, { width: `${Math.round((progress.fraction ?? 1) * 100)}%` }]} /></View>
          <Button title="Cancel" quiet onPress={() => running.current?.abort()} />
        </View>
      )}
      <Failure error={save.error} />
      {save.error instanceof ApiError && save.error.code === "MAYBE_SAVED" && <Button title="Check My listings" quiet onPress={() => router.replace("/listings")} />}
      <Button title={published ? "Save changes" : "Publish"} busy={busy && save.variables} disabled={busy || locked || (!storage && !kept)} onPress={() => save.mutate(true)} />
      {!published && <Button title="Save draft" quiet busy={busy && !save.variables} disabled={busy || locked} onPress={() => save.mutate(false)} />}
    </Page>
  );
}

type FieldsProps = { draft: Draft; set: (changes: Partial<Draft>) => void };

function NoteFields({ draft, set, campus, collegeCode }: FieldsProps & { campus: boolean; collegeCode?: string | null }) {
  const [topic, setTopic] = useState("");
  const offerings = useOfferings(campus ? collegeCode : null);
  const types = keysOf(materialTypes).filter(type => campus || !isSemesterPaper(type));
  const subjects = exams[draft.examName] ?? {};
  const known = subjects[draft.subject] ?? [];
  const branches = [...new Set(offerings.data?.map(row => row.branch))];

  function add() {
    set({ topics: addTopic(draft.topics, topic, known) });
    setTopic("");
  }

  return (
    <>
      <Choices title="Kind" required options={types} labels={materialTypes} value={draft.materialType} onChange={materialType => set({ materialType })} />
      {draft.materialType === "OTHER" && <Field prose label="What kind?" value={draft.customMaterialType} onChangeText={customMaterialType => set({ customMaterialType })} maxLength={80} />}
      {campus ? (
        <>
          <Field prose label="Subject" value={draft.subject} onChangeText={subject => set({ subject })} maxLength={80} />
          <Field prose label="Branch" value={draft.branch} onChangeText={branch => set({ branch })} maxLength={160} />
          <Choices title="Branches at your college" options={branches} value={draft.branch} onChange={branch => set({ branch })} />
          <Field label="Semester" value={draft.semester} onChangeText={semester => set({ semester })} keyboardType="number-pad" maxLength={2} />
        </>
      ) : (
        <>
          <Choices title="Exam" required options={Object.keys(exams)} value={draft.examName} onChange={examName => set({ examName, subject: "", topics: [] })} />
          <Choices key={draft.examName} title="Subject" required options={Object.keys(subjects)} value={draft.subject} onChange={subject => set({ subject, topics: [] })} />
          {draft.subject !== "" && (
            <View style={styles.group}>
              <Text variant="heading" accessibilityRole="header">Topics</Text>
              <View style={styles.chips}>
                {[...draft.topics, ...known.filter(name => !draft.topics.includes(name))].map(name => {
                  const chosen = draft.topics.includes(name);
                  return <Chip key={name} label={name} selected={chosen} onPress={() => set({ topics: chosen ? draft.topics.filter(other => other !== name) : addTopic(draft.topics, name, known) })} />;
                })}
              </View>
              {draft.topics.length < maxTopics
                ? <Field prose label="Add another topic" value={topic} onChangeText={setTopic} maxLength={100} returnKeyType="done" onSubmitEditing={add} onBlur={add} />
                : <Text variant="meta">That’s the most topics a note can have.</Text>}
            </View>
          )}
        </>
      )}
    </>
  );
}

function ItemFields({ draft, set, enabled }: FieldsProps & { enabled: boolean }) {
  const items = useMarketplaceCatalog(enabled);
  const all = items.data ?? [];
  const saved = all.find(row => row.code === draft.marketplaceItemCode);
  const [picked, setPicked] = useState<{ category: string; subcategory: string }>();
  const { category, subcategory } = picked ?? { category: saved?.category ?? "", subcategory: saved?.subcategory ?? "" };

  function pick(level: "category" | "subcategory" | "item", value: string) {
    if (level === "item") return set({ marketplaceItemCode: value });
    setPicked(level === "category" ? { category: value, subcategory: "" } : { category, subcategory: value });
    set({ marketplaceItemCode: "" });
  }

  return (
    <>
      {items.isError && <Text variant="meta">Categories didn’t load. You can still save the item without one.</Text>}
      <ItemPicker catalog={all} category={category} subcategory={subcategory} item={draft.marketplaceItemCode} onPick={pick} />
      <Field prose label="Brand or model (optional)" value={draft.brandModel} onChangeText={brandModel => set({ brandModel })} maxLength={100} />
      <Choices title="Condition" options={keysOf(itemConditions)} labels={itemConditions} value={draft.itemCondition} onChange={itemCondition => set({ itemCondition })} />
      <Choices title="Price" required options={keysOf(saleTypes)} labels={saleTypes} value={draft.saleType} onChange={saleType => saleType && set({ saleType })} />
      <Field prose label="Pickup location" hint="A public place on campus" value={draft.pickupLocation} onChangeText={pickupLocation => set({ pickupLocation })} maxLength={240} />
    </>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.xl },
  group: { gap: space.md },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  file: { flexDirection: "row", alignItems: "center", minHeight: 52, paddingLeft: 14, borderRadius: radius.control, borderCurve: "continuous", backgroundColor: colors.sunken },
  fileText: { flex: 1 },
  track: { height: 6, borderRadius: 3, overflow: "hidden", backgroundColor: colors.sageSoft },
  bar: { height: 6, backgroundColor: colors.leaf },
});
