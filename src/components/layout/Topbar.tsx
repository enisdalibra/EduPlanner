import { Fragment } from "react";
import { Link, matchPath, useLocation } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";

import { db } from "@/db/database";
import { useTranslation } from "@/hooks/useTranslation";
import { SyncIndicator } from "@/components/shared/SyncIndicator";
import { TimeTrackerWidget } from "@/components/shared/TimeTrackerWidget";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { STATIC_ROUTE_META } from "./navigation";

interface BreadcrumbSegment {
  label: string;
  href?: string;
  desktopOnly?: boolean;
}

function normalizePathname(pathname: string): string {
  return pathname.length > 1 ? pathname.replace(/\/+$/, "") || "/" : pathname;
}

export function Topbar() {
  const { pathname } = useLocation();
  const { t } = useTranslation();
  const normalizedPath = normalizePathname(pathname);

  const classMatch = matchPath("/classes/:id", normalizedPath);
  const studentMatch = matchPath("/students/:id", normalizedPath);
  const classId = classMatch?.params.id;
  const studentId = studentMatch?.params.id;

  const classRecord = useLiveQuery(
    () => (classId ? db.classes.get(classId) : undefined),
    [classId]
  );
  const studentRecord = useLiveQuery(
    () => (studentId ? db.students.get(studentId) : undefined),
    [studentId]
  );

  const segments: BreadcrumbSegment[] = (() => {
    if (classId) {
      return [
        { label: t("sidebar.groupAcademic"), desktopOnly: true },
        { label: t("sidebar.classes"), href: "/classes" },
        { label: classRecord?.name || t("topbar.classDetail") },
      ];
    }

    if (studentId) {
      return [
        { label: t("sidebar.groupAcademic"), desktopOnly: true },
        { label: t("sidebar.students"), href: "/students" },
        { label: studentRecord?.name || t("topbar.studentDetail") },
      ];
    }

    const staticMeta = STATIC_ROUTE_META[normalizedPath];
    if (staticMeta) {
      const list: BreadcrumbSegment[] = [];
      if (staticMeta.groupKey) {
        list.push({ label: t(staticMeta.groupKey), desktopOnly: true });
      }
      list.push({ label: t(staticMeta.labelKey) });
      return list;
    }

    return [{ label: t("sidebar.dashboard") }];
  })();

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border bg-background/95 px-4 backdrop-blur-xs supports-[backdrop-filter]:bg-background/80 md:rounded-t-xl md:px-6">
      <div className="flex min-w-0 items-center gap-2">
        <SidebarTrigger className="-ml-1" aria-label={t("sidebar.toggleNav")} />
        <Separator
          orientation="vertical"
          className="mr-1 data-vertical:h-4 data-vertical:self-center"
        />
        <Breadcrumb className="min-w-0">
          <BreadcrumbList className="flex-nowrap">
            {segments.map((segment, index) => {
              const isLast = index === segments.length - 1;
              return (
                <Fragment key={`${segment.label}-${index}`}>
                  {index > 0 ? (
                    <BreadcrumbSeparator
                      className={
                        segments[index - 1]?.desktopOnly
                          ? "hidden md:block"
                          : undefined
                      }
                    />
                  ) : null}
                  <BreadcrumbItem
                    className={
                      segment.desktopOnly
                        ? "hidden md:inline-flex"
                        : isLast
                          ? "min-w-0"
                          : "shrink-0"
                    }
                  >
                    {isLast ? (
                      <BreadcrumbPage className="truncate font-medium">
                        {segment.label}
                      </BreadcrumbPage>
                    ) : segment.href ? (
                      <BreadcrumbLink render={<Link to={segment.href} />}>
                        {segment.label}
                      </BreadcrumbLink>
                    ) : (
                      <span>{segment.label}</span>
                    )}
                  </BreadcrumbItem>
                </Fragment>
              );
            })}
          </BreadcrumbList>
        </Breadcrumb>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <SyncIndicator />
        <TimeTrackerWidget />
      </div>
    </header>
  );
}
