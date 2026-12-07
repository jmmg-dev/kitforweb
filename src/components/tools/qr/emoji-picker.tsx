"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { cn } from "cn";
import { EMOJI_GROUPS, type EmojiGroup } from "./emojis";

/** The emoji that stands for each category in the tabs. */
const TAB_ICON: Record<EmojiGroup, string> = {
  smileys: "😀",
  people: "👋",
  animals: "🐶",
  food: "🍕",
  travel: "✈️",
  activities: "⚽",
  objects: "💡",
  // Not a heart: Unicode files hearts under smileys & emotion.
  symbols: "🔣",
};

const GROUPS = Object.keys(EMOJI_GROUPS) as EmojiGroup[];

/** Every standard emoji by category; picking one puts it in the center of the QR. */
export function EmojiPicker({ onPick }: { onPick: (emoji: string) => void }) {
  const t = useTranslations("tools.qr");
  const [group, setGroup] = useState<EmojiGroup>("smileys");

  return (
    <div className="rounded-md border">
      <div role="tablist" aria-label={t("emoji")} className="flex border-b">
        {GROUPS.map((g) => (
          <button
            key={g}
            type="button"
            role="tab"
            aria-selected={g === group}
            aria-label={t(`emojiGroups.${g}`)}
            title={t(`emojiGroups.${g}`)}
            onClick={() => setGroup(g)}
            className={cn(
              "flex h-9 flex-1 items-center justify-center border-b-2 border-transparent text-lg hover:bg-accent",
              g === group && "border-primary bg-accent/50",
            )}
          >
            {TAB_ICON[g]}
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        aria-label={t(`emojiGroups.${group}`)}
        className="grid max-h-56 grid-cols-[repeat(auto-fill,minmax(2.25rem,1fr))] overflow-y-auto p-1"
      >
        {EMOJI_GROUPS[group].split(" ").map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={() => onPick(emoji)}
            aria-label={emoji}
            className="flex size-9 items-center justify-center rounded-md text-xl hover:bg-accent"
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
}
