import { describe, expect, it } from "vitest";
import { planReminders, REMINDER_DAYS } from "./reminders.js";

const at = (month: number, day: number, hour: number, minute = 0) =>
  new Date(2026, month - 1, day, hour, minute);
const evening = { hour: 20, minute: 0 };

describe("planReminders", () => {
  it("starts today while the time is still ahead", () => {
    const plan = planReminders(at(4, 14, 9), evening, false);
    expect(plan).toHaveLength(REMINDER_DAYS);
    expect(plan[0]).toEqual(at(4, 14, 20));
    expect(plan.at(-1)).toEqual(at(4, 27, 20));
  });

  it("stays quiet today once something is logged", () => {
    expect(planReminders(at(4, 14, 9), evening, true)[0]).toEqual(
      at(4, 15, 20),
    );
  });

  it("starts tomorrow when today's time has passed, to the minute", () => {
    expect(planReminders(at(4, 14, 20), evening, false)[0]).toEqual(
      at(4, 15, 20),
    );
    expect(planReminders(at(4, 14, 19, 59), evening, false)[0]).toEqual(
      at(4, 14, 20),
    );
  });

  it("keeps the clock time over month ends and daylight-saving changes", () => {
    for (const start of [at(3, 24, 12), at(10, 20, 12), at(12, 25, 12)])
      for (const date of planReminders(start, evening, false))
        expect([date.getHours(), date.getMinutes()]).toEqual([20, 0]);
  });
});
