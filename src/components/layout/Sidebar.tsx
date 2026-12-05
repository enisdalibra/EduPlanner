import type { ComponentType } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import {
  BookOpen,
  CalendarDays,
  ChevronsUpDown,
  ClipboardCheck,
  ClipboardList,
  FileSpreadsheet,
  GraduationCap,
  History,
  Info,
  LayoutDashboard,
  Library,
  Monitor,
  Moon,
  NotebookPen,
  Presentation,
  Settings,
  Sun,
  User,
  Users,
} from "lucide-react";

import { db } from "@/db/database";
import { SHORTCUTS } from "@/hooks/useKeyboardShortcuts";
import { useTheme, type Theme } from "@/hooks/useTheme";
import { useTranslation } from "@/hooks/useTranslation";
import { preloadRoute } from "@/routes/lazyRoutes";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sidebar as ShadcnSidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  SidebarSeparator,
  useSidebar,
} from "@/components/ui/sidebar";
import { SimpleTooltip } from "@/components/ui/simple-tooltip";

interface NavItem {
  icon: ComponentType<{ className?: string }>;
  labelKey: string;
  href: string;
}

interface NavGroup {
  labelKey: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    labelKey: "sidebar.groupOverview",
    items: [
      { icon: LayoutDashboard, labelKey: "sidebar.dashboard", href: "/" },
      { icon: CalendarDays, labelKey: "sidebar.calendar", href: "/calendar" },
    ],
  },
  {
    labelKey: "sidebar.groupAcademic",
    items: [
      { icon: Presentation, labelKey: "sidebar.classes", href: "/classes" },
      { icon: Library, labelKey: "sidebar.subjects", href: "/subjects" },
      { icon: Users, labelKey: "sidebar.students", href: "/students" },
      { icon: ClipboardCheck, labelKey: "sidebar.attendance", href: "/attendance" },
      { icon: FileSpreadsheet, labelKey: "sidebar.gradebook", href: "/grades" },
    ],
  },
  {
    labelKey: "sidebar.groupTeaching",
    items: [
      { icon: BookOpen, labelKey: "sidebar.materials", href: "/materials" },
      { icon: NotebookPen, labelKey: "sidebar.journals", href: "/journals" },
      { icon: ClipboardList, labelKey: "sidebar.evaluations", href: "/evaluations" },
      { icon: History, labelKey: "sidebar.teachingLogs", href: "/teaching-logs" },
    ],
  },
];

const FOOTER_NAV_ITEMS: NavItem[] = [
  { icon: Settings, labelKey: "sidebar.settings", href: "/settings" },
  { icon: Info, labelKey: "sidebar.about", href: "/about" },
];

function warmRoute(pathname: string) {
  void preloadRoute(pathname).catch(() => {
    // A failed prefetch must never block normal navigation, which will retry it.
  });
}

