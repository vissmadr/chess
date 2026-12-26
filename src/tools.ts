export const tools = [
  { title: "Evaluation", icon: "evaluation" },
  { title: "Programs", icon: "programs" },
  { title: "Puzzles", icon: "puzzle" },
  { title: "Endgames", icon: "endgame" },
  { title: "Repertoire", icon: "repertoire" },
  { title: "Explore", icon: "book" },
  { title: "Coordinates", icon: "coordinates" },
  { title: "Editor", icon: "editor" },
  { title: "Settings", icon: "settings" },
] as const;

export type Tool = typeof tools[number]["title"];

export function isTool(value: unknown): value is Tool {
  return tools.some(tool => tool.title === value);
}
