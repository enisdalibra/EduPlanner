import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Archive,
  ArchiveRestore,
  ArrowUpRight,
  CalendarRange,
  FolderOpen,
  GraduationCap,
  Pencil,
  Plus,
  Trash2,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';

import { db, type Class } from '@/db/database';
import { useTranslation } from '@/hooks/useTranslation';
import { INPUT_LIMITS } from '@/lib/validation';
import { createAcademicPeriod, setActiveAcademicPeriod } from '@/features/academic-periods/api';
import {
  archiveClass,
  createClass,
  deleteClass,
  promoteStudents,
  unarchiveClass,
  updateClass,
} from './api';
import { PageHeader } from '@/components/shared/PageHeader';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { DatePicker } from '@/components/ui/date-picker';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { SimpleTooltip } from '@/components/ui/simple-tooltip';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';

const localDate = () => new Date().toISOString().slice(0, 10);

export function ClassesView() {
  const { t } = useTranslation();
  const periods = useLiveQuery(() => db.academicPeriods.orderBy('startDate').reverse().toArray());
  const classes = useLiveQuery(() => db.classes.toArray());
  const enrollments = useLiveQuery(() => db.classEnrollments.toArray());
  const [periodId, setPeriodId] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  useEffect(() => {
    if (!periodId && periods?.length) {
      setPeriodId(periods.find((item) => item.isActive)?.id ?? periods[0].id);
    }
  }, [periodId, periods]);

  const visibleClasses = useMemo(
    () =>
      (classes ?? [])
        .filter((cls) => !periodId || cls.academicPeriodId === periodId)
        .filter((cls) => showArchived || !cls.archivedAt),
    [classes, periodId, showArchived],
  );

  // Add Class state
  const [classOpen, setClassOpen] = useState(false);
  const [className, setClassName] = useState('');
  const [classDescription, setClassDescription] = useState('');
  const [isSavingClass, setIsSavingClass] = useState(false);

  // Edit Class state
  const [editTarget, setEditTarget] = useState<Class | null>(null);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [isUpdatingClass, setIsUpdatingClass] = useState(false);

  // Delete Class state
  const [deleteTarget, setDeleteTarget] = useState<Class | null>(null);
  const [isDeletingClass, setIsDeletingClass] = useState(false);

  // Add Period state
  const [periodOpen, setPeriodOpen] = useState(false);
  const [periodForm, setPeriodForm] = useState({
    name: '',
    startDate: localDate(),
    endDate: localDate(),
  });
  const [isSavingPeriod, setIsSavingPeriod] = useState(false);

  // Promotion state
  const [promotionOpen, setPromotionOpen] = useState(false);
  const [sourceClass, setSourceClass] = useState<Class | null>(null);
  const [targetPeriodId, setTargetPeriodId] = useState('');
  const [assignments, setAssignments] = useState<Record<string, string[]>>({});
  const [archiveSource, setArchiveSource] = useState(true);
  const [targetName, setTargetName] = useState('');
  const [isPromoting, setIsPromoting] = useState(false);

  const sourceStudents = useLiveQuery(async () => {
    if (!sourceClass) return [];
    const active = (
      await db.classEnrollments.where('classId').equals(sourceClass.id).toArray()
    ).filter((item) => !item.endedAt);
    return (await db.students.bulkGet(active.map(({ studentId }) => studentId)))
      .filter((student): student is NonNullable<typeof student> => Boolean(student))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [sourceClass?.id]);

  const targetClasses = (classes ?? []).filter(
    (cls) => cls.academicPeriodId === targetPeriodId && !cls.archivedAt,
  );

  const saveClass = async () => {
    if (!className.trim() || !periodId) {
      toast.error(t('classesPage.errorEmpty'));
      return;
    }
    setIsSavingClass(true);
    try {
      await createClass(className, classDescription, periodId);
      setClassName('');
      setClassDescription('');
      setClassOpen(false);
      toast.success(t('classesPage.successAdd'));
    } catch {
      toast.error(t('classesPage.errorAdd'));
    } finally {
      setIsSavingClass(false);
    }
  };

  const openEditClass = (cls: Class) => {
    setEditTarget(cls);
    setEditName(cls.name);
    setEditDescription(cls.description ?? '');
  };

  const saveEditClass = async () => {
    if (!editTarget || !editName.trim()) {
      toast.error(t('classesPage.errorEmpty'));
      return;
    }
    setIsUpdatingClass(true);
    try {
      await updateClass(editTarget.id, editName, editDescription);
      setEditTarget(null);
      toast.success(t('classesPage.successUpdate'));
    } catch {
      toast.error(t('classesPage.errorUpdate'));
    } finally {
      setIsUpdatingClass(false);
    }
  };

  const confirmDeleteClass = async () => {
    if (!deleteTarget) return;
    setIsDeletingClass(true);
    try {
      await deleteClass(deleteTarget.id);
      setDeleteTarget(null);
      toast.success(t('classesPage.successDelete'));
    } catch {
      toast.error(t('classesPage.errorUpdate'));
    } finally {
      setIsDeletingClass(false);
    }
  };

  const savePeriod = async () => {
    if (!periodForm.name.trim()) return;
    setIsSavingPeriod(true);
    try {
      const created = await createAcademicPeriod({ ...periodForm, isActive: true });
      setPeriodId(created.id);
      setPeriodOpen(false);
      setPeriodForm({ name: '', startDate: localDate(), endDate: localDate() });
      toast.success(t('classesPage.periodCreated'));
    } catch {
      toast.error(t('classesPage.errorAdd'));
    } finally {
      setIsSavingPeriod(false);
    }
  };

  const handleActivatePeriod = async () => {
    if (!periodId) return;
    await setActiveAcademicPeriod(periodId);
    toast.success(t('classesPage.periodActivated'));
  };

  const handleArchive = async (cls: Class) => {
    await archiveClass(cls.id);
    toast.success(t('classesPage.successArchive'));
  };

  const handleRestore = async (cls: Class) => {
    await unarchiveClass(cls.id);
    toast.success(t('classesPage.successRestore'));
  };

  const openPromotion = (cls: Class) => {
    const nextPeriod = periods?.find((item) => item.id !== cls.academicPeriodId)?.id ?? '';
    setSourceClass(cls);
    setTargetPeriodId(nextPeriod);
    setAssignments({});
    setArchiveSource(true);
    setPromotionOpen(true);
  };

  const toggleAssignment = (studentId: string, classId: string) => {
    setAssignments((current) => {
      const selected = new Set(current[studentId] ?? []);
      if (selected.has(classId)) selected.delete(classId);
      else selected.add(classId);
      return { ...current, [studentId]: [...selected] };
    });
  };

  const createTarget = async () => {
    if (!targetName.trim() || !targetPeriodId) return;
    await createClass(targetName, undefined, targetPeriodId);
    setTargetName('');
  };

  const confirmPromotion = async () => {
    if (!sourceClass || !targetPeriodId) return;
    setIsPromoting(true);
    try {
      await promoteStudents({
        sourceClassId: sourceClass.id,
        targetPeriodId,
        assignments: (sourceStudents ?? []).map((student) => ({
          studentId: student.id,
          targetClassIds: assignments[student.id] ?? [],
        })),
        archiveSource,
      });
      setPromotionOpen(false);
      toast.success(t('classesPage.successPromote'));
    } catch {
      toast.error(t('classesPage.errorUpdate'));
    } finally {
      setIsPromoting(false);
    }
  };

  const assignedCount = Object.values(assignments).filter((ids) => ids.length > 0).length;
  const multiCount = Object.values(assignments).filter((ids) => ids.length > 1).length;
  const isLoading = classes === undefined || periods === undefined;
  const selectedPeriod = periods?.find((item) => item.id === periodId);

  return (
    <div className="space-y-6 pb-8 view-enter">
      <PageHeader
        title={t('classesPage.title')}
        description={t('classesPage.desc')}
        actions={
          <>
            <Dialog open={periodOpen} onOpenChange={setPeriodOpen}>
              <DialogTrigger render={<Button variant="outline" />}>
                <CalendarRange className="size-4" aria-hidden="true" />
                {t('classesPage.addPeriod')}
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{t('classesPage.addPeriodTitle')}</DialogTitle>
                  <DialogDescription>{t('classesPage.addPeriodDesc')}</DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="period-name">{t('classesPage.periodNameLabel')}</Label>
                    <Input
                      id="period-name"
                      value={periodForm.name}
                      maxLength={INPUT_LIMITS.entityName}
                      onChange={(e) => setPeriodForm({ ...periodForm, name: e.target.value })}
                      placeholder={t('classesPage.periodNamePlaceholder')}
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label>{t('classesPage.periodStartLabel')}</Label>
                      <DatePicker
                        value={periodForm.startDate}
                        onChange={(value) => setPeriodForm({ ...periodForm, startDate: value })}
                        clearable={false}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>{t('classesPage.periodEndLabel')}</Label>
                      <DatePicker
                        value={periodForm.endDate}
                        onChange={(value) => setPeriodForm({ ...periodForm, endDate: value })}
                        clearable={false}
                      />
                    </div>
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setPeriodOpen(false)}>
                    {t('common.cancel')}
                  </Button>
                  <Button
                    onClick={savePeriod}
                    disabled={!periodForm.name.trim() || isSavingPeriod}
                  >
                    {t('common.save')}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>

            <Dialog open={classOpen} onOpenChange={setClassOpen}>
              <DialogTrigger render={<Button />}>
                <Plus className="size-4" aria-hidden="true" />
                {t('classesPage.addClass')}
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{t('classesPage.addDialogTitle')}</DialogTitle>
                  <DialogDescription>{t('classesPage.addDialogDesc')}</DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="class-name">{t('classesPage.nameLabel')}</Label>
                    <Input
                      id="class-name"
                      maxLength={INPUT_LIMITS.entityName}
                      placeholder={t('classesPage.namePlaceholder')}
                      value={className}
                      onChange={(e) => setClassName(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="class-desc">{t('classesPage.descLabel')}</Label>
                    <Textarea
                      id="class-desc"
                      maxLength={INPUT_LIMITS.description}
                      placeholder={t('classesPage.descPlaceholder')}
                      value={classDescription}
                      onChange={(e) => setClassDescription(e.target.value)}
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setClassOpen(false)}>
                    {t('common.cancel')}
                  </Button>
                  <Button
                    onClick={saveClass}
                    disabled={!className.trim() || !periodId || isSavingClass}
                  >
                    {t('common.save')}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </>
        }
      />

      {/* Filter Toolbar */}
      <Card>
        <CardContent className="flex flex-wrap items-center gap-3 py-4">
          <Select
            value={periodId}
            onValueChange={(value) => {
              if (value) setPeriodId(value);
            }}
          >
            <SelectTrigger className="w-full sm:w-64">
              <SelectValue placeholder={t('classesPage.selectPeriod')}>
                {(value) => periods?.find((item) => item.id === value)?.name ?? t('classesPage.selectPeriod')}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {periods?.map((item) => (
                <SelectItem key={item.id} value={item.id}>
                  {item.name}
                  {item.isActive ? ` · ${t('classesPage.activePeriodBadge')}` : ''}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {periodId && selectedPeriod && !selectedPeriod.isActive && (
            <Button variant="outline" size="sm" onClick={handleActivatePeriod}>
              {t('classesPage.makeActivePeriod')}
            </Button>
          )}

          <label className="ml-auto flex cursor-pointer items-center gap-2 text-sm text-muted-foreground select-none">
            <Checkbox
              checked={showArchived}
              onCheckedChange={(checked) => setShowArchived(Boolean(checked))}
            />
            <span>{t('classesPage.showArchived')}</span>
          </label>
        </CardContent>
      </Card>

      {/* Loading State */}
      {isLoading && (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((item) => (
            <Card key={item}>
              <CardHeader>
                <Skeleton className="h-5 w-36" />
                <Skeleton className="h-4 w-48" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-4 w-28" />
              </CardContent>
              <CardFooter className="gap-2">
                <Skeleton className="h-8 w-24" />
                <Skeleton className="h-8 w-24" />
              </CardFooter>
            </Card>
          ))}
        </div>
      )}

      {/* Empty State */}
      {!isLoading && visibleClasses.length === 0 && (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-14 text-center">
            <div className="mb-4 flex size-12 items-center justify-center rounded-xl bg-muted text-muted-foreground">
              <GraduationCap className="size-6" aria-hidden="true" />
            </div>
            <h2 className="font-heading text-lg font-semibold text-foreground">
              {t('classesPage.emptyTitle')}
            </h2>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              {(classes ?? []).length === 0
                ? t('classesPage.emptyDesc')
                : t('classesPage.emptyFilteredDesc')}
            </p>
            <Button className="mt-6" onClick={() => setClassOpen(true)}>
              <Plus className="size-4" aria-hidden="true" />
              {t('classesPage.addFirstBtn')}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Class Cards Grid */}
      {!isLoading && visibleClasses.length > 0 && (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {visibleClasses.map((cls) => {
            const count = (enrollments ?? []).filter(
              (item) => item.classId === cls.id && !item.endedAt,
            ).length;
            return (
              <Card key={cls.id} className={cls.archivedAt ? 'opacity-75' : ''}>
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <CardTitle className="truncate text-base">{cls.name}</CardTitle>
                    {cls.archivedAt && (
                      <Badge variant="secondary">{t('classesPage.archivedBadge')}</Badge>
                    )}
                  </div>
                  <CardDescription className="line-clamp-2 min-h-10">
                    {cls.description || t('classesPage.noDesc')}
                  </CardDescription>
                </CardHeader>
                <CardContent className="pb-3">
                  <div className="inline-flex items-center gap-2 rounded-lg bg-muted/60 px-3 py-1.5 text-sm font-medium text-foreground tabular-nums">
                    <Users className="size-4 text-muted-foreground" aria-hidden="true" />
                    <span>{t('classesPage.activeStudentsCount', { count })}</span>
                  </div>
                </CardContent>
                <CardFooter className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Link
                      to={`/classes/${cls.id}`}
                      className={buttonVariants({ size: 'sm', variant: 'outline' })}
                    >
                      <FolderOpen className="size-3.5" aria-hidden="true" />
                      {t('dashboard.openClass')}
                    </Link>
                    {!cls.archivedAt ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => openPromotion(cls)}
                      >
                        <ArrowUpRight className="size-3.5" aria-hidden="true" />
                        {t('classesPage.promote')}
                      </Button>
                    ) : (
                      <Button size="sm" variant="secondary" onClick={() => handleRestore(cls)}>
                        <ArchiveRestore className="size-3.5" aria-hidden="true" />
                        {t('classesPage.restore')}
                      </Button>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    {!cls.archivedAt && (
                      <>
                        <SimpleTooltip content={t('classesPage.editClass')}>
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label={t('classesPage.editClass')}
                            onClick={() => openEditClass(cls)}
                          >
                            <Pencil className="size-3.5" aria-hidden="true" />
                          </Button>
                        </SimpleTooltip>
                        <SimpleTooltip content={t('classesPage.archive')}>
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label={t('classesPage.archive')}
                            onClick={() => handleArchive(cls)}
                          >
                            <Archive className="size-3.5" aria-hidden="true" />
                          </Button>
                        </SimpleTooltip>
                      </>
                    )}
                    <SimpleTooltip content={t('classesPage.deleteTooltip')}>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={t('classesPage.deleteTooltip')}
                        className="text-muted-foreground hover:text-destructive"
                        onClick={() => setDeleteTarget(cls)}
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </Button>
                    </SimpleTooltip>
                  </div>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}

      {/* Edit Class Dialog */}
      <Dialog open={Boolean(editTarget)} onOpenChange={(open) => !open && setEditTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('classesPage.editClass')}</DialogTitle>
            <DialogDescription>{t('classesPage.editDialogDesc')}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="edit-class-name">{t('classesPage.nameLabel')}</Label>
              <Input
                id="edit-class-name"
                maxLength={INPUT_LIMITS.entityName}
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-class-desc">{t('classesPage.descLabel')}</Label>
              <Textarea
                id="edit-class-desc"
                maxLength={INPUT_LIMITS.description}
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditTarget(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              onClick={saveEditClass}
              disabled={!editName.trim() || isUpdatingClass}
            >
              {t('common.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Class AlertDialog */}
      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('classesPage.deleteConfirmTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('classesPage.confirmDelete')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={confirmDeleteClass}
              disabled={isDeletingClass}
            >
              {t('common.delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Promotion Dialog */}
      <Dialog open={promotionOpen} onOpenChange={setPromotionOpen}>
        <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {t('classesPage.promoteTitle', { className: sourceClass?.name ?? '' })}
            </DialogTitle>
            <DialogDescription>{t('classesPage.promoteDesc')}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="promote-target-period">{t('classesPage.targetPeriodLabel')}</Label>
              <Select
                value={targetPeriodId}
                onValueChange={(value) => {
                  if (value) {
                    setTargetPeriodId(value);
                    setAssignments({});
                  }
                }}
              >
                <SelectTrigger id="promote-target-period" className="w-full">
                  <SelectValue placeholder={t('classesPage.selectPeriod')}>
                    {(value) =>
                      periods?.find((item) => item.id === value)?.name ??
                      t('classesPage.selectPeriod')
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {periods
                    ?.filter((item) => item.id !== sourceClass?.academicPeriodId)
                    .map((item) => (
                      <SelectItem key={item.id} value={item.id}>
                        {item.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex gap-2">
              <Input
                value={targetName}
                maxLength={INPUT_LIMITS.entityName}
                onChange={(e) => setTargetName(e.target.value)}
                placeholder={t('classesPage.createTargetPlaceholder')}
              />
              <Button
                type="button"
                variant="outline"
                onClick={createTarget}
                disabled={!targetPeriodId || !targetName.trim()}
              >
                {t('classesPage.createTargetBtn')}
              </Button>
            </div>

            <div className="overflow-hidden rounded-lg border border-border">
              <div className="grid grid-cols-[minmax(160px,1fr)_2fr] bg-muted/50 p-3 text-xs font-medium text-muted-foreground">
                <span>{t('classesPage.promoteStudentCol')}</span>
                <span>{t('classesPage.promoteTargetCol')}</span>
              </div>
              {sourceStudents?.map((student) => (
                <div
                  key={student.id}
                  className="grid grid-cols-[minmax(160px,1fr)_2fr] gap-3 border-t border-border p-3"
                >
                  <div>
                    <div className="font-medium text-foreground">{student.name}</div>
                    <div className="font-mono text-xs text-muted-foreground tabular-nums">
                      {student.nis}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {targetClasses.map((target) => {
                      const checked = (assignments[student.id] ?? []).includes(target.id);
                      return (
                        <label
                          key={target.id}
                          className="flex cursor-pointer items-center gap-2 rounded-md border border-border bg-background px-2.5 py-1 text-sm select-none hover:bg-muted/50"
                        >
                          <Checkbox
                            checked={checked}
                            onCheckedChange={() => toggleAssignment(student.id, target.id)}
                          />
                          <span>{target.name}</span>
                        </label>
                      );
                    })}
                    {!targetClasses.length && (
                      <span className="text-sm text-muted-foreground">
                        {t('classesPage.createTargetFirst')}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-lg border border-border bg-muted/50 p-3 text-sm text-foreground tabular-nums">
              {t('classesPage.promoteSummary', {
                assigned: assignedCount,
                total: sourceStudents?.length ?? 0,
                multi: multiCount,
              })}
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-sm text-foreground select-none">
              <Checkbox
                checked={archiveSource}
                onCheckedChange={(checked) => setArchiveSource(Boolean(checked))}
              />
              <span>{t('classesPage.archiveSourceLabel')}</span>
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPromotionOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button onClick={confirmPromotion} disabled={!targetPeriodId || isPromoting}>
              {t('classesPage.confirmPromoteBtn')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
