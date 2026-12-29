export function isWebGlAvailable() {
  const context = document.createElement("canvas").getContext("webgl2");
  // Browsers limit the number of live contexts: give this one back at once.
  context?.getExtension("WEBGL_lose_context")?.loseContext();
  return context !== null;
}
