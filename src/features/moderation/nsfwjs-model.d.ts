/** The website's model, as nsfwjs ships it: its layers, and its weights in base64. */
declare module "*/mobilenet_v2/group1-shard1of1.min.js" {
  const weights: string;
  export default weights;
}
declare module "*/mobilenet_v2/model.min.js" {
  const topology: import("@tensorflow/tfjs").io.ModelJSON;
  export default topology;
}
