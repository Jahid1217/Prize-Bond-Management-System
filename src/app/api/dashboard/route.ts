import { json, protectedRoute } from "@/lib/api";

export const GET = protectedRoute(async (_request, db) => {
  const { data, error } = await db.rpc("prize_bond_dashboard");
  if (error) throw error;
  return json(data);
});
