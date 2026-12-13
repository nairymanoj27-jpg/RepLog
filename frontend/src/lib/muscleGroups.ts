import {
  ArrowLeft,
  CircleDot,
  Dumbbell,
  Footprints,
  Heart,
  MoveUp,
  Zap,
  type LucideIcon,
} from "lucide-react";

export interface MuscleGroupMeta {
  icon: LucideIcon;
  tagline: string;
}

export const GROUP_META: Record<string, MuscleGroupMeta> = {
  shoulders: {
    icon: MoveUp,
    tagline: "Overhead pressing, lateral raises and rear delts.",
  },
  back: {
    icon: ArrowLeft,
    tagline: "Rows, pulldowns and posterior-chain pulling.",
  },
  arms: {
    icon: Zap,
    tagline: "Biceps, triceps, forearms and grip work.",
  },
  chest: {
    icon: Heart,
    tagline: "Pressing, flyes and push-up variations.",
  },
  core: {
    icon: CircleDot,
    tagline: "Bracing, anti-extension and rotational control.",
  },
  legs: {
    icon: Footprints,
    tagline: "Squats, hinges, lunges and calf work.",
  },
};

export function groupMeta(slug: string): MuscleGroupMeta {
  return (
    GROUP_META[slug] ?? {
      icon: Dumbbell,
      tagline: "Track your exercises, sets and progressive overload.",
    }
  );
}
