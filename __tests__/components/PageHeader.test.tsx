import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { PageHeader } from "@/components/shared/PageHeader"
import { Button } from "@/components/ui/button"

describe("PageHeader", () => {
  it("renders title, optional description, and actions slot", () => {
    render(
      <PageHeader
        title="Kelas Demo A"
        description="Kelola daftar siswa dan absensi kelas."
        actions={<Button>Tambah Siswa</Button>}
      />
    )

    expect(
      screen.getByRole("heading", { level: 1, name: "Kelas Demo A" })
    ).toBeInTheDocument()
    expect(
      screen.getByText("Kelola daftar siswa dan absensi kelas.")
    ).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: "Tambah Siswa" })
    ).toBeInTheDocument()
  })

  it("omits description and actions containers when not provided", () => {
    const { container } = render(<PageHeader title="Ringkasan" />)

    expect(
      screen.getByRole("heading", { level: 1, name: "Ringkasan" })
    ).toBeInTheDocument()
    expect(
      container.querySelector('[data-slot="page-header-actions"]')
    ).toBeNull()
    expect(container.querySelector("p")).toBeNull()
  })
})
