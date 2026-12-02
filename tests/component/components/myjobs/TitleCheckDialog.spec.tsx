import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TitleCheckDialog } from "@/components/myjobs/jobs-container/TitleCheckDialog";
import { deleteOffFieldJobs, findOffFieldJobs } from "@/actions/job/titleCheck";

vi.mock("@/lib/toast", () => ({ toastSuccess: vi.fn(), toastError: vi.fn() }));
vi.mock("@/actions/job/titleCheck", () => ({
  findOffFieldJobs: vi.fn(),
  deleteOffFieldJobs: vi.fn(),
}));

describe("TitleCheckDialog", () => {
  it("lists off-field jobs and deletes the ones left ticked", async () => {
    vi.mocked(findOffFieldJobs).mockResolvedValue({
      success: true,
      field: "IT",
      checkedJobs: 10,
      checkedTitles: 9,
      offField: [
        { id: "j1", title: "Dermatology MD", company: "Clinic" },
        { id: "j2", title: "Litigation Attorney", company: "" },
      ],
    });
    vi.mocked(deleteOffFieldJobs).mockResolvedValue({ success: true, deleted: 1 });
    const onDeleted = vi.fn();
    const user = userEvent.setup();
    render(<TitleCheckDialog onDeleted={onDeleted} />);

    await user.click(screen.getByRole("button", { name: /check titles/i }));
    expect(await screen.findByText(/2 of 10 New jobs look outside it/)).toBeInTheDocument();

    await user.click(screen.getByRole("checkbox", { name: "Litigation Attorney" }));
    await user.click(screen.getByRole("button", { name: "Delete 1 job" }));

    await waitFor(() => expect(deleteOffFieldJobs).toHaveBeenCalledWith(["j1"]));
    expect(onDeleted).toHaveBeenCalled();
  });

  it("points to settings when no field is set", async () => {
    vi.mocked(findOffFieldJobs).mockResolvedValue({
      success: false,
      needsField: true,
      message: "Set the field you are looking for under Settings → Job Field first.",
    });
    const user = userEvent.setup();
    render(<TitleCheckDialog onDeleted={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: /check titles/i }));
    expect(await screen.findByRole("link", { name: /job field settings/i })).toHaveAttribute(
      "href",
      "/dashboard/settings?section=job-field",
    );
  });
});