function isRouteActive(pathname: string, href: string): boolean {
  if (href === "/") {
    return pathname === "/";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "G";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function Sidebar() {
  const location = useLocation();
  const navigate = useNavigate();
  const { isMobile, state, setOpenMobile } = useSidebar();
  const { t } = useTranslation();
  const { theme, setTheme } = useTheme();
  const profile = useLiveQuery(() => db.profile.get("default"));

  const profileName = profile?.name?.trim() || t("sidebar.defaultTeacherName");
  const profileRole = profile?.role?.trim() || t("sidebar.defaultTeacherRole");
  const profileShortcut = SHORTCUTS.find((s) => s.path === "/profile")?.key;

  const buildTooltip = (label: string, href: string) => {
    const sc = SHORTCUTS.find((s) => s.path === href);
    if (!sc) {
      return label;
    }
    return {
      children:
        state === "collapsed"
          ? `${label} (${sc.key})`
          : `${t("sidebar.shortcut")}: ${sc.key}`,
      hidden: isMobile,
    };
  };

  const renderNavItem = (item: NavItem) => {
    const label = t(item.labelKey);
    const IconComponent = item.icon;
    return (
      <SidebarMenuItem key={item.href}>
        <SidebarMenuButton
          isActive={isRouteActive(location.pathname, item.href)}
          tooltip={buildTooltip(label, item.href)}
          render={
            <Link
              to={item.href}
              onClick={() => setOpenMobile(false)}
              onPointerEnter={() => warmRoute(item.href)}
              onFocus={() => warmRoute(item.href)}
              onTouchStart={() => warmRoute(item.href)}
            />
          }
        >
          <IconComponent aria-hidden="true" />
          <span>{label}</span>
        </SidebarMenuButton>
      </SidebarMenuItem>
    );
  };

  return (
    <ShadcnSidebar variant="inset" collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              render={
                <Link
                  to="/"
                  onClick={() => setOpenMobile(false)}
                  onPointerEnter={() => warmRoute("/")}
                  onFocus={() => warmRoute("/")}
                  onTouchStart={() => warmRoute("/")}
                />
              }
            >
              <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <GraduationCap className="size-4" aria-hidden="true" />
              </div>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-semibold">EduPlanner</span>
                <span className="truncate text-xs text-sidebar-foreground/70">
                  {t("sidebar.workspaceSubtitle")}
                </span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        {NAV_GROUPS.map((group) => (
          <SidebarGroup key={group.labelKey}>
            <SidebarGroupLabel>{t(group.labelKey)}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>{group.items.map(renderNavItem)}</SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>{FOOTER_NAV_ITEMS.map(renderNavItem)}</SidebarMenu>

        <SidebarSeparator />

        <SimpleTooltip content={t("sidebar.offlineDesc")} side="right">
          <div
            data-slot="sidebar-offline-status"
            className="flex h-8 items-center gap-2 rounded-md border border-sidebar-border/70 bg-sidebar-accent/50 px-2 text-xs text-sidebar-foreground/80 group-data-[collapsible=icon]:size-8 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0"
          >
            <span
              className="size-2 shrink-0 rounded-full bg-success"
              aria-hidden="true"
            />
            <span className="truncate font-medium group-data-[collapsible=icon]:hidden">
              {t("sidebar.offlineMode")}
            </span>
          </div>
        </SimpleTooltip>

        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <SidebarMenuButton
                    size="lg"
                    isActive={isRouteActive(location.pathname, "/profile")}
                    aria-label={t("sidebar.profileMenuLabel")}
                    className="data-open:bg-sidebar-accent data-open:text-sidebar-accent-foreground"
                    onPointerEnter={() => warmRoute("/profile")}
                  />
                }
              >
                <Avatar className="size-8 rounded-lg">
                  {profile?.avatar ? (
                    <AvatarImage src={profile.avatar} alt={profileName} />
                  ) : null}
                  <AvatarFallback className="rounded-lg bg-sidebar-accent text-xs font-semibold text-sidebar-accent-foreground">
                    {getInitials(profileName)}
                  </AvatarFallback>
                </Avatar>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-semibold">{profileName}</span>
                  <span className="truncate text-xs text-sidebar-foreground/70">
                    {profileRole}
                  </span>
                </div>
                <ChevronsUpDown className="ml-auto size-4" aria-hidden="true" />
              </DropdownMenuTrigger>
              <DropdownMenuContent
                className="w-56"
                side={isMobile ? "bottom" : "right"}
                align="end"
                sideOffset={4}
              >
                <DropdownMenuGroup>
                  <DropdownMenuLabel className="p-2 font-normal">
                    <div className="flex items-center gap-2 text-left text-sm">
                      <Avatar className="size-8 rounded-lg">
                        {profile?.avatar ? (
                          <AvatarImage src={profile.avatar} alt={profileName} />
                        ) : null}
                        <AvatarFallback className="rounded-lg bg-muted text-xs font-semibold">
                          {getInitials(profileName)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="grid flex-1 text-left text-sm leading-tight">
                        <span className="truncate font-semibold text-foreground">
                          {profileName}
                        </span>
                        <span className="truncate text-xs text-muted-foreground">
                          {profileRole}
                        </span>
                      </div>
                    </div>
                  </DropdownMenuLabel>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuItem
                    onClick={() => {
                      setOpenMobile(false);
                      navigate("/profile");
                    }}
                  >
                    <User aria-hidden="true" />
                    <span>{t("sidebar.profile")}</span>
                    {profileShortcut ? (
                      <DropdownMenuShortcut>{profileShortcut}</DropdownMenuShortcut>
                    ) : null}
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuLabel>{t("sidebar.themeLabel")}</DropdownMenuLabel>
                  <DropdownMenuRadioGroup
                    value={theme}
                    onValueChange={(value) => setTheme(value as Theme)}
                  >
                    <DropdownMenuRadioItem value="light">
                      <Sun aria-hidden="true" />
                      <span>{t("sidebar.themeLight")}</span>
                    </DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="dark">
                      <Moon aria-hidden="true" />
                      <span>{t("sidebar.themeDark")}</span>
                    </DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="system">
                      <Monitor aria-hidden="true" />
                      <span>{t("sidebar.themeSystem")}</span>
                    </DropdownMenuRadioItem>
                  </DropdownMenuRadioGroup>
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </ShadcnSidebar>
  );
}
