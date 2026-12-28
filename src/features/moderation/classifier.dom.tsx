"use dom";

import * as tf from "@tensorflow/tfjs";
import type { DOMProps } from "expo/dom";
import { load, type NSFWJS } from "nsfwjs/core";
import { useEffect } from "react";
// The package loads these on demand. In a release build that means extra files fetched from a file:// page,
// so they are part of this page instead. The package's exports leave them out, hence the full path.
import weights from "../../../node_modules/nsfwjs/dist/models/mobilenet_v2/group1-shard1of1.min.js";
import topology from "../../../node_modules/nsfwjs/dist/models/mobilenet_v2/model.min.js";
import type { Job } from "@/lib/classifier";

const definition = {
  name: "MobileNetV2" as const, numOfWeightBundles: 1,
  modelJson: async () => ({ default: topology }), weightBundles: [async () => ({ default: weights })],
};
let model: Promise<NSFWJS> | undefined;

function classifier() {
  tf.enableProdMode();
  model ??= load("MobileNetV2", { modelDefinitions: [definition] }).catch(error => { model = undefined; throw error; });
  return model;
}

async function look(address: string) {
  const picture = new Image();
  picture.src = address;
  await picture.decode();
  const canvas = document.createElement("canvas");
  canvas.width = picture.naturalWidth;
  canvas.height = picture.naturalHeight;
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.drawImage(picture, 0, 0);
  // An empty page needs no classifier.
  if (!context.getImageData(0, 0, canvas.width, canvas.height).data.some((value, index) => index % 4 !== 3 && value < 245)) return 0;
  const scores = await (await classifier()).classify(canvas);
  return Math.max(0, ...scores.filter(score => score.className === "Porn" || score.className === "Hentai").map(score => score.probability));
}

/** The website's image classifier, in a page of its own. It works without a connection, and pictures never leave the phone. */
export default function Classifier({ job, onScore }: { job?: Job; onScore: (id: number, score: number | null) => Promise<void>; dom?: DOMProps }) {
  const id = job?.id, image = job?.image;
  useEffect(() => {
    if (id === undefined || !image) return;
    look(image).then(score => onScore(id, score), () => onScore(id, null));
    // Actions are new functions after every message, and one picture must be looked at once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  return null;
}
