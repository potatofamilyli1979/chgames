export const SEAT_COLORS = ["#e7b55c", "#77a9d6", "#dd8a92", "#84c08d"] as const;

export const SEAT_LABELS = ["你", "东家", "南家", "西家"] as const;

export function seatColor(seat: number): string {
  return SEAT_COLORS[seat] ?? SEAT_COLORS[0];
}
