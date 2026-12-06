import { AlertTriangle, Code2, Info, Keyboard } from "lucide-react";

import { PageHeader } from "@/components/shared/PageHeader";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Kbd } from "@/components/ui/kbd";
import { Separator } from "@/components/ui/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { SHORTCUTS } from "@/hooks/useKeyboardShortcuts";
import { useTranslation } from "@/hooks/useTranslation";
import { BUILD_INFO, formatBuildRevision } from "@/lib/buildInfo";

export function AboutView() {
  const { t } = useTranslation();
  const buildRevision = formatBuildRevision();

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-10">
      <PageHeader title={t("about.title")} description={t("about.desc")} />

      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        <div className="md:col-span-2">
          <Card>
            <CardHeader className="border-b border-border">
              <CardTitle className="flex items-center gap-2">
                <Keyboard className="size-4 text-primary" aria-hidden="true" />
                {t("about.keyboardAccess")}
              </CardTitle>
              <CardDescription>{t("about.keyboardDesc")}</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="px-6">{t("about.action")}</TableHead>
                    <TableHead className="px-6">{t("about.key")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {SHORTCUTS.map((sc) => (
                    <TableRow key={sc.tKey}>
                      <TableCell className="px-6 text-foreground">
                        {t(`shortcuts.${sc.tKey}`)}
                      </TableCell>
                      <TableCell className="px-6">
                        <Kbd>{sc.key}</Kbd>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader className="border-b border-border">
              <CardTitle className="flex items-center gap-2">
                <Info className="size-4 text-primary" aria-hidden="true" />
                {t("about.title")}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-muted-foreground">
              <p className="leading-relaxed">{t("about.desc")}</p>

              <Alert variant="warning">
                <AlertTriangle aria-hidden="true" />
                <AlertTitle>{t("about.releaseStatus")}</AlertTitle>
                <AlertDescription>
                  <p className="text-xs leading-relaxed">
                    {t("about.releaseStatusDesc")}
                  </p>
                  <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                    <dt className="font-medium text-foreground">
                      {t("about.version")}
                    </dt>
                    <dd className="font-mono tabular-nums text-foreground">
                      <code>{BUILD_INFO.version}</code>
                    </dd>
                    <dt className="font-medium text-foreground">
                      {t("about.revision")}
                    </dt>
                    <dd className="font-mono tabular-nums text-foreground">
                      <code title={BUILD_INFO.revision}>{buildRevision}</code>
                    </dd>
                  </dl>
                </AlertDescription>
              </Alert>

              <Separator />

              <div className="space-y-2.5">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {t("about.devInfo")}
                </p>
                <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/40 p-3">
                  <Avatar>
                    <AvatarFallback className="bg-primary text-primary-foreground font-semibold">
                      E
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-foreground">Enisda Libra</p>
                    <a
                      href="https://github.com/enisdalibra"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-0.5 inline-flex items-center gap-1 text-xs text-primary hover:underline"
                    >
                      <Code2 className="size-3" aria-hidden="true" />
                      @enisdalibra
                    </a>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
