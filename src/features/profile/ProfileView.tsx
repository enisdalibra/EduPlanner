import { useEffect, useState, type FormEvent } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Save, User } from "lucide-react";
import { toast } from "sonner";

import { db } from "@/db/database";
import { saveProfile } from "./api";
import { useTranslation } from "@/hooks/useTranslation";
import { INPUT_LIMITS } from "@/lib/validation";
import { PageHeader } from "@/components/shared/PageHeader";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function ProfileView() {
  const profileData = useLiveQuery(() => db.profile.get("default"));
  const { t } = useTranslation();

  const [name, setName] = useState("");
  const [school, setSchool] = useState("");
  const [role, setRole] = useState("");
  const [email, setEmail] = useState("");
  const [avatar, setAvatar] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (profileData) {
      setName(profileData.name || "");
      setSchool(profileData.school || "");
      setRole(profileData.role || "");
      setEmail(profileData.email || "");
      setAvatar(profileData.avatar || "");
    }
  }, [profileData]);

  const handleSaveProfile = async (event?: FormEvent) => {
    event?.preventDefault();
    if (isSaving) return;

    if (!name.trim()) {
      toast.error(t("profilePage.errorEmptyName"));
      return;
    }

    setIsSaving(true);
    try {
      await saveProfile({ name, school, role, email, avatar });
      toast.success(t("profilePage.saveSuccess"));
    } catch {
      toast.error(t("profilePage.saveError"));
    } finally {
      setIsSaving(false);
    }
  };

  const initials = getInitials(name);

  return (
    <div className="mx-auto max-w-2xl space-y-6 pb-10">
      <PageHeader
        title={t("profilePage.title")}
        description={t("profilePage.desc")}
      />

      <form onSubmit={handleSaveProfile}>
        <Card>
          <CardHeader className="border-b border-border">
            <div className="flex items-center gap-3">
              <Avatar size="lg">
                {avatar.trim() ? (
                  <AvatarImage src={avatar.trim()} alt={name || t("profilePage.title")} />
                ) : null}
                <AvatarFallback className="bg-primary/10 font-semibold text-primary">
                  {initials || <User className="size-4" aria-hidden="true" />}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <CardTitle>{t("profilePage.detailTitle")}</CardTitle>
                <CardDescription>{t("profilePage.detailDesc")}</CardDescription>
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-5">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="name">{t("profilePage.fullName")}</Label>
                <Input
                  id="name"
                  placeholder={t("profilePage.fullNamePlaceholder")}
                  maxLength={INPUT_LIMITS.personName}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">{t("profilePage.email")}</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder={t("profilePage.emailPlaceholder")}
                  maxLength={INPUT_LIMITS.email}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="school">{t("profilePage.school")}</Label>
              <Input
                id="school"
                placeholder={t("profilePage.schoolPlaceholder")}
                maxLength={INPUT_LIMITS.title}
                value={school}
                onChange={(e) => setSchool(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="role">{t("profilePage.role")}</Label>
              <Input
                id="role"
                placeholder={t("profilePage.rolePlaceholder")}
                maxLength={INPUT_LIMITS.shortText}
                value={role}
                onChange={(e) => setRole(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="avatar">{t("profilePage.avatar")}</Label>
              <Input
                id="avatar"
                type="url"
                placeholder={t("profilePage.avatarPlaceholder")}
                maxLength={INPUT_LIMITS.url}
                value={avatar}
                onChange={(e) => setAvatar(e.target.value)}
              />
            </div>
          </CardContent>

          <CardFooter className="justify-end">
            <Button
              type="submit"
              disabled={isSaving}
              className="w-full sm:w-auto"
            >
              <Save className="size-4" aria-hidden="true" />
              {t("common.save")}
            </Button>
          </CardFooter>
        </Card>
      </form>
    </div>
  );
}
