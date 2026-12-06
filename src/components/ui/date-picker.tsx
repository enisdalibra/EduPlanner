import { useEffect, useMemo, useState } from "react"
import { format } from "date-fns"
import { enUS, id as localeId } from "date-fns/locale"
import { Calendar as CalendarIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { useTranslation } from "@/hooks/useTranslation"
import { cn } from "@/lib/utils"

interface DatePickerProps {
  value: string // Format "yyyy-MM-dd"
  onChange: (value: string) => void
  placeholder?: string
  disabled?: boolean
  clearable?: boolean
  className?: string
}

function parseLocalDate(value: string): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return undefined
  const year = Number(match[1])
  const month = Number(match[2]) - 1
  const day = Number(match[3])
  const date = new Date(year, month, day)
  return date.getFullYear() === year &&
    date.getMonth() === month &&
    date.getDate() === day
    ? date
    : undefined
}

export function DatePicker({
  value,
  onChange,
  placeholder,
  disabled,
  clearable = true,
  className,
}: DatePickerProps) {
  const { t, language } = useTranslation()
  const locale = language === "id" ? localeId : enUS
  const [isOpen, setIsOpen] = useState(false)
  const [draftDate, setDraftDate] = useState<Date | undefined>()
  const [visibleMonth, setVisibleMonth] = useState(new Date())
  const selectedDate = useMemo(() => parseLocalDate(value), [value])
  const displayValue = selectedDate
    ? format(selectedDate, "PP", { locale })
    : ""

  useEffect(() => {
    if (!isOpen) return
    const initialDate = selectedDate ?? new Date()
    setDraftDate(selectedDate)
    setVisibleMonth(initialDate)
  }, [isOpen, selectedDate])

  const handleConfirm = () => {
    if (draftDate) onChange(format(draftDate, "yyyy-MM-dd"))
    setIsOpen(false)
  }

  const handleClear = () => {
    onChange("")
    setIsOpen(false)
  }

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="outline"
            disabled={disabled}
            aria-label={displayValue || placeholder || t("datePicker.selectDate")}
            className={cn(
              "relative h-9 w-full justify-start rounded-md border-input bg-transparent pl-9 pr-3 text-left font-normal text-foreground dark:bg-input/30",
              !value && "text-muted-foreground",
              className
            )}
          />
        }
      >
        <CalendarIcon
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <span className="truncate">
          {displayValue || placeholder || t("datePicker.selectDate")}
        </span>
      </PopoverTrigger>

      <PopoverContent
        align="center"
        sideOffset={8}
        className="z-[110] w-[320px] max-w-[calc(100vw-2rem)] gap-0 overflow-hidden rounded-xl border border-border bg-popover p-0 text-popover-foreground shadow-lg"
      >
        <div className="border-b border-border bg-muted/50 px-5 py-4">
          <p className="mb-1 text-xs font-medium text-muted-foreground">
            {t("datePicker.selectDate")}
          </p>
          <p className="font-heading text-2xl leading-tight font-semibold tracking-tight text-foreground">
            {draftDate
              ? format(draftDate, "EEE, d MMM", { locale })
              : t("datePicker.noDateSelected")}
          </p>
          {draftDate && (
            <p className="mt-0.5 text-xs font-medium text-muted-foreground tabular-nums">
              {format(draftDate, "yyyy")}
            </p>
          )}
        </div>

        <Calendar
          mode="single"
          selected={draftDate}
          onSelect={setDraftDate}
          month={visibleMonth}
          onMonthChange={setVisibleMonth}
          captionLayout="dropdown"
          startMonth={new Date(2000, 0)}
          endMonth={new Date(2100, 11)}
          locale={locale}
          className="w-full rounded-none border-0 bg-transparent px-3 pt-3 pb-2 shadow-none [--cell-size:--spacing(9)]"
        />

        <div className="flex items-center gap-1 border-t border-border bg-muted/30 px-3 py-2.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-muted-foreground hover:text-foreground"
            onClick={() => {
              const today = new Date()
              setDraftDate(today)
              setVisibleMonth(today)
            }}
          >
            {t("datePicker.today")}
          </Button>
          {clearable && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-muted-foreground hover:text-foreground"
              onClick={handleClear}
            >
              {t("common.clear")}
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="ml-auto"
            onClick={() => setIsOpen(false)}
          >
            {t("common.cancel")}
          </Button>
          <Button
            type="button"
            variant="default"
            size="sm"
            disabled={!draftDate}
            onClick={handleConfirm}
          >
            OK
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
