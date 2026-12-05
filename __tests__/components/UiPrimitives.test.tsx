import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("recharts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("recharts")>()
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children?: React.ReactNode }) => (
      <div data-testid="recharts-responsive-container">{children}</div>
    ),
  }
})

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  ChartContainer,
  ChartLegendContent,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"
import { Checkbox } from "@/components/ui/checkbox"
import { Kbd, KbdGroup } from "@/components/ui/kbd"
import { Separator } from "@/components/ui/separator"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import { Switch } from "@/components/ui/switch"
import { TooltipProvider } from "@/components/ui/tooltip"

describe("Core base-vega UI primitives", () => {
  beforeEach(() => {
    window.localStorage.clear()
  })
  it("supports semantic variants including success and warning on Button, Badge, and Alert", () => {
    render(
      <div>
        <Button variant="success">Simpan</Button>
        <Button variant="warning">Perhatian</Button>
        <Badge variant="success">Hadir</Badge>
        <Badge variant="warning">Terlambat</Badge>
        <Alert variant="success">
          <AlertTitle>Berhasil</AlertTitle>
          <AlertDescription>Data tersimpan secara lokal.</AlertDescription>
        </Alert>
        <Alert variant="warning">
          <AlertTitle>Peringatan</AlertTitle>
          <AlertDescription>Periksa kembali nilai KKM.</AlertDescription>
        </Alert>
      </div>
    )

    const saveBtn = screen.getByRole("button", { name: "Simpan" })
    expect(saveBtn).toHaveClass("bg-success", "rounded-md")
    expect(saveBtn).not.toHaveClass("rounded-full")

    expect(screen.getByRole("button", { name: "Perhatian" })).toHaveClass(
      "bg-warning"
    )
    expect(screen.getByText("Hadir")).toHaveClass("text-success")
    expect(screen.getByText("Terlambat")).toHaveClass("border-warning/30")
    expect(screen.getAllByRole("alert")).toHaveLength(2)
  })

  it("renders Card, Separator, Avatar, Kbd, and Breadcrumb cleanly", () => {
    render(
      <Card>
        <CardHeader>
          <CardTitle>Kelas Demo A</CardTitle>
          <CardDescription>Tahun Ajaran 2026/2027</CardDescription>
        </CardHeader>
        <CardContent>
          <Breadcrumb>
            <BreadcrumbList>
              <BreadcrumbItem>
                <BreadcrumbLink href="#/">Beranda</BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage>Kelas Demo A</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
          <Separator className="my-2" />
          <Avatar>
            <AvatarFallback>SC</AvatarFallback>
          </Avatar>
          <KbdGroup>
            <Kbd>Ctrl</Kbd>
            <Kbd>B</Kbd>
          </KbdGroup>
        </CardContent>
        <CardFooter>Footer</CardFooter>
      </Card>
    )

    expect(screen.getByText("Kelas Demo A", { selector: '[data-slot="card-title"]' })).toBeInTheDocument()
    expect(screen.getByRole("navigation", { name: "breadcrumb" })).toBeInTheDocument()
    expect(screen.getByText("SC")).toBeInTheDocument()
    expect(screen.getByText("Ctrl")).toBeInTheDocument()
  })

  it("toggles Checkbox and Switch via click", () => {
    const onCheck = vi.fn()
    const onSwitch = vi.fn()

    render(
      <div>
        <Checkbox aria-label="Pilih siswa" onCheckedChange={onCheck} />
        <Switch aria-label="Mode ringkas" onCheckedChange={onSwitch} />
      </div>
    )

    const checkbox = screen.getByRole("checkbox", { name: "Pilih siswa" })
    fireEvent.click(checkbox)
    expect(onCheck).toHaveBeenCalledWith(true, expect.anything())

    const toggle = screen.getByRole("switch", { name: "Mode ringkas" })
    fireEvent.click(toggle)
    expect(onSwitch).toHaveBeenCalledWith(true, expect.anything())
  })

  it("opens and closes Sheet and AlertDialog", async () => {
    render(
      <div>
        <Sheet>
          <SheetTrigger render={<Button />}>Buka Panel</SheetTrigger>
          <SheetContent>
            <SheetHeader>
              <SheetTitle>Panel Samping</SheetTitle>
              <SheetDescription>Detail kelas.</SheetDescription>
            </SheetHeader>
          </SheetContent>
        </Sheet>

        <AlertDialog>
          <AlertDialogTrigger render={<Button variant="destructive" />}>
            Hapus Data
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Konfirmasi Hapus</AlertDialogTitle>
              <AlertDialogDescription>
                Tindakan ini tidak dapat dibatalkan.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Batal</AlertDialogCancel>
              <AlertDialogAction variant="destructive">Hapus</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    )

    fireEvent.click(screen.getByRole("button", { name: "Buka Panel" }))
    expect(await screen.findByText("Panel Samping")).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Close" }))
    await waitFor(() =>
      expect(screen.queryByText("Panel Samping")).not.toBeInTheDocument()
    )

    fireEvent.click(screen.getByRole("button", { name: "Hapus Data" }))
    expect(await screen.findByText("Konfirmasi Hapus")).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Batal" }))
    await waitFor(() =>
      expect(screen.queryByText("Konfirmasi Hapus")).not.toBeInTheDocument()
    )
  })

  it("toggles Sidebar state via SidebarTrigger and Ctrl+B", () => {
    const { container } = render(
      <TooltipProvider>
        <SidebarProvider defaultOpen>
          <Sidebar variant="inset" collapsible="icon">
            <SidebarContent>
              <SidebarGroup>
                <SidebarGroupLabel>Ringkasan</SidebarGroupLabel>
                <SidebarMenu>
                  <SidebarMenuItem>
                    <SidebarMenuButton isActive tooltip="Dasbor">
                      <span>Dasbor</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarGroup>
            </SidebarContent>
          </Sidebar>
          <SidebarInset>
            <SidebarTrigger />
          </SidebarInset>
        </SidebarProvider>
      </TooltipProvider>
    )

    const sidebar = container.querySelector('[data-slot="sidebar"]')
    expect(sidebar).toHaveAttribute("data-state", "expanded")

    fireEvent.click(screen.getByRole("button", { name: "Toggle Sidebar" }))
    expect(sidebar).toHaveAttribute("data-state", "collapsed")

    fireEvent.keyDown(window, { key: "b", ctrlKey: true })
    expect(sidebar).toHaveAttribute("data-state", "expanded")
  })

  it("renders ChartContainer, ChartTooltipContent, and ChartLegendContent with chart config", () => {
    const config: ChartConfig = {
      hadir: { label: "Hadir", color: "var(--chart-1)" },
      unsafe: { label: "Unsafe", color: "red; } body { display: none" },
    }

    const { container } = render(
      <ChartContainer config={config}>
        <div>
          <ChartTooltipContent
            active
            label="Senin"
            payload={[{ name: "hadir", dataKey: "hadir", value: 28, color: "var(--chart-1)" }]}
          />
          <ChartLegendContent
            payload={[{ value: "hadir", dataKey: "hadir", color: "var(--chart-1)" }]}
          />
        </div>
      </ChartContainer>
    )

    expect(screen.getAllByText("Hadir")).toHaveLength(2)
    expect(screen.getByText("28")).toBeInTheDocument()
    expect(screen.getByText("Senin")).toBeInTheDocument()

    const styleTag = container.querySelector("style")
    expect(styleTag?.textContent).toContain("--color-hadir: var(--chart-1);")
    expect(styleTag?.textContent).not.toContain("display: none")
  })

  it("hydrates uncontrolled SidebarProvider open state from localStorage", () => {
    window.localStorage.setItem("eduplanner:sidebar-open", "false")
    const { container } = render(
      <TooltipProvider>
        <SidebarProvider defaultOpen>
          <Sidebar variant="inset" collapsible="icon">
            <SidebarContent />
          </Sidebar>
          <SidebarInset />
        </SidebarProvider>
      </TooltipProvider>
    )

    expect(container.querySelector('[data-slot="sidebar"]')).toHaveAttribute(
      "data-state",
      "collapsed"
    )
  })
})
