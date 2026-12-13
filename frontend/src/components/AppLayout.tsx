import { NavLink, Outlet } from "react-router-dom";
import {
  ArrowLeft,
  CircleDot,
  Footprints,
  Heart,
  LayoutDashboard,
  LogOut,
  MoveUp,
  UsersRound,
  Zap,
} from "lucide-react";
import { Logo } from "@/components/Logo";
import { Sidebar } from "@/components/Sidebar";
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

function MobileNavigation() {
  const { logout } = useAuth();
  const baseClasses =
    "flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-xs transition";
  return (
    <div className="sticky top-0 z-40 border-b border-line bg-[#101312]/95 backdrop-blur-md lg:hidden">
      <div className="flex h-14 items-center justify-between px-4">
        <Logo />
        <button
          type="button"
          onClick={() => void logout()}
          className="btn-icon"
          aria-label="Sign out"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
      <nav
        aria-label="Mobile navigation"
        className="no-scrollbar flex gap-1 overflow-x-auto px-3 pb-2.5"
      >
        <NavLink
          to="/"
          end
          className={({ isActive }) =>
            cn(
              baseClasses,
              isActive
                ? "bg-accent/10 font-medium text-accent"
                : "text-ink-muted hover:bg-white/[0.04] hover:text-ink",
            )
          }
        >
          <LayoutDashboard className="h-3.5 w-3.5" />
          Overview
        </NavLink>
        <NavLink
          to="/partners"
          className={({ isActive }) =>
            cn(
              baseClasses,
              isActive
                ? "bg-accent/10 font-medium text-accent"
                : "text-ink-muted hover:bg-white/[0.04] hover:text-ink",
            )
          }
        >
          <UsersRound className="h-3.5 w-3.5" />
          Partners
        </NavLink>
        {groups.map((group) => {
          const Icon = group.icon;
          return (
            <NavLink
              key={group.slug}
              to={`/groups/${group.slug}`}
              className={({ isActive }) =>
                cn(
                  baseClasses,
                  isActive
                    ? "bg-accent/10 font-medium text-accent"
                    : "text-ink-muted hover:bg-white/[0.04] hover:text-ink",
                )
              }
            >
              <Icon className="h-3.5 w-3.5" />
              {group.name}
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}

export function AppLayout() {
  return (
    <div className="min-h-screen bg-bg lg:pl-[248px]">
      <Sidebar />
      <MobileNavigation />
      <main className="mx-auto w-full max-w-[1440px] px-4 pb-14 pt-6 sm:px-6 lg:px-8 lg:pb-10 lg:pt-8">
        <Outlet />
      </main>
    </div>
  );
}
