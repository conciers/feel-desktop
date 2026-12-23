import { usePersonalization } from "@/features/settings/store/personalizationStore";

export * from "@/features/settings/store/personalizationStore";

// a phone shows one page at a time and has the room for its cover behind it.
// only the first start decides this, the switch in settings keeps its say
if (
  typeof localStorage !== "undefined" &&
  !localStorage.getItem("feel_personalization_v1")
)
  usePersonalization.getState().patch({ backgroundAnimations: true });
