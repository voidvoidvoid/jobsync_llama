import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import JobFieldSettings from "@/components/settings/JobFieldSettings";
import { getUserSettings, updateJobFieldSettings } from "@/actions/userSettings.actions";

vi.mock("@/lib/toast", () => ({ toastSuccess: vi.fn(), toastError: vi.fn() }));
vi.mock("@/actions/userSettings.actions", () => ({
  getUserSettings: vi.fn(),
  updateJobFieldSettings: vi.fn(),
}));

describe("JobFieldSettings", () => {
  it("saves the field and the search switch", async () => {
    vi.mocked(getUserSettings).mockResolvedValue({ success: true, data: { settings: {} } });
    vi.mocked(updateJobFieldSettings).mockImplementation(async (v) => ({
      success: true,
      data: { settings: { jobField: v } },
    }));
    const user = userEvent.setup();
    render(<JobFieldSettings />);

    await user.type(await screen.findByLabelText("Field you are looking for"), "IT: DevOps, cloud");
    await user.click(screen.getByRole("switch", { name: /check titles in search automations/i }));
    await user.click(screen.getByRole("button", { name: /save job field/i }));

    await waitFor(() =>
      expect(updateJobFieldSettings).toHaveBeenCalledWith({
        description: "IT: DevOps, cloud",
        checkSearches: false,
        strict: true,
      }),
    );
  });
});
