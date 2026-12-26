export const tools = [
  { title: "Editor", icon: "editor" },
  { title: "Evaluation", icon: "evaluation" },
  { title: "Puzzles", icon: "puzzle" },
  { title: "Programs", icon: "programs" },
  { title: "Endgames", icon: "endgame" },
  { title: "Explore", icon: "book" },
  { title: "Repertoire", icon: "repertoire" },
  { title: "Coordinates", icon: "coordinates" },
  { title: "Analysis", icon: "analysis" },
  { title: "Settings", icon: "settings" },
] as const;

export type Tool = typeof tools[number]["title"];

export function isTool(value: unknown): value is Tool {
  return tools.some(tool => tool.title === value);
}
