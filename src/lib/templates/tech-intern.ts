import raw from "./tech-intern.json";
import { templateSchema } from "../template";

// The checked, ready-made template. Works with no AI and no database – the interview-day backup.
export const techIntern = templateSchema.parse(raw);
