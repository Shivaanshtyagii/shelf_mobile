import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { settle, useJob } from "@/lib/classifier";
import Classifier from "./classifier.dom";

/** Keeps the classifier's web view only while files are being checked. It holds tens of megabytes. */
export function ClassifierHost() {
  const job = useJob();
  const [warm, setWarm] = useState(false);
  const waiting = job !== undefined;
  if (waiting && !warm) setWarm(true);
  useEffect(() => {
    if (waiting) return;
    const timer = setTimeout(() => setWarm(false), 5000);
    return () => clearTimeout(timer);
  }, [waiting]);
  if (!warm) return null;
  return (
    <View style={styles.hidden} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Classifier job={job && { id: job.id, image: job.image }} onScore={async (id, score) => settle(id, score ?? undefined)} dom={{ scrollEnabled: false, style: styles.page }} />
    </View>
  );
}

const styles = StyleSheet.create({
  // It has to have a size and be on screen, or Android stops running it.
  hidden: { position: "absolute", left: 0, bottom: 0, width: 2, height: 2, opacity: 0.01, overflow: "hidden" },
  page: { width: 2, height: 2 },
});
