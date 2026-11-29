import data from "./tokyo-example.json";
import { tripSchema } from "./trip";
// Curated public copy: no account, reservations, personal notes or expense data.
export const tokyoExample = tripSchema.parse(data);
