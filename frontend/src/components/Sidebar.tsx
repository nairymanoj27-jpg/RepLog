import { NavLink } from "react-router-dom";
import {
  ArrowLeft,
  CircleDot,
  Dumbbell,
  Footprints,
  Heart,
  LayoutDashboard,
  LogOut,
  MoveUp,
  UsersRound,
  Zap,
} from "lucide-react";
import { Logo } from "@/components/Logo";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/cn";

const groups = [
  { slug: "shoulders", name: "Shoulders", icon: MoveUp },
  { slug: "back", name: "Back", icon: ArrowLeft },
  { slug: "arms", name: "Arms", icon: Zap },
  { slug: "chest", name: "Chest", icon: Heart },
  { slug: "core", name: "Core", icon: CircleDot },
  { slug: "legs", name: "Legs", icon: Footprints },
];

export const navGroups = groups;

export function Sidebar() {
  const { user, logout } = useAuth();

  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-[248px] flex-col border-r border-line bg-[#131714]/95 lg:flex">
      <div className="px-5 pb-5 pt-6">
        <Logo />
      </div>

      <nav className="flex-1 overflow-y-auto px-3 pb-4" aria-label="Main navigation">
        <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-faint">
          Overview
        </p>
        <NavLink
          to="/"
          end
          className={({ isActive }) =>
            cn(
              "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition",
              isActive
                ? "bg-accent/10 font-medium text-accent"
                : "text-ink-muted hover:bg-white/[0.035] hover:text-ink",
            )
          }
        >
          <LayoutDashboard className="h-4 w-4" />
          Dashboard
        </NavLink>

        <p className="px-3 pb-2 pt-6 text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-faint">
          Training
        </p>
        <div className="space-y-0.5">
          {groups.map((group) => {
            const Icon = group.icon;
            return (
              <NavLink
                key={group.slug}
                to={`/groups/${group.slug}`}
                className={({ isActive }) =>
                  cn(
                    "group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition",
                    isActive
                      ? "bg-accent/10 font-medium text-accent"
                      : "text-ink-muted hover:bg-white/[0.035] hover:text-ink",
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      className={cn(
                        "h-4 w-4 transition",
                        isActive ? "text-accent" : "text-ink-faint group-hover:text-ink-muted",
                      )}
                    />
                    <span className="flex-1">{group.name}</span>
                    <span
                      className={cn(
                        "h-1.5 w-1.5 rounded-full transition",
                        isActive ? "bg-accent" : "bg-transparent group-hover:bg-line",
                      )}
                    />
                  </>
                )}
              </NavLink>
            );
          })}
        </div>

        <p className="px-3 pb-2 pt-6 text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-faint">
          Community
        </p>
        <NavLink
          to="/partners"
          className={({ isActive }) =>
            cn(
              "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition",
              isActive
                ? "bg-accent/10 font-medium text-accent"
                : "text-ink-muted hover:bg-white/[0.035] hover:text-ink",
            )
          }
        >
          <UsersRound className="h-4 w-4" />
          Training partners
        </NavLink>

        <div className="mt-6 rounded-xl border border-line bg-[#171d19] p-3.5">
          <div className="flex items-center gap-2 text-xs font-medium text-ink">
            <Dumbbell className="h-3.5 w-3.5 text-accent" />
            One log at a time
          </div>
          <p className="mt-1.5 text-[11px] leading-5 text-ink-faint">
            Every saved set becomes data. Keep sessions honest and recovery feedback
            specific.
          </p>
        </div>
      </nav>

      <div className="border-t border-line p-3">
        <div className="flex items-center gap-3 rounded-xl px-2 py-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-accent/20 bg-accent/10 text-xs font-semibold uppercase text-accent">
            {user?.display_name?.slice(0, 1) || "?"}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium text-ink">{user?.display_name}</p>
            <p className="truncate text-[10px] text-ink-faint">{user?.email}</p>
          </div>
          <button
            type="button"
            onClick={() => void logout()}
            className="btn-icon h-8 w-8"
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </aside>
  );
}
