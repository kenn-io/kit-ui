import { describe, expect, test } from "bun:test";
import { shareSpare } from "../../src/lib/components/table-columns.js";

describe("shareSpare", () => {
  test("shares the spare width by the columns' shares", () => {
    expect(
      shareSpare(
        [
          { share: 2, min: 20 },
          { share: 1, min: 20 },
        ],
        300,
      ),
    ).toEqual([200, 100]);
  });

  test("a column held at its minimum leaves the rest to the others", () => {
    // As CSS grid sizes minmax(180px, 1fr) minmax(100px, 1fr) in 300px.
    expect(
      shareSpare(
        [
          { share: 1, min: 180 },
          { share: 1, min: 100 },
        ],
        300,
      ),
    ).toEqual([180, 120]);
  });

  test("too little spare width leaves every column at its minimum", () => {
    expect(
      shareSpare(
        [
          { share: 1, min: 180 },
          { share: 1, min: 100 },
        ],
        200,
      ),
    ).toEqual([180, 100]);
  });
});
