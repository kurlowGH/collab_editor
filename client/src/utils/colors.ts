const COLORS = ["#e5484d", "#f76b15", "#c99a00", "#30a46c", "#0091ff", "#8e4ec6", "#d6409f", "#12a594"];

export function colorForUser(userId: number) {
  return COLORS[Math.abs(userId) % COLORS.length];
}
