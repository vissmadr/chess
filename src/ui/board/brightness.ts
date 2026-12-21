export function dim(color: string, percent: number) {
  if (percent === 100) return color;
  let result = "#";
  for (let i = 1; i < 7; i += 2) {
    const channel = parseInt(color.slice(i, i + 2), 16);
    result += Math.round(channel * percent / 100).toString(16).padStart(2, "0");
  }
  return result + color.slice(7);
}
