import { describe, expect, it } from "vitest"
import { commitNumber, stepNumber } from "../numberField"

describe("number boxes", () => {
  it("keeps what was typed, within the limits", () => {
    expect(commitNumber("8", 5, 2, 20)).toBe(8)
    expect(commitNumber("58", 5, 2, 20)).toBe(20)
    expect(commitNumber("1", 5, 2, 20)).toBe(2)
    expect(commitNumber("7,5", 5, 2, 20)).toBe(7.5)
  })
  it("goes back to the previous value when the box is empty or not a number", () => {
    expect(commitNumber("", 5, 2, 20)).toBe(5)
    expect(commitNumber("abc", 5, 2, 20)).toBe(5)
  })
  it("steps with − and +, within the limits", () => {
    expect(stepNumber(5, 1, 2, 20)).toBe(6)
    expect(stepNumber(2, -1, 2, 20)).toBe(2)
    expect(stepNumber(19.5, 0.5, 2, 20)).toBe(20)
    expect(stepNumber(0.1, 0.2, 0)).toBe(0.3)
  })
})
