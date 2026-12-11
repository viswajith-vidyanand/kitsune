import type { SettingHint } from "@kitsune/core";

/**
 * Â§18 hover-hints: owner-authored copy. Static on purpose â€” the model isn't
 * configured yet at setup time, so no hint may depend on generation.
 */
export const HINTS: SettingHint[] = [
  {
    id: "ctx",
    label: "Context length",
    hint: {
      what: "How much text the model sees at once",
      why: "Bigger reads whole chapters â€” costs generation speed",
      teacher:
        "Crank this up and I'll hold a whole module in my head. Fair warning: I get a bit slower for it."
    }
  },
  {
    id: "model.size",
    label: "Model size",
    hint: {
      what: "Which local model writes your lessons",
      why: "Bigger model, better scenes, fewer tokens per second",
      teacher:
        "The big one thinks deeper. The quick one thinks sooner. Your GPU votes first."
    }
  },
  {
    id: "whisper",
    label: "Speech recognition",
    hint: {
      what: "Transcribes your videos and YouTube links",
      why: "Needed for video lessons and audio sources",
      teacher:
        "This is how I hear your videos. The bigger the model, the better my ears â€” the slower my typing."
    }
  }
];